import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { startRoleplaySession } from '@/lib/roleplay/session'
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
  const started = await startRoleplaySession({
    sessionId: id,
    practiceId: user.practiceId,
    learner: { learnerType: 'user', learnerId: user.id, identity: `staff-${user.id}` },
    consent: body.consent === true,
    language: body.language === 'es' ? 'es' : 'en',
  })
  if ('error' in started) return NextResponse.json({ error: started.error }, { status: started.status })
  return NextResponse.json({
    url: started.url,
    token: started.token,
    roomName: started.roomName,
    character: started.character,
    roundLabel: started.roundLabel,
    endMessage: started.endMessage,
  })
}
