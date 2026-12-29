import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireAuth } from '@/lib/middleware'
import { immigrationDisabledResponse, isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { CHARACTER_OPTIONS, draftFromScenario, parseScenario, scenarioDraftSchema } from '@/lib/roleplay/scenario'
import { saveScenarioDraft } from '@/lib/roleplay/staff'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }
    const { id } = await ctx.params
    const scenario = await prisma.roleplayScenario.findFirst({
      where: { id, practiceId: user.practiceId },
      include: { versions: { orderBy: { version: 'desc' }, take: 1 } },
    })
    if (!scenario) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    const draft = scenario.draft
      ? scenarioDraftSchema.parse(scenario.draft)
      : scenario.currentVersionId
        ? draftFromScenario(parseScenario(scenario.versions[0]?.definition), scenario.sourcePrompt).draft
        : null
    return NextResponse.json({
      id: scenario.id,
      prompt: scenario.sourcePrompt,
      status: scenario.status,
      testedAt: scenario.testedAt,
      draft,
      options: CHARACTER_OPTIONS,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load scenario'
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 })
  }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }
    const { id } = await ctx.params
    const body = await req.json()
    const draft = scenarioDraftSchema.parse(body.draft)
    const saved = await saveScenarioDraft(user.practiceId, id, draft, typeof body.prompt === 'string' ? body.prompt : '')
    if (!saved) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    return NextResponse.json({ id: saved.id, status: saved.status })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save scenario'
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 })
  }
}
