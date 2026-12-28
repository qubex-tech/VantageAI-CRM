import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireAuth } from '@/lib/middleware'
import { createAuditLog } from '@/lib/audit'
import {
  createSessionsSchema,
  defaultSequenceForMarriage,
  immigrationDisabledResponse,
  isImmigrationRehearsalEnabled,
  resolveVoiceProvider,
  type ImmSequenceStep,
} from '@/lib/immigration'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) {
      return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    }
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }

    const { id } = await ctx.params
    const matter = await prisma.immMatter.findFirst({
      where: { id, practiceId: user.practiceId },
      include: { parties: true, factSheet: true, sessions: true },
    })
    if (!matter) {
      return NextResponse.json({ error: 'Matter not found' }, { status: 404 })
    }
    if (!matter.factSheet?.confirmedAt) {
      return NextResponse.json(
        { error: 'Confirm the staff fact sheet before assigning rehearsals' },
        { status: 400 }
      )
    }

    const body = createSessionsSchema.parse(await req.json().catch(() => ({})))
    const steps: ImmSequenceStep[] =
      body.steps && body.steps.length > 0
        ? body.steps
        : ((matter.assignedSequence as ImmSequenceStep[] | null) ||
            defaultSequenceForMarriage())

    const voiceProvider = await resolveVoiceProvider(user.practiceId, body.voiceProvider)
    const created = []

    for (const step of steps) {
      const party = matter.parties.find((p) => p.role === step.partyRole)
      if (!party) continue

      const priorCount = matter.sessions.filter(
        (s) => s.partyId === party.id && s.playbookId === step.playbookId
      ).length

      const session = await prisma.immRehearsalSession.create({
        data: {
          practiceId: user.practiceId,
          matterId: matter.id,
          partyId: party.id,
          playbookId: step.playbookId,
          mode: step.mode,
          status: 'scheduled',
          attemptNumber: priorCount + 1,
          officerStyle: matter.officerStyle,
          voiceProvider,
        },
        include: { party: true },
      })
      created.push(session)
    }

    await createAuditLog({
      practiceId: user.practiceId,
      userId: user.id,
      action: 'create',
      resourceType: 'imm_rehearsal_session',
      resourceId: matter.id,
      changes: { after: { sessionCount: created.length } },
    })

    return NextResponse.json({ sessions: created, voiceProvider }, { status: 201 })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Validation error', details: error }, { status: 400 })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create sessions' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}
