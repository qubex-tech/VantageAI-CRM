import { z } from 'zod'
import {
  handleAssignThread,
  handleBookAppointment,
  handleCancelAppointment,
  handleCheckDoNotSchedule,
  handleCreateNote,
  handleCreateTask,
  handleDraftReply,
  handleGetAppointmentSummary,
  handleGetCallSummary,
  handleGetEligibilityStatus,
  handleGetPatientSummaryStaff,
  handleGetPracticeContext,
  handleGetSlots,
  handleGetThread,
  handleGetTimeline,
  handleListCalls,
  handleListFormTemplatesStaff,
  handleListInbox,
  handleListTasks,
  handleListVisitTypes,
  handleRequestForm,
  handleRescheduleAppointment,
  handleRunEligibility,
  handleSearchKb,
  handleSearchPatientsStaff,
  handleSendEmail,
  handleSendPortalInviteStaff,
  handleSendSmsStaff,
  handleStartVerificationCall,
  handleUpdatePreferences,
} from './domain-handlers'

const uuid = z.string().uuid()

export const DOMAIN_TOOL_DEFINITIONS = [
  {
    name: 'search_patients',
    description:
      'Search patients in the current practice by name, phone, or email. Returns candidate matches. If multiple patients match, ask the user which one to use.',
    input_schema: {
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
    },
    inputSchema: z.object({ query: z.string().min(1) }),
    handler: handleSearchPatientsStaff,
  },
  {
    name: 'get_patient_summary',
    description:
      'Get a practice-scoped patient summary: demographics, recent appointments, insurance status, and recent notes. Member IDs are masked unless the purpose and role allow unmasking.',
    input_schema: {
      type: 'object',
      properties: { patient_id: { type: 'string' } },
      required: ['patient_id'],
    },
    inputSchema: z.object({ patient_id: uuid }),
    handler: handleGetPatientSummaryStaff,
  },
  {
    name: 'get_timeline',
    description: 'Get recent timeline events for a patient.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        limit: { type: 'integer', minimum: 1, maximum: 50, default: 20 },
      },
      required: ['patient_id'],
    },
    inputSchema: z.object({
      patient_id: uuid,
      limit: z.number().int().min(1).max(50).optional().default(20),
    }),
    handler: handleGetTimeline,
  },
  {
    name: 'create_note',
    description: 'Create a patient or appointment note. Requires staff approval before execution.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        patient_name: { type: 'string' },
        appointment_id: { type: 'string' },
        content: { type: 'string' },
      },
      required: ['content'],
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      patient_name: z.string().optional(),
      appointment_id: uuid.optional(),
      content: z.string().min(1),
    }),
    handler: handleCreateNote,
  },
  {
    name: 'update_preferences',
    description:
      'Update non-sensitive patient preferences such as preferred contact method. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        patient_name: { type: 'string' },
        preferred_name: { type: 'string' },
        contact_preferences: { type: 'string' },
        language: { type: 'string' },
        marketing_opt_in: { type: 'boolean' },
      },
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      patient_name: z.string().optional(),
      preferred_name: z.string().optional(),
      contact_preferences: z.string().optional(),
      language: z.string().optional(),
      marketing_opt_in: z.boolean().optional(),
    }),
    handler: handleUpdatePreferences,
  },
  {
    name: 'list_visit_types',
    description: 'List appointment visit types available for scheduling.',
    input_schema: { type: 'object', properties: {} },
    inputSchema: z.object({}).passthrough(),
    handler: handleListVisitTypes,
  },
  {
    name: 'get_slots',
    description: 'Get available appointment slots for a visit type and date range.',
    input_schema: {
      type: 'object',
      properties: {
        event_type_id: { type: 'string' },
        visit_type_name: { type: 'string' },
        date_from: { type: 'string' },
        date_to: { type: 'string' },
        timezone: { type: 'string' },
      },
      required: ['date_from', 'date_to'],
    },
    inputSchema: z.object({
      event_type_id: z.string().optional(),
      visit_type_name: z.string().optional(),
      date_from: z.string().min(1),
      date_to: z.string().min(1),
      timezone: z.string().optional(),
    }),
    handler: handleGetSlots,
  },
  {
    name: 'book_appointment',
    description: 'Book a selected slot for a patient. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        patient_name: { type: 'string' },
        event_type_id: { type: 'string' },
        visit_type_name: { type: 'string' },
        start_time: { type: 'string' },
        timezone: { type: 'string' },
        reason: { type: 'string' },
      },
      required: ['start_time'],
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      patient_name: z.string().optional(),
      event_type_id: z.string().optional(),
      visit_type_name: z.string().optional(),
      start_time: z.string().min(1),
      timezone: z.string().optional(),
      reason: z.string().optional(),
    }),
    handler: handleBookAppointment,
  },
  {
    name: 'reschedule_appointment',
    description: 'Move an appointment to a new start time. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        appointment_id: { type: 'string' },
        start_time: { type: 'string' },
        timezone: { type: 'string' },
      },
      required: ['appointment_id', 'start_time'],
    },
    inputSchema: z.object({
      appointment_id: uuid,
      start_time: z.string().min(1),
      timezone: z.string().optional(),
    }),
    handler: handleRescheduleAppointment,
  },
  {
    name: 'cancel_appointment',
    description: 'Cancel an appointment. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: { appointment_id: { type: 'string' } },
      required: ['appointment_id'],
    },
    inputSchema: z.object({ appointment_id: uuid }),
    handler: handleCancelAppointment,
  },
  {
    name: 'check_do_not_schedule',
    description: 'Check whether a caller identity is on the do-not-schedule list. Returns a boolean only.',
    input_schema: {
      type: 'object',
      properties: {
        first_name: { type: 'string' },
        last_name: { type: 'string' },
        dob: { type: 'string' },
      },
      required: ['first_name', 'last_name'],
    },
    inputSchema: z.object({
      first_name: z.string().min(1),
      last_name: z.string().min(1),
      dob: z.string().optional(),
    }),
    handler: handleCheckDoNotSchedule,
  },
  {
    name: 'run_eligibility',
    description: 'Run the insurance eligibility waterfall for a patient. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        patient_name: { type: 'string' },
        policy_id: { type: 'string' },
      },
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      patient_name: z.string().optional(),
      policy_id: uuid.optional(),
    }),
    handler: handleRunEligibility,
  },
  {
    name: 'get_eligibility_status',
    description: 'Get the latest eligibility check status for a patient or check id.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        check_id: { type: 'string' },
      },
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      check_id: uuid.optional(),
    }),
    handler: handleGetEligibilityStatus,
  },
  {
    name: 'start_verification_call',
    description: 'Start an outbound insurance verification call. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        patient_name: { type: 'string' },
        policy_id: { type: 'string' },
        insurer_phone: { type: 'string' },
      },
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      patient_name: z.string().optional(),
      policy_id: uuid.optional(),
      insurer_phone: z.string().optional(),
    }),
    handler: handleStartVerificationCall,
  },
  {
    name: 'list_inbox',
    description: 'List recent communications inbox threads for the practice.',
    input_schema: {
      type: 'object',
      properties: {
        status: { type: 'string' },
        limit: { type: 'integer' },
      },
    },
    inputSchema: z.object({
      status: z.enum(['open', 'pending', 'resolved']).optional(),
      limit: z.number().int().min(1).max(50).optional().default(20),
    }),
    handler: handleListInbox,
  },
  {
    name: 'get_thread',
    description: 'Get a communications thread and recent messages.',
    input_schema: {
      type: 'object',
      properties: { conversation_id: { type: 'string' } },
      required: ['conversation_id'],
    },
    inputSchema: z.object({ conversation_id: uuid }),
    handler: handleGetThread,
  },
  {
    name: 'draft_reply',
    description: 'Create a draft reply on a patient timeline. Does not send. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        channel: { type: 'string' },
        content: { type: 'string' },
      },
      required: ['patient_id', 'content'],
    },
    inputSchema: z.object({
      patient_id: uuid,
      channel: z.enum(['sms', 'email']).optional().default('sms'),
      content: z.string().min(1),
    }),
    handler: handleDraftReply,
  },
  {
    name: 'send_sms',
    description: 'Send an SMS to a patient. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        patient_name: { type: 'string' },
        message: { type: 'string' },
      },
      required: ['message'],
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      patient_name: z.string().optional(),
      message: z.string().min(1),
    }),
    handler: handleSendSmsStaff,
  },
  {
    name: 'send_email',
    description: 'Send an email to a patient. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        subject: { type: 'string' },
        body: { type: 'string' },
      },
      required: ['patient_id', 'body'],
    },
    inputSchema: z.object({
      patient_id: uuid,
      subject: z.string().optional(),
      body: z.string().min(1),
    }),
    handler: handleSendEmail,
  },
  {
    name: 'assign_thread',
    description: 'Assign a communications thread to a staff user. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        conversation_id: { type: 'string' },
        assignee_user_id: { type: 'string' },
      },
      required: ['conversation_id'],
    },
    inputSchema: z.object({
      conversation_id: uuid,
      assignee_user_id: uuid.optional(),
    }),
    handler: handleAssignThread,
  },
  {
    name: 'list_tasks',
    description: 'List staff tasks for the practice, optionally filtered by patient or status.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        status: { type: 'string' },
        limit: { type: 'integer' },
      },
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      status: z.string().optional(),
      limit: z.number().int().min(1).max(50).optional().default(20),
    }),
    handler: handleListTasks,
  },
  {
    name: 'create_task',
    description: 'Create an internal staff task. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        patient_name: { type: 'string' },
        appointment_id: { type: 'string' },
        title: { type: 'string' },
        due_at: { type: 'string' },
        priority: { type: 'string' },
      },
      required: ['title'],
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      patient_name: z.string().optional(),
      appointment_id: uuid.optional(),
      title: z.string().min(1),
      due_at: z.string().optional(),
      priority: z.enum(['low', 'medium', 'high']).optional(),
    }),
    handler: handleCreateTask,
  },
  {
    name: 'list_form_templates',
    description: 'List published patient form templates.',
    input_schema: { type: 'object', properties: {} },
    inputSchema: z.object({}).passthrough(),
    handler: handleListFormTemplatesStaff,
  },
  {
    name: 'request_form',
    description: 'Request that a patient complete a form. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        patient_name: { type: 'string' },
        form_template_id: { type: 'string' },
      },
      required: ['form_template_id'],
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      patient_name: z.string().optional(),
      form_template_id: uuid,
    }),
    handler: handleRequestForm,
  },
  {
    name: 'send_portal_invite',
    description: 'Send a patient portal invite. Requires staff approval.',
    input_schema: {
      type: 'object',
      properties: {
        patient_id: { type: 'string' },
        patient_name: { type: 'string' },
        channel: { type: 'string' },
      },
    },
    inputSchema: z.object({
      patient_id: uuid.optional(),
      patient_name: z.string().optional(),
      channel: z.enum(['email', 'sms', 'auto']).optional(),
    }),
    handler: handleSendPortalInviteStaff,
  },
  {
    name: 'search_kb',
    description: 'Search the practice knowledge base and return cited snippets.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string' },
        limit: { type: 'integer' },
      },
      required: ['query'],
    },
    inputSchema: z.object({
      query: z.string().min(1),
      limit: z.number().int().min(1).max(10).optional().default(6),
    }),
    handler: handleSearchKb,
  },
  {
    name: 'list_calls',
    description: 'List recent voice calls for the practice.',
    input_schema: {
      type: 'object',
      properties: { limit: { type: 'integer' } },
    },
    inputSchema: z.object({
      limit: z.number().int().min(1).max(50).optional().default(20),
    }),
    handler: handleListCalls,
  },
  {
    name: 'get_call_summary',
    description: 'Get a redacted call summary and outcome.',
    input_schema: {
      type: 'object',
      properties: { call_id: { type: 'string' } },
      required: ['call_id'],
    },
    inputSchema: z.object({ call_id: uuid }),
    handler: handleGetCallSummary,
  },
  {
    name: 'get_practice_context',
    description: 'Get non-secret practice context: hours, clinical system, and feature flags.',
    input_schema: { type: 'object', properties: {} },
    inputSchema: z.object({}).passthrough(),
    handler: handleGetPracticeContext,
  },
  {
    name: 'get_appointment_summary',
    description: 'Get appointment details including patient contact.',
    input_schema: {
      type: 'object',
      properties: { appointment_id: { type: 'string' } },
      required: ['appointment_id'],
    },
    inputSchema: z.object({ appointment_id: uuid }),
    handler: handleGetAppointmentSummary,
  },
] as const
