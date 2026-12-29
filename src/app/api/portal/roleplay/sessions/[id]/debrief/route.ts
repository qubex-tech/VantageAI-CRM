import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getImmClientSession } from '@/lib/immigration/client-session'
import { learnerDebrief } from '@/lib/roleplay/session'
import { MARRIAGE_SCORING_FACTS } from '@/lib/roleplay/examples'
import { learnerPayloadLeaksScoringFacts } from '@/lib/roleplay/learner-view'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await getImmClientSession()
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const session = await prisma.roleplaySession.findFirst({
    where: {
      id,
      practiceId: auth.practiceId,
      assignment: { learnerType: 'imm_party', learnerId: auth.partyId },
    },
    select: { id: true, status: true },
  })
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const debrief = await learnerDebrief(id, auth.practiceId)
  if (!debrief) return NextResponse.json({ error: 'Results are not ready', status: session.status }, { status: 409 })
  if (learnerPayloadLeaksScoringFacts(debrief, MARRIAGE_SCORING_FACTS)) {
    return NextResponse.json({ error: 'Results are not ready' }, { status: 500 })
  }
  return NextResponse.json(debrief)
}
