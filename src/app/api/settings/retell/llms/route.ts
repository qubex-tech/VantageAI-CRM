import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  formatZodError,
  requireRetellClient,
  retellHttpStatus,
} from '../_practice'

const listQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(1000).optional(),
  paginationKey: z.string().optional(),
  sortOrder: z.enum(['ascending', 'descending']).optional(),
})

const createLlmSchema = z
  .object({
    general_prompt: z.string().nullable().optional(),
    begin_message: z.string().nullable().optional(),
    voice_prompt: z.string().nullable().optional(),
    general_tools: z.array(z.unknown()).nullable().optional(),
    model_config: z.record(z.unknown()).nullable().optional(),
    knowledge_base_ids: z.array(z.string()).nullable().optional(),
    default_dynamic_variables: z.record(z.string()).nullable().optional(),
    mcps: z.array(z.unknown()).nullable().optional(),
    start_speaker: z.enum(['user', 'agent']).optional(),
    begin_after_user_silence_ms: z.number().nullable().optional(),
    allow_begin_message_interruption: z.boolean().nullable().optional(),
    starting_state: z.string().nullable().optional(),
    is_transfer_llm: z.boolean().nullable().optional(),
  })
  .passthrough()

/**
 * GET /api/settings/retell/llms
 * List Retell LLM response engines for the practice.
 * Query: practiceId (Vantage Admin), limit, paginationKey, sortOrder
 */
export async function GET(req: NextRequest) {
  try {
    const ctx = await requireRetellClient(req)
    if (!ctx.ok) return ctx.response

    const parsed = listQuerySchema.safeParse({
      limit: req.nextUrl.searchParams.get('limit') ?? undefined,
      paginationKey: req.nextUrl.searchParams.get('paginationKey') ?? undefined,
      sortOrder: req.nextUrl.searchParams.get('sortOrder') ?? undefined,
    })
    if (!parsed.success) {
      return NextResponse.json(
        { error: `Validation error: ${formatZodError(parsed.error)}` },
        { status: 400 }
      )
    }

    const result = await ctx.client.listRetellLlms({
      limit: parsed.data.limit,
      paginationKey: parsed.data.paginationKey,
      sortOrder: parsed.data.sortOrder,
    })

    return NextResponse.json({
      llms: result.llms,
      hasMore: result.hasMore,
      paginationKey: result.paginationKey,
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to list Retell LLMs' },
      { status: retellHttpStatus(error) }
    )
  }
}

/**
 * POST /api/settings/retell/llms
 * Create a Retell LLM response engine (prompt + tools).
 */
export async function POST(req: NextRequest) {
  try {
    const ctx = await requireRetellClient(req)
    if (!ctx.ok) return ctx.response

    const body = createLlmSchema.parse(await req.json().catch(() => ({})))
    const llm = await ctx.client.createRetellLlm(body)
    return NextResponse.json({ llm }, { status: 201 })
  } catch (error) {
    const zodMessage = formatZodError(error)
    if (zodMessage) {
      return NextResponse.json({ error: `Validation error: ${zodMessage}` }, { status: 400 })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create Retell LLM' },
      { status: retellHttpStatus(error) }
    )
  }
}
