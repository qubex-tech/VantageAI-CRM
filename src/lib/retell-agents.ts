/**
 * Helpers for creating / updating Retell voice agents together with their
 * Retell LLM response engines (where prompts and tools live).
 */

import type {
  RetellAgent,
  RetellApiClient,
  RetellCreateAgentBody,
  RetellCreateLlmBody,
  RetellLlm,
  RetellUpdateAgentBody,
  RetellUpdateLlmBody,
} from '@/lib/retell-api'

/** LLM fields accepted by the convenience create/update shapes. */
export const RETELL_LLM_FIELD_KEYS = [
  'general_prompt',
  'begin_message',
  'voice_prompt',
  'general_tools',
  'model_config',
  'knowledge_base_ids',
  'kb_config',
  'start_speaker',
  'begin_after_user_silence_ms',
  'allow_begin_message_interruption',
  'starting_state',
  'default_dynamic_variables',
  'mcps',
  'is_transfer_llm',
] as const

export type RetellLlmFieldKey = (typeof RETELL_LLM_FIELD_KEYS)[number]

/**
 * Convenience create payload: agent voice/call fields + optional LLM prompt fields.
 * When `response_engine` is omitted, an LLM is created first from the LLM fields.
 */
export interface CreateAgentWithLlmInput {
  agent_name?: string
  voice_id: string
  language?: string
  webhook_url?: string
  /** Pass through when the LLM already exists. */
  response_engine?: RetellCreateAgentBody['response_engine']
  general_prompt?: string | null
  begin_message?: string | null
  voice_prompt?: string | null
  general_tools?: unknown[] | null
  model_config?: Record<string, unknown> | null
  knowledge_base_ids?: string[] | null
  kb_config?: Record<string, unknown> | null
  start_speaker?: 'user' | 'agent'
  begin_after_user_silence_ms?: number | null
  allow_begin_message_interruption?: boolean | null
  starting_state?: string | null
  default_dynamic_variables?: Record<string, string> | null
  mcps?: unknown[] | null
  is_transfer_llm?: boolean | null
  /** Extra agent-only keys forwarded to create-agent. */
  [key: string]: unknown
}

export function pickLlmFields(
  input: Record<string, unknown>
): RetellCreateLlmBody {
  const body: RetellCreateLlmBody = {}
  const writable = body as Record<string, unknown>
  for (const key of RETELL_LLM_FIELD_KEYS) {
    if (Object.prototype.hasOwnProperty.call(input, key) && input[key] !== undefined) {
      writable[key] = input[key]
    }
  }
  return body
}

export function omitLlmFields(
  input: Record<string, unknown>
): Record<string, unknown> {
  const llmKeys = new Set<string>(RETELL_LLM_FIELD_KEYS)
  const out: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(input)) {
    if (llmKeys.has(key)) continue
    out[key] = value
  }
  return out
}

/**
 * True when the body looks like a convenience create (LLM fields present,
 * no response_engine) rather than a raw Retell create-agent body.
 */
export function isConvenienceCreateAgentBody(
  body: Record<string, unknown>
): boolean {
  if (body.response_engine && typeof body.response_engine === 'object') {
    return false
  }
  return RETELL_LLM_FIELD_KEYS.some((key) =>
    Object.prototype.hasOwnProperty.call(body, key)
  )
}

/**
 * Create LLM (if needed) then agent. Returns both resources.
 */
export async function createAgentWithOptionalLlm(
  client: RetellApiClient,
  input: CreateAgentWithLlmInput
): Promise<{ agent: RetellAgent; llm: RetellLlm | null }> {
  const voiceId = typeof input.voice_id === 'string' ? input.voice_id.trim() : ''
  if (!voiceId) {
    throw new Error('voice_id is required to create a Retell agent')
  }

  let llm: RetellLlm | null = null
  let responseEngine = input.response_engine

  if (!responseEngine) {
    const llmBody = pickLlmFields(input as Record<string, unknown>)
    llm = await client.createRetellLlm(llmBody)
    responseEngine = {
      type: 'retell-llm',
      llm_id: llm.llm_id,
      ...(typeof llm.version === 'number' ? { version: llm.version } : {}),
    }
  }

  const agentOnly = omitLlmFields(input as Record<string, unknown>)
  delete agentOnly.response_engine
  delete agentOnly.voice_id

  const agentBody: RetellCreateAgentBody = {
    ...agentOnly,
    voice_id: voiceId,
    response_engine: responseEngine,
  }

  const agent = await client.createAgent(agentBody)
  return { agent, llm }
}

/**
 * Update agent voice/call settings and optionally the linked Retell LLM prompt/tools.
 * When `llm` fields are provided and the agent uses a retell-llm engine, the LLM is patched.
 */
export async function updateAgentWithOptionalLlm(
  client: RetellApiClient,
  agentId: string,
  input: {
    agent?: RetellUpdateAgentBody
    llm?: RetellUpdateLlmBody
    agentVersion?: number
    llmVersion?: number
  }
): Promise<{ agent: RetellAgent; llm: RetellLlm | null }> {
  let agent =
    input.agent && Object.keys(input.agent).length > 0
      ? await client.updateAgent(agentId, input.agent, input.agentVersion)
      : await client.getAgent(agentId, input.agentVersion)

  let llm: RetellLlm | null = null
  const llmBody = input.llm
  const engine = agent.response_engine

  if (llmBody && Object.keys(llmBody).length > 0) {
    if (engine?.type === 'retell-llm' && typeof engine.llm_id === 'string') {
      const llmVersion =
        input.llmVersion ??
        (typeof engine.version === 'number' ? engine.version : undefined)
      llm = await client.updateRetellLlm(engine.llm_id, llmBody, llmVersion)
    } else {
      throw new Error(
        'Cannot update LLM fields: agent response_engine is not a retell-llm with llm_id'
      )
    }
  }

  return { agent, llm }
}

/**
 * Fetch agent and, when response_engine is retell-llm, also fetch the linked LLM.
 */
export async function getAgentWithLinkedLlm(
  client: RetellApiClient,
  agentId: string,
  version?: number
): Promise<{ agent: RetellAgent; llm: RetellLlm | null }> {
  const agent = await client.getAgent(agentId, version)
  const engine = agent.response_engine
  if (engine?.type === 'retell-llm' && typeof engine.llm_id === 'string') {
    const llmVersion = typeof engine.version === 'number' ? engine.version : undefined
    const llm = await client.getRetellLlm(engine.llm_id, llmVersion)
    return { agent, llm }
  }
  return { agent, llm: null }
}
