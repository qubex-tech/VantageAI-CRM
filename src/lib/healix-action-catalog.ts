export type HealixActionCatalogEntry = {
  id: string
  label: string
  description: string
  toolName?: string
  requiredArgs?: string[]
  example?: string
  executable: boolean
}

export const HEALIX_ACTION_CATALOG: HealixActionCatalogEntry[] = [
  {
    id: 'create-task',
    label: 'Create internal task',
    description: 'Create a staff task tied to a patient or appointment.',
    toolName: 'createTask',
    requiredArgs: ['patientId|patientName|appointmentId', 'title'],
    example: 'Create a task to call the patient tomorrow.',
    executable: true,
  },
  {
    id: 'create-note',
    label: 'Add patient note',
    description: 'Add a note to the patient timeline.',
    toolName: 'createNote',
    requiredArgs: ['patientId|patientName|appointmentId', 'content'],
    example: 'Add a note about insurance follow-up.',
    executable: true,
  },
  {
    id: 'draft-message',
    label: 'Draft patient message',
    description: 'Draft an email or SMS for a patient (use only when the user asks for a draft).',
    toolName: 'draftMessage',
    requiredArgs: ['patientId|patientName', 'channel', 'content'],
    example: 'Draft an SMS confirming next appointment.',
    executable: true,
  },
  {
    id: 'update-patient-fields',
    label: 'Update patient preferences',
    description: 'Update non-sensitive patient fields (preferred contact, language, marketing opt-in).',
    toolName: 'updatePatientFields',
    requiredArgs: ['patientId|patientName', 'patch'],
    example: 'Update preferred contact method to SMS.',
    executable: true,
  },
  {
    id: 'send-portal-invite',
    label: 'Send patient portal invite',
    description: 'Send a secure portal invite via email or SMS.',
    toolName: 'sendPortalInvite',
    requiredArgs: ['patientId|patientName', 'channel'],
    example: 'Send a portal invite via SMS.',
    executable: true,
  },
  {
    id: 'list-form-templates',
    label: 'List form templates',
    description: 'List available form templates for intake, insurance, and updates.',
    toolName: 'listFormTemplates',
    requiredArgs: [],
    example: 'Show me available intake forms.',
    executable: true,
  },
  {
    id: 'request-form-completion',
    label: 'Request form completion',
    description: 'Create a form request and optionally send a notification with a link.',
    toolName: 'requestFormCompletion',
    requiredArgs: ['patientId|patientName', 'formTemplateId'],
    example: 'Send an insurance update form via SMS.',
    executable: true,
  },
  {
    id: 'send-sms',
    label: 'Send SMS',
    description: 'Send a direct SMS to a patient (use when the user asks to send; requires Twilio).',
    toolName: 'sendSms',
    requiredArgs: ['patientId|patientName', 'message'],
    example: 'Text the patient to confirm we received their documents.',
    executable: true,
  },
  {
    id: 'check-insurance-eligibility',
    label: 'Check insurance eligibility (Availity)',
    description:
      'Run Availity API eligibility check; falls back to portal RPA (if enabled) then voice verification.',
    toolName: 'checkInsuranceEligibility',
    requiredArgs: ['patientId|patientName', 'policyId(optional)'],
    example: 'Check if this patient\'s insurance is active before their visit.',
    executable: true,
  },
  {
    id: 'start-insurance-verification-call',
    label: 'Start insurance verification call',
    description: 'Initiate an outbound Retell call to the insurer using patient + policy context.',
    toolName: 'startInsuranceVerificationCall',
    requiredArgs: ['patientId|patientName', 'policyId(optional)', 'insurerPhone(optional if already on file)'],
    example: 'Call the insurer for this patient and verify benefits.',
    executable: true,
  },
  {
    id: 'list-appointment-types',
    label: 'List appointment types',
    description: 'List available appointment visit types for scheduling.',
    toolName: 'listAppointmentTypes',
    requiredArgs: [],
    example: 'Show me available appointment types.',
    executable: true,
  },
  {
    id: 'get-appointment-slots',
    label: 'Get appointment slots',
    description: 'Find available slots for a visit type and date range.',
    toolName: 'getAppointmentSlots',
    requiredArgs: ['eventTypeId|visitTypeName', 'dateFrom', 'dateTo', 'timezone'],
    example: 'Find slots for a follow-up next week.',
    executable: true,
  },
  {
    id: 'book-appointment',
    label: 'Book appointment',
    description: 'Book a selected slot for a patient.',
    toolName: 'bookAppointment',
    requiredArgs: ['patientId|patientName', 'eventTypeId|visitTypeName', 'startTime', 'timezone'],
    example: 'Book the 10:00 AM slot for the patient.',
    executable: true,
  },
  {
    id: 'schedule-appointment',
    label: 'Schedule appointment',
    description: 'Guide scheduling by listing appointment types, fetching slots, and booking.',
    example: 'Schedule a 30-min follow-up next Tuesday morning.',
    executable: true,
  },
  {
    id: 'reschedule-appointment',
    label: 'Reschedule appointment',
    description: 'Move an appointment to a new time and notify the patient.',
    toolName: 'rescheduleAppointment',
    requiredArgs: ['appointmentId', 'startTime'],
    example: 'Reschedule the appointment to Thursday at 2pm.',
    executable: true,
  },
  {
    id: 'cancel-appointment',
    label: 'Cancel appointment',
    description: 'Cancel an appointment and notify the patient.',
    toolName: 'cancelAppointment',
    requiredArgs: ['appointmentId'],
    example: 'Cancel the appointment and notify the patient.',
    executable: true,
  },
  {
    id: 'collect-payment',
    label: 'Collect payment',
    description: 'Initiate a payment collection workflow and send a payment link.',
    example: 'Send a payment link for the outstanding balance.',
    executable: false,
  },
  {
    id: 'update-insurance',
    label: 'Update insurance details',
    description: 'Update insurance policy information for the patient.',
    example: 'Update insurance policy number and provider.',
    executable: false,
  },
]

export function formatHealixActionCatalog(): string {
  return HEALIX_ACTION_CATALOG.map((action) => {
    const lines = [
      `- ${action.label}${action.toolName ? ` (tool: ${action.toolName})` : ''}`,
      `  ${action.description}`,
    ]
    if (action.requiredArgs && action.requiredArgs.length > 0) {
      lines.push(`  Required: ${action.requiredArgs.join(', ')}`)
    }
    if (action.example) {
      lines.push(`  Example: ${action.example}`)
    }
    if (!action.executable) {
      lines.push(`  Note: Not executable yet; suggest a task or ask for clarification.`)
    }
    return lines.join('\n')
  }).join('\n')
}
