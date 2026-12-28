import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getImmClientSession } from '@/lib/immigration'

export async function GET() {
  try {
    const auth = await getImmClientSession()
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const sessions = await prisma.immRehearsalSession.findMany({
      where: {
        practiceId: auth.practiceId,
        partyId: auth.partyId,
        status: { in: ['scheduled', 'consent_pending', 'in_progress', 'completed'] },
      },
      select: {
        id: true,
        mode: true,
        playbookId: true,
        status: true,
        attemptNumber: true,
        startedAt: true,
        endedAt: true,
        matter: { select: { id: true, title: true } },
      },
      orderBy: { createdAt: 'desc' },
    })

    return NextResponse.json({ sessions })
  } catch {
    return NextResponse.json({ error: 'Failed to list sessions' }, { status: 500 })
  }
}
