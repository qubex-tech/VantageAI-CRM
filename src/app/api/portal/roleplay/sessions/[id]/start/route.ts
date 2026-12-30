import { NextRequest, NextResponse } from 'next/server'
import { getImmClientSession } from '@/lib/immigration/client-session'
import { startRoleplaySession } from '@/lib/roleplay/session'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  const auth = await getImmClientSession()
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const body = await req.json().catch(() => ({}))
  const started = await startRoleplaySession({
    sessionId: id,
    practiceId: auth.practiceId,
    learner: { learnerType: 'imm_party', learnerId: auth.partyId, identity: `learner-${auth.partyId}` },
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
