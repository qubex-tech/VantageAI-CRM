import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getImmClientSession } from '@/lib/immigration/client-session'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Ctx) {
  const auth = await getImmClientSession()
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const body = await req.json().catch(() => ({}))
  const topicId = typeof body.topicId === 'string' ? body.topicId : null
  if (!topicId) return NextResponse.json({ error: 'Choose the answer to try again' }, { status: 400 })

  const session = await prisma.roleplaySession.findFirst({
    where: {
      id,
      practiceId: auth.practiceId,
      assignment: { learnerType: 'imm_party', learnerId: auth.partyId },
    },
    include: { assignment: true },
  })
  if (!session) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const policy = session.assignment.attemptPolicy as { tries?: number | null }
  const used = await prisma.roleplaySession.count({
    where: { practiceId: auth.practiceId, assignmentId: session.assignmentId, isTest: false },
  })
  if (policy.tries != null && used >= policy.tries) {
    return NextResponse.json({ error: 'No tries left on this round' }, { status: 409 })
  }
  const retry = await prisma.roleplaySession.create({
    data: {
      practiceId: auth.practiceId,
      assignmentId: session.assignmentId,
      scenarioVersionId: session.scenarioVersionId,
      attempt: used + 1,
      focusTopicId: topicId,
      status: 'assigned',
      language: session.language,
    },
    select: { id: true },
  })
  return NextResponse.json({ sessionId: retry.id })
}
