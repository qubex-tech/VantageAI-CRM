export const MCP_PURPOSES = [
  'insurance_verification',
  'staff_ops',
  'scheduling',
  'communications',
] as const

export type McpPurpose = (typeof MCP_PURPOSES)[number]

export const INSURANCE_VERIFICATION_TOOLS = [
  'resolve_patient_for_scheduling',
  'get_insurance_verification_context',
  'get_patient_identity',
  'list_insurance_policies',
  'get_insurance_policy_details',
  'get_verification_bundle',
  'search_patient_by_demographics',
  'get_upcoming_appointments',
  'get_previous_appointments',
  'get_patient_referrals',
] as const

export const SCHEDULING_TOOLS = [
  'search_patients',
  'get_patient_summary',
  'get_appointment_summary',
  'list_visit_types',
  'get_slots',
  'get_upcoming_appointments',
  'get_previous_appointments',
  'book_appointment',
  'reschedule_appointment',
  'cancel_appointment',
  'check_do_not_schedule',
  'resolve_patient_for_scheduling',
] as const

export const COMMUNICATION_TOOLS = [
  'search_patients',
  'get_patient_summary',
  'list_inbox',
  'get_thread',
  'draft_reply',
  'send_sms',
  'send_email',
  'assign_thread',
  'search_kb',
] as const

export const STAFF_OPS_TOOLS = [
  ...INSURANCE_VERIFICATION_TOOLS,
  'search_patients',
  'get_patient_summary',
  'get_timeline',
  'create_note',
  'update_preferences',
  'list_visit_types',
  'get_slots',
  'book_appointment',
  'reschedule_appointment',
  'cancel_appointment',
  'check_do_not_schedule',
  'run_eligibility',
  'get_eligibility_status',
  'start_verification_call',
  'list_inbox',
  'get_thread',
  'draft_reply',
  'send_sms',
  'send_email',
  'assign_thread',
  'list_tasks',
  'create_task',
  'list_form_templates',
  'request_form',
  'send_portal_invite',
  'search_kb',
  'list_calls',
  'get_call_summary',
  'get_practice_context',
  'get_appointment_summary',
] as const

const PURPOSE_TOOLS: Record<McpPurpose, readonly string[]> = {
  insurance_verification: INSURANCE_VERIFICATION_TOOLS,
  staff_ops: STAFF_OPS_TOOLS,
  scheduling: SCHEDULING_TOOLS,
  communications: COMMUNICATION_TOOLS,
}

export function isMcpPurpose(value: string | null | undefined): value is McpPurpose {
  return !!value && (MCP_PURPOSES as readonly string[]).includes(value)
}

export function toolsForPurpose(purpose: string): readonly string[] {
  if (isMcpPurpose(purpose)) return PURPOSE_TOOLS[purpose]
  return []
}

export function isToolAllowedForPurpose(toolName: string, purpose: string): boolean {
  return toolsForPurpose(purpose).includes(toolName)
}

export const WRITE_TOOLS = new Set([
  'create_note',
  'update_preferences',
  'book_appointment',
  'reschedule_appointment',
  'cancel_appointment',
  'run_eligibility',
  'start_verification_call',
  'draft_reply',
  'send_sms',
  'send_email',
  'assign_thread',
  'create_task',
  'request_form',
  'send_portal_invite',
  'createTask',
  'createNote',
  'draftMessage',
  'updatePatientFields',
  'requestFormCompletion',
  'sendPortalInvite',
  'sendSms',
  'bookAppointment',
  'startInsuranceVerificationCall',
  'checkInsuranceEligibility',
  'cancelAppointment',
  'rescheduleAppointment',
])

export function isWriteTool(toolName: string): boolean {
  return WRITE_TOOLS.has(toolName)
}
