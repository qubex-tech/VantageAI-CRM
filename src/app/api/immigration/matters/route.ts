import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireAuth } from '@/lib/middleware'
import { createAuditLog } from '@/lib/audit'
import {
  createMatterSchema,
  defaultSequenceForMarriage,
  immigrationDisabledResponse,
  isImmigrationRehearsalEnabled,
} from '@/lib/immigration'

export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) {
      return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    }
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }

    const status = req.nextUrl.searchParams.get('status')
    const matters = await prisma.immMatter.findMany({
      where: {
        practiceId: user.practiceId,
        ...(status ? { status } : {}),
      },
      include: {
        parties: true,
        factSheet: { select: { id: true, confirmedAt: true } },
        sessions: {
          select: {
            id: true,
            status: true,
            mode: true,
            playbookId: true,
            attemptNumber: true,
            disposition: true,
            endedAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
    })

    return NextResponse.json({ matters })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to list matters' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) {
      return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    }
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }

    const body = createMatterSchema.parse(await req.json())
    const sequence =
      body.assignedSequence && body.assignedSequence.length > 0
        ? body.assignedSequence
        : defaultSequenceForMarriage()

    const matter = await prisma.immMatter.create({
      data: {
        practiceId: user.practiceId,
        title: body.title,
        caseType: body.caseType,
        status: 'active',
        interviewDate: body.interviewDate ? new Date(body.interviewDate) : null,
        interviewOffice: body.interviewOffice || null,
        interviewLanguage: body.interviewLanguage,
        officerStyle: body.officerStyle,
        notes: body.notes || null,
        assignedSequence: sequence,
        createdByUserId: user.id,
        parties: {
          create: body.parties.map((p) => ({
            practiceId: user.practiceId!,
            role: p.role,
            fullName: p.fullName,
            email: p.email || null,
            phone: p.phone || null,
            preferredLanguage: p.preferredLanguage || 'en',
          })),
        },
        factSheet: {
          create: {
            practiceId: user.practiceId,
            data: body.factSheet,
            confirmedAt: body.confirmFactSheet ? new Date() : null,
            confirmedByUserId: body.confirmFactSheet ? user.id : null,
          },
        },
      },
      include: {
        parties: true,
        factSheet: true,
      },
    })

    // Ensure each party has a client account shell for invites
    for (const party of matter.parties) {
      await prisma.immClientAccount.upsert({
        where: { partyId: party.id },
        update: {},
        create: {
          practiceId: user.practiceId,
          partyId: party.id,
        },
      })
    }

    await createAuditLog({
      practiceId: user.practiceId,
      userId: user.id,
      action: 'create',
      resourceType: 'imm_matter',
      resourceId: matter.id,
      changes: { after: { title: matter.title, caseType: matter.caseType } },
    })

    return NextResponse.json({ matter }, { status: 201 })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Validation error', details: error }, { status: 400 })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create matter' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}
