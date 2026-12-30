import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireAuth } from '@/lib/middleware'
import { immigrationDisabledResponse, isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { parseScenario, scenarioFromDraft, type ScenarioDraft } from '@/lib/roleplay/scenario'
import { startRoleplaySession } from '@/lib/roleplay/session'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }
    const { id } = await ctx.params
    const scenario = await prisma.roleplayScenario.findFirst({ where: { id, practiceId: user.practiceId } })
    if (!scenario?.draft) return NextResponse.json({ error: 'Save a draft before trying it' }, { status: 400 })
    const definition = scenarioFromDraft(scenario.draft as ScenarioDraft, scenario.sourcePrompt)
    parseScenario(definition)

    const latest = await prisma.roleplayScenarioVersion.findFirst({
      where: { scenarioId: scenario.id, practiceId: user.practiceId },
      orderBy: { version: 'desc' },
      select: { version: true },
    })
    const version = await prisma.roleplayScenarioVersion.create({
      data: {
        practiceId: user.practiceId,
        scenarioId: scenario.id,
        version: (latest?.version ?? 0) + 1,
        definition,
      },
    })
    const assignment = await prisma.roleplayAssignment.create({
      data: {
        practiceId: user.practiceId,
        scenarioId: scenario.id,
        learnerType: 'user',
        learnerId: user.id,
        minutes: definition.defaults.minutes,
        language: definition.defaults.language,
        mode: 'practice',
        attemptPolicy: { tries: null },
      },
    })
    const session = await prisma.roleplaySession.create({
      data: {
        practiceId: user.practiceId,
        assignmentId: assignment.id,
        scenarioVersionId: version.id,
        status: 'assigned',
        language: definition.defaults.language,
        isTest: true,
      },
    })
    await prisma.roleplayScenario.updateMany({
      where: { id: scenario.id, practiceId: user.practiceId },
      data: { testedAt: new Date() },
    })

    const body = await req.json().catch(() => ({}))
    if (body.start === true) {
      const started = await startRoleplaySession({
        sessionId: session.id,
        practiceId: user.practiceId,
        learner: { learnerType: 'user', learnerId: user.id, identity: `staff-${user.id}` },
        consent: body.consent === true,
        language: body.language === 'es' ? 'es' : 'en',
      })
      if ('error' in started) return NextResponse.json({ error: started.error, sessionId: session.id }, { status: started.status })
      return NextResponse.json({ sessionId: session.id, ...started })
    }
    return NextResponse.json({ sessionId: session.id })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to start a test round'
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 })
  }
}
