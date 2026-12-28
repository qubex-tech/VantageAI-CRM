import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireAuth } from '@/lib/middleware'
import {
  immigrationDisabledResponse,
  isImmigrationRehearsalEnabled,
  buildMatterStokesCompare,
  updateFactSheetSchema,
} from '@/lib/immigration'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, ctx: Ctx) {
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
      include: {
        parties: { include: { account: true } },
        factSheet: true,
        sessions: {
          include: {
            party: true,
            flags: { where: { resolved: false } },
          },
          orderBy: [{ attemptNumber: 'asc' }, { createdAt: 'asc' }],
        },
      },
    })

    if (!matter) {
      return NextResponse.json({ error: 'Matter not found' }, { status: 404 })
    }

    const stokesCompare = await buildMatterStokesCompare(user.practiceId, matter.id)

    return NextResponse.json({ matter, stokesCompare })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to load matter' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) {
      return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    }
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }

    const { id } = await ctx.params
    const existing = await prisma.immMatter.findFirst({
      where: { id, practiceId: user.practiceId },
    })
    if (!existing) {
      return NextResponse.json({ error: 'Matter not found' }, { status: 404 })
    }

    const body = await req.json()

    if (body.factSheet) {
      const parsed = updateFactSheetSchema.parse({
        data: body.factSheet,
        confirm: body.confirmFactSheet ?? true,
      })
      await prisma.immFactSheet.upsert({
        where: { matterId: id },
        update: {
          data: parsed.data,
          confirmedAt: parsed.confirm ? new Date() : null,
          confirmedByUserId: parsed.confirm ? user.id : null,
        },
        create: {
          practiceId: user.practiceId,
          matterId: id,
          data: parsed.data,
          confirmedAt: parsed.confirm ? new Date() : null,
          confirmedByUserId: parsed.confirm ? user.id : null,
        },
      })
    }

    const matter = await prisma.immMatter.update({
      where: { id },
      data: {
        ...(body.title != null ? { title: body.title } : {}),
        ...(body.status != null ? { status: body.status } : {}),
        ...(body.officerStyle != null ? { officerStyle: body.officerStyle } : {}),
        ...(body.interviewOffice !== undefined ? { interviewOffice: body.interviewOffice } : {}),
        ...(body.notes !== undefined ? { notes: body.notes } : {}),
        ...(body.assignedSequence != null ? { assignedSequence: body.assignedSequence } : {}),
        ...(body.interviewDate !== undefined
          ? { interviewDate: body.interviewDate ? new Date(body.interviewDate) : null }
          : {}),
      },
      include: {
        parties: true,
        factSheet: true,
        sessions: { orderBy: { createdAt: 'desc' } },
      },
    })

    return NextResponse.json({ matter })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Validation error', details: error }, { status: 400 })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update matter' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}
