import { prisma } from '@/lib/db'
import { executeTool, type HealixToolResult } from '@/lib/healix-tools'
import { retrieveKnowledgeBaseMatches } from '@/lib/ai/knowledgeBase'
import { isOnDoNotScheduleList } from '@/lib/do-not-schedule'
import { getSchedulingSettings } from '@/lib/integrations/clinical-system/server'
import { getResendClient } from '@/lib/resend'
import type { RequestContext } from './handlers'
import { writeMcpAuditLog, collectFieldPaths } from './audit'

function requireStaffScope(ctx: RequestContext): { practiceId: string; userId: string } {
  const practiceId = ctx.practiceId?.trim()
  if (!practiceId) {
    throw new Error('Practice scope is required')
  }
  const userId = ctx.actorId?.trim()
  if (!userId) {
    throw new Error('Actor id is required')
  }
  return { practiceId, userId }
}

function maskMemberId(memberId?: string | null): string | null {
  if (!memberId) return null
  const trimmed = memberId.trim()
  if (trimmed.length <= 4) return '****'
  return `${'*'.repeat(Math.max(0, trimmed.length - 4))}${trimmed.slice(-4)}`
}

function redactCallText(text?: string | null): string | null {
  if (!text) return null
  return text
    .replace(/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/g, '[phone]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[email]')
}

async function audit(toolName: string, ctx: RequestContext, output: object, patientId?: string | null) {
  await writeMcpAuditLog({
    requestId: ctx.requestId,
    actorId: ctx.actorId,
    actorType: ctx.actorType,
    purpose: ctx.purpose,
    patientId: patientId ?? null,
    policyId: null,
    toolName,
    fieldsReturned: collectFieldPaths(output),
  })
}

function fromHealix(result: HealixToolResult): { output: object } {
  return {
    output: {
      success: result.success,
      message: result.message,
      ...(result.data && typeof result.data === 'object' ? result.data : { data: result.data ?? null }),
    },
  }
}

async function runHealix(
  toolName: string,
  args: Record<string, unknown>,
  ctx: RequestContext
): Promise<{ output: object }> {
  const { practiceId, userId } = requireStaffScope(ctx)
  const result = await executeTool(toolName, { ...args, clinicId: practiceId }, userId)
  const output = fromHealix(result).output
  await audit(toolName, ctx, output, typeof args.patientId === 'string' ? args.patientId : null)
  return { output }
}

export async function handleSearchPatientsStaff(input: { query: string }, ctx: RequestContext) {
  return runHealix('searchPatients', { query: input.query }, ctx)
}

export async function handleGetPatientSummaryStaff(
  input: { patient_id: string },
  ctx: RequestContext
) {
  const result = await runHealix('getPatientSummary', { patientId: input.patient_id }, ctx)
  if (!ctx.allowUnmasked && result.output && typeof result.output === 'object') {
    const output = result.output as Record<string, unknown>
    const policies = output.insurancePolicies
    if (Array.isArray(policies)) {
      output.insurancePolicies = policies.map((policy) => {
        if (!policy || typeof policy !== 'object') return policy
        const next = { ...(policy as Record<string, unknown>) }
        if (typeof next.memberId === 'string') next.memberId = maskMemberId(next.memberId)
        return next
      })
    }
  }
  return result
}

export async function handleGetTimeline(
  input: { patient_id: string; limit?: number },
  ctx: RequestContext
) {
  const { practiceId } = requireStaffScope(ctx)
  const patient = await prisma.patient.findFirst({
    where: { id: input.patient_id, practiceId, deletedAt: null },
    select: { id: true },
  })
  if (!patient) {
    return { output: { success: false, message: 'Patient not found' } }
  }
  const entries = await prisma.patientTimelineEntry.findMany({
    where: { patientId: patient.id },
    orderBy: { createdAt: 'desc' },
    take: input.limit ?? 20,
    select: { id: true, type: true, title: true, description: true, createdAt: true },
  })
  const output = { success: true, entries }
  await audit('get_timeline', ctx, output, patient.id)
  return { output }
}

export async function handleCreateNote(
  input: { patient_id?: string; patient_name?: string; appointment_id?: string; content: string },
  ctx: RequestContext
) {
  return runHealix(
    'createNote',
    {
      patientId: input.patient_id,
      patientName: input.patient_name,
      appointmentId: input.appointment_id,
      content: input.content,
    },
    ctx
  )
}

export async function handleUpdatePreferences(
  input: {
    patient_id?: string
    patient_name?: string
    preferred_name?: string
    contact_preferences?: string
    language?: string
    marketing_opt_in?: boolean
  },
  ctx: RequestContext
) {
  return runHealix(
    'updatePatientFields',
    {
      patientId: input.patient_id,
      patientName: input.patient_name,
      patch: {
        preferredName: input.preferred_name,
        contactPreferences: input.contact_preferences,
        language: input.language,
        marketingOptIn: input.marketing_opt_in,
      },
    },
    ctx
  )
}

export async function handleListVisitTypes(_input: unknown, ctx: RequestContext) {
  return runHealix('listAppointmentTypes', {}, ctx)
}

export async function handleGetSlots(
  input: {
    event_type_id?: string
    visit_type_name?: string
    date_from: string
    date_to: string
    timezone?: string
  },
  ctx: RequestContext
) {
  return runHealix(
    'getAppointmentSlots',
    {
      eventTypeId: input.event_type_id,
      visitTypeName: input.visit_type_name,
      dateFrom: input.date_from,
      dateTo: input.date_to,
      timezone: input.timezone,
    },
    ctx
  )
}

export async function handleBookAppointment(
  input: {
    patient_id?: string
    patient_name?: string
    event_type_id?: string
    visit_type_name?: string
    start_time: string
    timezone?: string
    reason?: string
  },
  ctx: RequestContext
) {
  return runHealix(
    'bookAppointment',
    {
      patientId: input.patient_id,
      patientName: input.patient_name,
      eventTypeId: input.event_type_id,
      visitTypeName: input.visit_type_name,
      startTime: input.start_time,
      timezone: input.timezone,
      reason: input.reason,
    },
    ctx
  )
}

export async function handleRescheduleAppointment(
  input: { appointment_id: string; start_time: string; timezone?: string },
  ctx: RequestContext
) {
  return runHealix(
    'rescheduleAppointment',
    {
      appointmentId: input.appointment_id,
      startTime: input.start_time,
      timezone: input.timezone,
    },
    ctx
  )
}

export async function handleCancelAppointment(input: { appointment_id: string }, ctx: RequestContext) {
  return runHealix('cancelAppointment', { appointmentId: input.appointment_id }, ctx)
}

export async function handleCheckDoNotSchedule(
  input: { first_name: string; last_name: string; dob?: string },
  ctx: RequestContext
) {
  requireStaffScope(ctx)
  const onList = isOnDoNotScheduleList({
    firstName: input.first_name,
    lastName: input.last_name,
    dateOfBirth: input.dob,
  })
  const output = { on_do_not_schedule_list: onList }
  await audit('check_do_not_schedule', ctx, output)
  return { output }
}

export async function handleRunEligibility(
  input: { patient_id?: string; patient_name?: string; policy_id?: string },
  ctx: RequestContext
) {
  return runHealix(
    'checkInsuranceEligibility',
    {
      patientId: input.patient_id,
      patientName: input.patient_name,
      policyId: input.policy_id,
    },
    ctx
  )
}

export async function handleGetEligibilityStatus(
  input: { patient_id?: string; check_id?: string },
  ctx: RequestContext
) {
  const { practiceId } = requireStaffScope(ctx)
  const check = await prisma.eligibilityCheck.findFirst({
    where: {
      practiceId,
      ...(input.check_id ? { id: input.check_id } : {}),
      ...(input.patient_id ? { patientId: input.patient_id } : {}),
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      patientId: true,
      policyId: true,
      source: true,
      status: true,
      errorMessage: true,
      createdAt: true,
      completedAt: true,
    },
  })
  const output = check
    ? { success: true, check }
    : { success: false, message: 'No eligibility check found' }
  await audit('get_eligibility_status', ctx, output, input.patient_id ?? check?.patientId ?? null)
  return { output }
}

export async function handleStartVerificationCall(
  input: { patient_id?: string; patient_name?: string; policy_id?: string; insurer_phone?: string },
  ctx: RequestContext
) {
  return runHealix(
    'startInsuranceVerificationCall',
    {
      patientId: input.patient_id,
      patientName: input.patient_name,
      policyId: input.policy_id,
      insurerPhone: input.insurer_phone,
    },
    ctx
  )
}

export async function handleListInbox(
  input: { status?: 'open' | 'pending' | 'resolved'; limit?: number },
  ctx: RequestContext
) {
  const { practiceId } = requireStaffScope(ctx)
  const threads = await prisma.communicationConversation.findMany({
    where: {
      practiceId,
      ...(input.status ? { status: input.status } : {}),
    },
    orderBy: { lastMessageAt: 'desc' },
    take: input.limit ?? 20,
    select: {
      id: true,
      patientId: true,
      channel: true,
      status: true,
      subject: true,
      lastMessageAt: true,
      lastMessagePreview: true,
      patient: { select: { name: true } },
    },
  })
  const output = {
    success: true,
    threads: threads.map((thread) => ({
      id: thread.id,
      patientId: thread.patientId,
      patientName: thread.patient.name,
      channel: thread.channel,
      status: thread.status,
      subject: thread.subject,
      lastMessageAt: thread.lastMessageAt,
      preview: thread.lastMessagePreview,
    })),
  }
  await audit('list_inbox', ctx, output)
  return { output }
}

export async function handleGetThread(input: { conversation_id: string }, ctx: RequestContext) {
  const { practiceId } = requireStaffScope(ctx)
  const thread = await prisma.communicationConversation.findFirst({
    where: { id: input.conversation_id, practiceId },
    include: {
      patient: { select: { id: true, name: true } },
      messages: {
        orderBy: { createdAt: 'desc' },
        take: 30,
        select: {
          id: true,
          direction: true,
          type: true,
          body: true,
          channel: true,
          createdAt: true,
        },
      },
    },
  })
  if (!thread) {
    return { output: { success: false, message: 'Thread not found' } }
  }
  const output = {
    success: true,
    thread: {
      id: thread.id,
      patientId: thread.patientId,
      patientName: thread.patient.name,
      status: thread.status,
      channel: thread.channel,
      subject: thread.subject,
      messages: thread.messages.reverse(),
    },
  }
  await audit('get_thread', ctx, output, thread.patientId)
  return { output }
}

export async function handleDraftReply(
  input: { patient_id: string; channel?: 'sms' | 'email'; content: string },
  ctx: RequestContext
) {
  return runHealix(
    'draftMessage',
    { patientId: input.patient_id, channel: input.channel ?? 'sms', content: input.content },
    ctx
  )
}

export async function handleSendSmsStaff(
  input: { patient_id?: string; patient_name?: string; message: string },
  ctx: RequestContext
) {
  return runHealix(
    'sendSms',
    { patientId: input.patient_id, patientName: input.patient_name, message: input.message },
    ctx
  )
}

export async function handleSendEmail(
  input: { patient_id: string; subject?: string; body: string },
  ctx: RequestContext
) {
  const { practiceId } = requireStaffScope(ctx)
  const patient = await prisma.patient.findFirst({
    where: { id: input.patient_id, practiceId, deletedAt: null },
    select: { id: true, name: true, email: true, emailOptIn: true },
  })
  if (!patient) {
    return { output: { success: false, message: 'Patient not found' } }
  }
  if (!patient.email) {
    return { output: { success: false, message: 'Patient does not have an email address' } }
  }
  const client = await getResendClient(practiceId)
  if (!client) {
    return { output: { success: false, message: 'Email is not configured for this practice' } }
  }
  const result = await client.sendEmail({
    to: patient.email,
    subject: input.subject || 'Message from your care team',
    textContent: input.body,
    htmlContent: `<p>${input.body.replace(/</g, '&lt;')}</p>`,
  })
  const output = {
    success: Boolean(result.success),
    message: result.success ? `Email sent to ${patient.name}` : result.error || 'Failed to send email',
    patientId: patient.id,
  }
  await audit('send_email', ctx, output, patient.id)
  return { output }
}

export async function handleAssignThread(
  input: { conversation_id: string; assignee_user_id?: string },
  ctx: RequestContext
) {
  const { practiceId, userId } = requireStaffScope(ctx)
  const thread = await prisma.communicationConversation.findFirst({
    where: { id: input.conversation_id, practiceId },
    select: { id: true, patientId: true },
  })
  if (!thread) {
    return { output: { success: false, message: 'Thread not found' } }
  }
  const assigneeId = input.assignee_user_id || userId
  const assignee = await prisma.user.findFirst({
    where: { id: assigneeId, practiceId },
    select: { id: true },
  })
  if (!assignee) {
    return { output: { success: false, message: 'Assignee not found in this practice' } }
  }
  await prisma.communicationAssignment.updateMany({
    where: { conversationId: thread.id, practiceId, status: 'active' },
    data: { status: 'resolved' },
  })
  const assignment = await prisma.communicationAssignment.create({
    data: {
      practiceId,
      conversationId: thread.id,
      assignedUserId: assignee.id,
      assignedByUserId: userId,
      status: 'active',
    },
  })
  const output = { success: true, assignmentId: assignment.id, assignedUserId: assignee.id }
  await audit('assign_thread', ctx, output, thread.patientId)
  return { output }
}

export async function handleListTasks(
  input: { patient_id?: string; status?: string; limit?: number },
  ctx: RequestContext
) {
  const { practiceId } = requireStaffScope(ctx)
  const tasks = await prisma.task.findMany({
    where: {
      practiceId,
      deletedAt: null,
      ...(input.patient_id ? { patientId: input.patient_id } : {}),
      ...(input.status ? { status: input.status } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: input.limit ?? 20,
    select: {
      id: true,
      title: true,
      status: true,
      priority: true,
      dueDate: true,
      patientId: true,
      assignedTo: true,
    },
  })
  const output = { success: true, tasks }
  await audit('list_tasks', ctx, output, input.patient_id ?? null)
  return { output }
}

export async function handleCreateTask(
  input: {
    patient_id?: string
    patient_name?: string
    appointment_id?: string
    title: string
    due_at?: string
    priority?: 'low' | 'medium' | 'high'
  },
  ctx: RequestContext
) {
  return runHealix(
    'createTask',
    {
      patientId: input.patient_id,
      patientName: input.patient_name,
      appointmentId: input.appointment_id,
      title: input.title,
      dueAt: input.due_at,
      priority: input.priority,
    },
    ctx
  )
}

export async function handleListFormTemplatesStaff(_input: unknown, ctx: RequestContext) {
  return runHealix('listFormTemplates', {}, ctx)
}

export async function handleRequestForm(
  input: { patient_id?: string; patient_name?: string; form_template_id: string },
  ctx: RequestContext
) {
  return runHealix(
    'requestFormCompletion',
    {
      patientId: input.patient_id,
      patientName: input.patient_name,
      formTemplateId: input.form_template_id,
    },
    ctx
  )
}

export async function handleSendPortalInviteStaff(
  input: { patient_id?: string; patient_name?: string; channel?: 'email' | 'sms' | 'auto' },
  ctx: RequestContext
) {
  return runHealix(
    'sendPortalInvite',
    {
      patientId: input.patient_id,
      patientName: input.patient_name,
      channel: input.channel,
    },
    ctx
  )
}

export async function handleSearchKb(input: { query: string; limit?: number }, ctx: RequestContext) {
  const { practiceId } = requireStaffScope(ctx)
  const matches = await retrieveKnowledgeBaseMatches({
    practiceId,
    query: input.query,
    limit: input.limit ?? 6,
    fallbackToRecent: true,
  })
  const output = { success: true, matches }
  await audit('search_kb', ctx, output)
  return { output }
}

export async function handleListCalls(input: { limit?: number }, ctx: RequestContext) {
  const { practiceId } = requireStaffScope(ctx)
  const calls = await prisma.voiceConversation.findMany({
    where: { practiceId },
    orderBy: { startedAt: 'desc' },
    take: input.limit ?? 20,
    select: {
      id: true,
      patientId: true,
      startedAt: true,
      endedAt: true,
      extractedIntent: true,
      outcome: true,
    },
  })
  const output = { success: true, calls }
  await audit('list_calls', ctx, output)
  return { output }
}

export async function handleGetCallSummary(input: { call_id: string }, ctx: RequestContext) {
  const { practiceId } = requireStaffScope(ctx)
  const call = await prisma.voiceConversation.findFirst({
    where: { id: input.call_id, practiceId },
    select: {
      id: true,
      patientId: true,
      startedAt: true,
      endedAt: true,
      extractedIntent: true,
      outcome: true,
      transcript: true,
    },
  })
  if (!call) {
    return { output: { success: false, message: 'Call not found' } }
  }
  const output = {
    success: true,
    call: {
      id: call.id,
      patientId: call.patientId,
      startedAt: call.startedAt,
      endedAt: call.endedAt,
      intent: call.extractedIntent,
      outcome: call.outcome,
      transcript: redactCallText(call.transcript),
    },
  }
  await audit('get_call_summary', ctx, output, call.patientId)
  return { output }
}

export async function handleGetPracticeContext(_input: unknown, ctx: RequestContext) {
  const { practiceId } = requireStaffScope(ctx)
  const [practice, settings, scheduling] = await Promise.all([
    prisma.practice.findUnique({
      where: { id: practiceId },
      select: { id: true, name: true, phone: true, email: true },
    }),
    prisma.practiceSettings.findUnique({
      where: { practiceId },
      select: { hoursOfOperation: true, ariaScribeEnabled: true },
    }),
    getSchedulingSettings(practiceId).catch(() => null),
  ])
  const output = {
    success: true,
    practice,
    hoursOfOperation: settings?.hoursOfOperation ?? null,
    ariaScribeEnabled: settings?.ariaScribeEnabled ?? false,
    clinicalSystem: scheduling
      ? {
          readSource: (scheduling as { readSource?: string }).readSource ?? null,
          writeSource: (scheduling as { writeSource?: string }).writeSource ?? null,
        }
      : null,
  }
  await audit('get_practice_context', ctx, output)
  return { output }
}

export async function handleGetAppointmentSummary(
  input: { appointment_id: string },
  ctx: RequestContext
) {
  return runHealix('getAppointmentSummary', { appointmentId: input.appointment_id }, ctx)
}
