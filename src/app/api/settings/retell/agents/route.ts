import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { createAgentWithOptionalLlm, omitLlmFields } from '@/lib/retell-agents'
import {
  formatZodError,
  requireRetellClient,
  retellHttpStatus,
} from '../_practice'

const listQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(1000).optional(),
  paginationKey: z.string().optional(),
  sortOrder: z.enum(['ascending', 'descending']).optional(),
  channel: z.enum(['voice', 'chat', 'sms']).optional(),
})

const createAgentSchema = z
  .object({
    voice_id: z.string().min(1, 'voice_id is required'),
    agent_name: z.string().optional(),
    language: z.string().optional(),
    webhook_url: z.string().url().optional().or(z.literal('')),
    response_engine: z
      .object({
        type: z.string().min(1),
        llm_id: z.string().optional(),
        conversation_flow_id: z.string().optional(),
        version: z.number().optional(),
      })
      .passthrough()
      .optional(),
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
  .superRefine((val, ctx) => {
    if (!val.response_engine) return
    if (val.response_engine.type === 'retell-llm' && !val.response_engine.llm_id) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'response_engine.llm_id is required when type is retell-llm',
        path: ['response_engine', 'llm_id'],
      })
    }
  })

/**
 * GET /api/settings/retell/agents
 * List Retell voice agents for the practice (uses practice Retell API key).
 * Query: practiceId (Vantage Admin), limit, paginationKey, sortOrder, channel
 */
export async function GET(req: NextRequest) {
  try {
    const ctx = await requireRetellClient(req)
    if (!ctx.ok) return ctx.response

    const parsed = listQuerySchema.safeParse({
      limit: req.nextUrl.searchParams.get('limit') ?? undefined,
      paginationKey: req.nextUrl.searchParams.get('paginationKey') ?? undefined,
      sortOrder: req.nextUrl.searchParams.get('sortOrder') ?? undefined,
      channel: req.nextUrl.searchParams.get('channel') ?? undefined,
    })
    if (!parsed.success) {
      return NextResponse.json(
        { error: `Validation error: ${formatZodError(parsed.error)}` },
        { status: 400 }
      )
    }

    const filterCriteria: Record<string, unknown> = {}
    if (parsed.data.channel) {
      filterCriteria.channel = { op: 'eq', value: parsed.data.channel }
    }

    const result = await ctx.client.listAgents({
      limit: parsed.data.limit,
      paginationKey: parsed.data.paginationKey,
      sortOrder: parsed.data.sortOrder,
      filterCriteria: Object.keys(filterCriteria).length > 0 ? filterCriteria : undefined,
    })

    return NextResponse.json({
      agents: result.agents,
      hasMore: result.hasMore,
      paginationKey: result.paginationKey,
    })
  } catch (error) {
    const zodMessage = formatZodError(error)
    if (zodMessage) {
      return NextResponse.json({ error: `Validation error: ${zodMessage}` }, { status: 400 })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to list Retell agents' },
      { status: retellHttpStatus(error) }
    )
  }
}

/**
 * POST /api/settings/retell/agents
 * Create a Retell agent. Body may be:
 * - Full Retell create-agent body (`response_engine` + `voice_id`), or
 * - Convenience shape with `voice_id` + optional LLM fields (`general_prompt`, etc.) —
 *   creates LLM then agent when `response_engine` is omitted.
 */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireRetellClient(req)
    if (!ctx.ok) return ctx.response

    const body = await req.json()
    const validated = createAgentSchema.parse(body)

    if (validated.response_engine) {
      const agentOnly = omitLlmFields(validated as Record<string, unknown>)
      const agent = await ctx.client.createAgent({
        ...agentOnly,
        voice_id: validated.voice_id,
        response_engine: validated.response_engine,
      })
      return NextResponse.json({ agent, llm: null }, { status: 201 })
    }

    const { agent, llm } = await createAgentWithOptionalLlm(ctx.client, {
      ...(validated as Record<string, unknown>),
      voice_id: validated.voice_id,
    })

    return NextResponse.json({ agent, llm }, { status: 201 })
  } catch (error) {
    const zodMessage = formatZodError(error)
    if (zodMessage) {
      return NextResponse.json({ error: `Validation error: ${zodMessage}` }, { status: 400 })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create Retell agent' },
      { status: retellHttpStatus(error) }
    )
  }
}
