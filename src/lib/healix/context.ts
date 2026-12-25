import { retrieveKnowledgeBaseMatches } from '@/lib/ai/knowledgeBase'
import { formatDateTime, formatDateOnly } from '@/lib/timezone'
import { prisma } from '@/lib/db'

export async function buildHealixContextString(params: {
  practiceId: string
  userMessage: string
  contextPayload?: Record<string, unknown> | null
  timeZone?: string
  locale?: string
}): Promise<string> {
  const parts: string[] = []
  const context = params.contextPayload || {}
  if (typeof context.route === 'string') parts.push(`Current page: ${context.route}`)
  if (typeof context.screenTitle === 'string') parts.push(`Screen: ${context.screenTitle}`)
  if (typeof context.patientId === 'string') parts.push(`Viewing patient ID: ${context.patientId}`)
  if (typeof context.appointmentId === 'string') parts.push(`Viewing appointment ID: ${context.appointmentId}`)
  if (typeof context.conversationId === 'string') {
    parts.push(`Viewing inbox conversation ID: ${context.conversationId}`)
  }
  if (params.timeZone) parts.push(`User time zone: ${params.timeZone}`)

  const patientSummary = context.patientSummary as Record<string, unknown> | undefined
  if (patientSummary) {
    parts.push('Patient summary is available from the current page. Confirm details with get_patient_summary if needed.')
    if (typeof patientSummary.name === 'string') parts.push(`Patient name: ${patientSummary.name}`)
  }
  const appointmentSummary = context.appointmentSummary as Record<string, unknown> | undefined
  if (appointmentSummary) {
    parts.push('Appointment summary is available from the current page. Confirm details with get_appointment_summary if needed.')
    if (appointmentSummary.startTime) {
      parts.push(
        `Appointment start: ${formatDateTime(String(appointmentSummary.startTime), {
          timeZone: params.timeZone,
          locale: params.locale,
        })}`
      )
    }
  }

  const dashboard = context.dashboardContext as
    | {
        windowStart?: string
        windowEnd?: string
        upcomingAppointments?: Array<{ patientName?: string; startTime?: string; visitType?: string | null }>
      }
    | undefined
  if (dashboard) {
    parts.push('Dashboard context is available for the current window.')
    if (dashboard.windowStart && dashboard.windowEnd) {
      parts.push(
        `Window: ${formatDateOnly(dashboard.windowStart, { timeZone: params.timeZone, locale: params.locale })} to ${formatDateOnly(dashboard.windowEnd, { timeZone: params.timeZone, locale: params.locale })}`
      )
    }
    dashboard.upcomingAppointments?.slice(0, 5).forEach((apt) => {
      if (!apt.startTime) return
      parts.push(
        `- ${apt.patientName || 'Patient'} ${formatDateTime(apt.startTime, { timeZone: params.timeZone, locale: params.locale })}${apt.visitType ? ` (${apt.visitType})` : ''}`
      )
    })
  }

  const kbMatches = await retrieveKnowledgeBaseMatches({
    practiceId: params.practiceId,
    query: params.userMessage,
    limit: 4,
    fallbackToRecent: false,
  })
  if (kbMatches.length > 0) {
    parts.push('Knowledge Base matches:')
    kbMatches.forEach((item) => {
      parts.push(`- ${item.title || 'KB item'}: ${item.summary || item.snippet || ''}`)
    })
  }

  if (/\btomorrow\b/i.test(params.userMessage) && /\b(schedule|appointment)/i.test(params.userMessage)) {
    const tomorrow = await buildTomorrowSchedule(params.practiceId, params.timeZone, params.locale)
    if (tomorrow) parts.push(tomorrow)
  }

  return parts.join('\n')
}

async function buildTomorrowSchedule(practiceId: string, timeZone?: string, locale?: string) {
  const effectiveTimeZone = timeZone || 'America/Chicago'
  const now = new Date()
  const dateKeyFormatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: effectiveTimeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const tomorrowKey = dateKeyFormatter.format(new Date(now.getTime() + 24 * 60 * 60 * 1000))
  const appointments = await prisma.appointment.findMany({
    where: {
      practiceId,
      startTime: {
        gte: new Date(now.getTime() - 24 * 60 * 60 * 1000),
        lte: new Date(now.getTime() + 72 * 60 * 60 * 1000),
      },
    },
    orderBy: { startTime: 'asc' },
    select: {
      startTime: true,
      status: true,
      visitType: true,
      patient: { select: { name: true } },
    },
  })
  const tomorrow = appointments.filter((appointment) => {
    const status = appointment.status?.toLowerCase?.() || ''
    return (
      dateKeyFormatter.format(appointment.startTime) === tomorrowKey &&
      status !== 'cancelled' &&
      status !== 'canceled' &&
      status !== 'no_show'
    )
  })
  if (tomorrow.length === 0) {
    return `Tomorrow schedule (${effectiveTimeZone}): no appointments found.`
  }
  return [
    `Tomorrow schedule (${effectiveTimeZone}): ${tomorrow.length} appointment(s).`,
    ...tomorrow.slice(0, 20).map(
      (appointment) =>
        `- ${formatDateTime(appointment.startTime, { timeZone: effectiveTimeZone, locale })} — ${appointment.patient?.name || 'Unknown patient'}${appointment.visitType ? ` (${appointment.visitType})` : ''} [${appointment.status}]`
    ),
  ].join('\n')
}
