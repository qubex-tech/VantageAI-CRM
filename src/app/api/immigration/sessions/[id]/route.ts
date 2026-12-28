import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireAuth } from '@/lib/middleware'
import {
  immigrationDisabledResponse,
  isImmigrationRehearsalEnabled,
  reviewDispositionSchema,
  buildMatterStokesCompare,
} from '@/lib/immigration'
import { createAuditLog } from '@/lib/audit'
import type { AttorneyReview } from '@/lib/immigration'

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
    const session = await prisma.immRehearsalSession.findFirst({
      where: { id, practiceId: user.practiceId },
      include: {
        party: true,
        matter: { include: { factSheet: true, parties: true } },
        flags: true,
      },
    })
    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    const stokesCompare =
      session.playbookId === 'stokes_solo'
        ? await buildMatterStokesCompare(user.practiceId, session.matterId)
        : null

    return NextResponse.json({
      session,
      stokesCompare,
      // Attorney sees full review; client feedback is also included for reference
      attorneyView: {
        transcript: session.transcript,
        transcriptJson: session.transcriptJson,
        attorneyReview: session.attorneyReview,
        clientFeedback: session.clientFeedback,
        flags: session.flags,
        recordingUrl: session.recordingUrl,
      },
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error && error.message === 'Unauthorized' ? error.message : 'Failed to load session' },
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
    const session = await prisma.immRehearsalSession.findFirst({
      where: { id, practiceId: user.practiceId },
    })
    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    const body = reviewDispositionSchema.parse(await req.json())
    const existingReview = (session.attorneyReview as AttorneyReview | null) || null
    const attorneyReview: AttorneyReview | null = existingReview
      ? { ...existingReview, attorneyNotes: body.attorneyNotes || existingReview.attorneyNotes }
      : null

    const updated = await prisma.immRehearsalSession.update({
      where: { id },
      data: {
        disposition: body.disposition,
        reviewedAt: new Date(),
        reviewedByUserId: user.id,
        attorneyReview: (attorneyReview || undefined) as object | undefined,
      },
      include: { party: true, flags: true },
    })

    if (body.disposition === 'mark_ready') {
      await prisma.immMatter.update({
        where: { id: session.matterId },
        data: { status: 'ready' },
      })
    }

    await createAuditLog({
      practiceId: user.practiceId,
      userId: user.id,
      action: 'update',
      resourceType: 'imm_rehearsal_session',
      resourceId: id,
      changes: { after: { disposition: body.disposition } },
    })

    return NextResponse.json({ session: updated })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Validation error', details: error }, { status: 400 })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to update session' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}
