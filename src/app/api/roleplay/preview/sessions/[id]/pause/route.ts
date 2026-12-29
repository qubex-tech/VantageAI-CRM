import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { pauseRoleplayRecording } from '@/lib/roleplay/session'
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
  const result = await pauseRoleplayRecording(id, user.practiceId, body.paused === true)
  if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json(result)
}
