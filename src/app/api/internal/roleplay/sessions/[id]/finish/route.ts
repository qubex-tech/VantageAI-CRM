import { NextRequest, NextResponse } from 'next/server'
import { finishRoleplaySession } from '@/lib/roleplay/session'
import { readSignedWorkerRequest } from '@/lib/roleplay/internal-request'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params
  const signed = await readSignedWorkerRequest(req, `/api/internal/roleplay/sessions/${id}/finish`)
  if ('response' in signed) return signed.response
  const body = JSON.parse(signed.body || '{}') as { endReason?: string }
  const reason =
    body.endReason === 'time_limit' || body.endReason === 'lost_connection' || body.endReason === 'silence'
      ? body.endReason
      : 'last_topic'
  const finished = await finishRoleplaySession(id, reason)
  if (!finished) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
