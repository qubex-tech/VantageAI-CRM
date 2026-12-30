import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getImmClientSession } from '@/lib/immigration/client-session'
import { finishRoleplaySession } from '@/lib/roleplay/session'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  const auth = await getImmClientSession()
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const session = await prisma.roleplaySession.findFirst({
    where: {
      id,
      practiceId: auth.practiceId,
      assignment: { learnerType: 'imm_party', learnerId: auth.partyId },
    },
    select: { id: true },
  })
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const body = await req.json().catch(() => ({}))
  const reason =
    body.reason === 'time_limit' || body.reason === 'silence' || body.reason === 'lost_connection'
      ? body.reason
      : 'lost_connection'
  const finished = await finishRoleplaySession(id, reason)
  if (!finished) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json({ ok: true })
}
