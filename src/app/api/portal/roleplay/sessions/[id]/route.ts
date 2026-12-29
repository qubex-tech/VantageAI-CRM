import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getImmClientSession } from '@/lib/immigration/client-session'
import { learnerSettleView } from '@/lib/roleplay/session'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(_req: Request, ctx: Ctx) {
  const auth = await getImmClientSession()
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const party = await prisma.immParty.findFirst({
    where: { id: auth.partyId, practiceId: auth.practiceId },
    select: { fullName: true },
  })
  const session = await prisma.roleplaySession.findFirst({
    where: {
      id,
      practiceId: auth.practiceId,
      assignment: { learnerType: 'imm_party', learnerId: auth.partyId },
    },
    select: { id: true },
  })
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const view = await learnerSettleView(id, auth.practiceId, party?.fullName || 'there')
  if (!view) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(view)
}
