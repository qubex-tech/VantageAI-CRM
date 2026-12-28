import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getImmClientSession } from '@/lib/immigration'

type Ctx = { params: Promise<{ id: string }> }

/**
 * Client-visible feedback only (process/delivery). Never returns attorney rubric,
 * fact-sheet mismatches, Stokes compare, or approval predictions.
 */
export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    const auth = await getImmClientSession()
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await ctx.params
    const session = await prisma.immRehearsalSession.findFirst({
      where: {
        id,
        practiceId: auth.practiceId,
        partyId: auth.partyId,
      },
      select: {
        id: true,
        status: true,
        mode: true,
        playbookId: true,
        attemptNumber: true,
        clientFeedback: true,
        endedAt: true,
      },
    })

    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    return NextResponse.json({
      session: {
        id: session.id,
        status: session.status,
        mode: session.mode,
        playbookId: session.playbookId,
        attemptNumber: session.attemptNumber,
        endedAt: session.endedAt,
      },
      clientFeedback: session.clientFeedback,
    })
  } catch (error) {
    return NextResponse.json({ error: 'Failed to load feedback' }, { status: 500 })
  }
}
