import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import { requireAuth } from '@/lib/middleware'
import { buildImmInviteUrl, createInviteToken } from '@/lib/immigration/client-session'
import { immigrationDisabledResponse, isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { publishScenario } from '@/lib/roleplay/staff'

const bodySchema = z.object({
  scenarioId: z.string().uuid(),
  assigneeId: z.string().min(1),
  minutes: z.number().int().min(3).max(45),
  language: z.enum(['en', 'es']),
  mode: z.enum(['practice', 'exam']),
  tries: z.number().int().min(1).nullable(),
  dueInDays: z.number().int().min(1).nullable(),
})

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }
    const parties = await prisma.immParty.findMany({
      where: { practiceId: user.practiceId },
      select: { id: true, fullName: true, role: true, matter: { select: { title: true } } },
      orderBy: { fullName: 'asc' },
    })
    return NextResponse.json({
      assignees: parties.map((party) => ({
        id: party.id,
        name: party.fullName,
        detail: `${party.role} · ${party.matter.title}`,
      })),
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to list people'
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }
    const body = bodySchema.parse(await req.json())
    const scenario = await prisma.roleplayScenario.findFirst({
      where: { id: body.scenarioId, practiceId: user.practiceId },
    })
    if (!scenario) return NextResponse.json({ error: 'Not found' }, { status: 404 })
    if (!scenario.testedAt) {
      return NextResponse.json({ error: 'Try the scenario once before assigning it' }, { status: 400 })
    }
    let versionId = scenario.currentVersionId
    if (scenario.status !== 'published' || !versionId) {
      const published = await publishScenario(user.practiceId, scenario.id)
      if ('error' in published) return NextResponse.json({ error: published.error }, { status: published.status })
      versionId = published.versionId
    }
    const party = await prisma.immParty.findFirst({
      where: { id: body.assigneeId, practiceId: user.practiceId },
    })
    if (!party) return NextResponse.json({ error: 'Choose someone in this practice' }, { status: 400 })

    const dueAt = body.dueInDays ? new Date(Date.now() + body.dueInDays * 24 * 60 * 60 * 1000) : null
    const assignment = await prisma.roleplayAssignment.create({
      data: {
        practiceId: user.practiceId,
        scenarioId: scenario.id,
        learnerType: 'imm_party',
        learnerId: party.id,
        contextType: 'imm_matter',
        contextId: party.matterId,
        minutes: body.minutes,
        language: body.language,
        mode: body.mode,
        attemptPolicy: { tries: body.tries },
        dueAt,
      },
    })
    const session = await prisma.roleplaySession.create({
      data: {
        practiceId: user.practiceId,
        assignmentId: assignment.id,
        scenarioVersionId: versionId,
        attempt: 1,
        status: 'assigned',
        language: body.language,
      },
    })

    const token = createInviteToken()
    await prisma.immClientAccount.upsert({
      where: { partyId: party.id },
      update: { inviteToken: token, inviteTokenExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) },
      create: {
        practiceId: user.practiceId,
        partyId: party.id,
        inviteToken: token,
        inviteTokenExpiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    })
    const practice = await prisma.practice.findUnique({ where: { id: user.practiceId }, select: { slug: true } })
    const inviteUrl = buildImmInviteUrl({ token, practice, sessionId: session.id })
    const roleplayInvite = new URL(inviteUrl)
    roleplayInvite.searchParams.set('next', `/portal/roleplay/${session.id}`)

    return NextResponse.json({ assignmentId: assignment.id, sessionId: session.id, inviteUrl: roleplayInvite.toString() }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: 'Validation error' }, { status: 400 })
    const message = error instanceof Error ? error.message : 'Failed to assign scenario'
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 })
  }
}
