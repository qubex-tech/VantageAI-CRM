import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { saveRoleplayTurn } from '@/lib/roleplay/session'
import { readSignedWorkerRequest } from '@/lib/roleplay/internal-request'

const schema = z.object({
  index: z.number().int().min(0),
  speaker: z.enum(['learner', 'character']),
  text: z.string().min(1).max(4000),
  startMs: z.number().int().min(0),
  endMs: z.number().int().min(0),
  topicId: z.string().nullable().optional(),
  interrupted: z.boolean().optional(),
})

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params
  const signed = await readSignedWorkerRequest(req, `/api/internal/roleplay/sessions/${id}/turns`)
  if ('response' in signed) return signed.response
  const parsed = schema.safeParse(JSON.parse(signed.body || '{}'))
  if (!parsed.success) return NextResponse.json({ error: 'Validation error' }, { status: 400 })
  const saved = await saveRoleplayTurn({ sessionId: id, ...parsed.data })
  if (!saved) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
