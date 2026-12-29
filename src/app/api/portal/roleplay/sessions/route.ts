import { NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { getImmClientSession } from '@/lib/immigration/client-session'
import { isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { parseScenario } from '@/lib/roleplay/scenario'

export async function GET() {
  try {
    const auth = await getImmClientSession()
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!(await isImmigrationRehearsalEnabled(auth.practiceId))) {
      return NextResponse.json({ error: 'Not enabled' }, { status: 403 })
    }
    const sessions = await prisma.roleplaySession.findMany({
      where: {
        practiceId: auth.practiceId,
        isTest: false,
        assignment: { learnerType: 'imm_party', learnerId: auth.partyId },
      },
      select: {
        id: true,
        status: true,
        language: true,
        attempt: true,
        assignment: { select: { mode: true, minutes: true } },
        scenarioVersion: { select: { definition: true } },
      },
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({
      sessions: sessions.map((session) => {
        const scenario = parseScenario(session.scenarioVersion.definition)
        return {
          id: session.id,
          status: session.status,
          language: session.language,
          attempt: session.attempt,
          mode: session.assignment.mode,
          minutes: session.assignment.minutes,
          title: scenario.title,
        }
      }),
    })
  } catch {
    return NextResponse.json({ error: 'Failed to list rounds' }, { status: 500 })
  }
}
