import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  getAgentWithLinkedLlm,
  pickLlmFields,
  updateAgentWithOptionalLlm,
  omitLlmFields,
} from '@/lib/retell-agents'
import {
  formatZodError,
  parseOptionalInt,
  requireRetellClient,
  retellHttpStatus,
} from '../../_practice'

const updateSchema = z
  .object({
    agent_name: z.string().nullable().optional(),
    voice_id: z.string().optional(),
    language: z.string().optional(),
    webhook_url: z.string().url().nullable().optional().or(z.literal('')),
    response_engine: z
      .object({
        type: z.string().min(1),
        llm_id: z.string().optional(),
        conversation_flow_id: z.string().optional(),
        version: z.number().optional(),
      })
      .passthrough()
      .optional(),
    // Nested optional LLM patch
    llm: z.record(z.unknown()).optional(),
    // Flat convenience LLM fields (also accepted at top level)
    general_prompt: z.string().nullable().optional(),
    begin_message: z.string().nullable().optional(),
    voice_prompt: z.string().nullable().optional(),
    general_tools: z.array(z.unknown()).nullable().optional(),
    model_config: z.record(z.unknown()).nullable().optional(),
    knowledge_base_ids: z.array(z.string()).nullable().optional(),
    default_dynamic_variables: z.record(z.string()).nullable().optional(),
    mcps: z.array(z.unknown()).nullable().optional(),
  })
  .passthrough()

/**
 * GET /api/settings/retell/agents/[agentId]
 * Returns `{ agent, llm }` — when response_engine.type === 'retell-llm', also
 * fetches the linked Retell LLM so callers can see prompt/tools in one response.
 * Query: practiceId (Vantage Admin), version
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  try {
    const ctx = await requireRetellClient(req)
    if (!ctx.ok) return ctx.response

    const { agentId } = await params
    if (!agentId) {
      return NextResponse.json({ error: 'agentId is required' }, { status: 400 })
    }

    const version = parseOptionalInt(req.nextUrl.searchParams.get('version'))
    const result = await getAgentWithLinkedLlm(ctx.client, agentId, version)
    return NextResponse.json(result)
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to get Retell agent' },
      { status: retellHttpStatus(error) }
    )
  }
}

/**
 * PATCH /api/settings/retell/agents/[agentId]
 * Update agent voice/call settings. Optional LLM fields (nested `llm` or flat
 * general_prompt/begin_message/...) update the linked retell-llm response engine.
 * Query: practiceId, version (agent), llmVersion
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  try {
    const ctx = await requireRetellClient(req)
    if (!ctx.ok) return ctx.response

    const { agentId } = await params
    if (!agentId) {
      return NextResponse.json({ error: 'agentId is required' }, { status: 400 })
    }

    const body = updateSchema.parse(await req.json())
    const agentVersion = parseOptionalInt(req.nextUrl.searchParams.get('version'))
    const llmVersion = parseOptionalInt(req.nextUrl.searchParams.get('llmVersion'))

    const flatLlm = pickLlmFields(body as Record<string, unknown>)
    const nestedLlm =
      body.llm && typeof body.llm === 'object'
        ? pickLlmFields(body.llm as Record<string, unknown>)
        : {}
    const llmPatch = { ...flatLlm, ...nestedLlm }

    const agentOnly = omitLlmFields(body as Record<string, unknown>)
    delete agentOnly.llm

    const result = await updateAgentWithOptionalLlm(ctx.client, agentId, {
      agent: agentOnly,
      llm: Object.keys(llmPatch).length > 0 ? llmPatch : undefined,
      agentVersion,
      llmVersion,
    })

    return NextResponse.json(result)
  } catch (error) {
    const zodMessage = formatZodError(error)
    if (zodMessage) {
      return NextResponse.json({ error: `Validation error: ${zodMessage}` }, { status: 400 })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update Retell agent' },
      { status: retellHttpStatus(error) }
    )
  }
}
