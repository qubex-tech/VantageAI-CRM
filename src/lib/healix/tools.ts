import type OpenAI from 'openai'
import { listInternalTools } from '@/lib/mcp/internal'
import { isWriteTool } from '@/lib/mcp/purposes'

const TOOL_LABELS: Record<string, string> = {
  search_patients: 'Looking up patients',
  get_patient_summary: 'Loading patient summary',
  get_timeline: 'Loading patient timeline',
  create_note: 'Preparing a note',
  update_preferences: 'Preparing preference update',
  list_visit_types: 'Listing visit types',
  get_slots: 'Checking appointment slots',
  book_appointment: 'Preparing to book',
  reschedule_appointment: 'Preparing to reschedule',
  cancel_appointment: 'Preparing to cancel',
  check_do_not_schedule: 'Checking do-not-schedule list',
  run_eligibility: 'Preparing eligibility check',
  get_eligibility_status: 'Checking eligibility status',
  start_verification_call: 'Preparing verification call',
  list_inbox: 'Loading inbox',
  get_thread: 'Opening thread',
  draft_reply: 'Preparing draft reply',
  send_sms: 'Preparing SMS',
  send_email: 'Preparing email',
  assign_thread: 'Preparing assignment',
  list_tasks: 'Loading tasks',
  create_task: 'Preparing a task',
  list_form_templates: 'Listing forms',
  request_form: 'Preparing form request',
  send_portal_invite: 'Preparing portal invite',
  search_kb: 'Searching knowledge base',
  list_calls: 'Loading calls',
  get_call_summary: 'Loading call summary',
  get_practice_context: 'Loading practice context',
  get_appointment_summary: 'Loading appointment',
  get_upcoming_appointments: 'Checking upcoming appointments',
  get_previous_appointments: 'Checking past appointments',
}

export function healixOpenAiTools(): OpenAI.Chat.Completions.ChatCompletionTool[] {
  return listInternalTools('staff_ops').map((tool) => ({
    type: 'function',
    function: {
      name: tool.name,
      description: tool.description,
      parameters: tool.input_schema as Record<string, unknown>,
    },
  }))
}

export function healixResponseTools(): OpenAI.Responses.FunctionTool[] {
  return listInternalTools('staff_ops').map((tool) => ({
    type: 'function',
    name: tool.name,
    description: tool.description,
    parameters: tool.input_schema as Record<string, unknown>,
    strict: false,
  }))
}

export function healixToolLabel(toolName: string): string {
  return TOOL_LABELS[toolName] || `Running ${toolName}`
}

export function healixToolRisk(toolName: string): 'low' | 'medium' | 'high' {
  if (!isWriteTool(toolName)) return 'low'
  if (
    toolName === 'send_sms' ||
    toolName === 'send_email' ||
    toolName === 'book_appointment' ||
    toolName === 'cancel_appointment' ||
    toolName === 'reschedule_appointment' ||
    toolName === 'start_verification_call' ||
    toolName === 'run_eligibility'
  ) {
    return 'high'
  }
  return 'medium'
}

export { isWriteTool }
