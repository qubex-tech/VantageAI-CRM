import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import {
  formatZodError,
  parseOptionalInt,
  requireRetellClient,
  retellHttpStatus,
} from '../../_practice'

const updateLlmSchema = z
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
  })
  .passthrough()

/**
 * GET /api/settings/retell/llms/[llmId]
 * Get a Retell LLM response engine (prompt + tools).
 * Query: practiceId (Vantage Admin), version
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ llmId: string }> }
) {
  try {
    const ctx = await requireRetellClient(req)
    if (!ctx.ok) return ctx.response

    const { llmId } = await params
    if (!llmId) {
      return NextResponse.json({ error: 'llmId is required' }, { status: 400 })
    }

    const version = parseOptionalInt(req.nextUrl.searchParams.get('version'))
    const llm = await ctx.client.getRetellLlm(llmId, version)
    return NextResponse.json({ llm })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to get Retell LLM' },
      { status: retellHttpStatus(error) }
    )
  }
}

/**
 * PATCH /api/settings/retell/llms/[llmId]
 * Update a Retell LLM (general_prompt, begin_message, general_tools, model_config, …).
 * Query: practiceId, version
 */
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ llmId: string }> }
) {
  try {
    const ctx = await requireRetellClient(req)
    if (!ctx.ok) return ctx.response

    const { llmId } = await params
    if (!llmId) {
      return NextResponse.json({ error: 'llmId is required' }, { status: 400 })
    }

    const body = updateLlmSchema.parse(await req.json())
    const version = parseOptionalInt(req.nextUrl.searchParams.get('version'))
    const llm = await ctx.client.updateRetellLlm(llmId, body, version)
    return NextResponse.json({ llm })
  } catch (error) {
    const zodMessage = formatZodError(error)
    if (zodMessage) {
      return NextResponse.json({ error: `Validation error: ${zodMessage}` }, { status: 400 })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update Retell LLM' },
      { status: retellHttpStatus(error) }
    )
  }
}
