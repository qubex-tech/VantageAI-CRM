import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { finishRoleplaySession } from '@/lib/roleplay/session'
import { staffOwnsTestSession } from '@/lib/roleplay/staff-session'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  const user = await requireAuth(req)
  if (!user.practiceId) return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
  const { id } = await ctx.params
  if (!(await staffOwnsTestSession(id, user.practiceId, user.id))) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }
  const body = await req.json().catch(() => ({}))
  const reason =
    body.reason === 'time_limit' || body.reason === 'silence' || body.reason === 'lost_connection'
      ? body.reason
      : 'lost_connection'
  const finished = await finishRoleplaySession(id, reason)
  if (!finished) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
