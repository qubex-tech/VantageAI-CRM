import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireAuth } from '@/lib/middleware'
import {
  buildImmInviteUrl,
  createInviteToken,
  immigrationDisabledResponse,
  isImmigrationRehearsalEnabled,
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
    const session = await prisma.immRehearsalSession.findFirst({
      where: { id, practiceId: user.practiceId },
      include: {
        party: true,
        matter: true,
      },
    })
    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    const practice = await prisma.practice.findUnique({
      where: { id: user.practiceId },
      select: { slug: true },
    })

    const token = createInviteToken()
    const expires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)

    await prisma.immClientAccount.upsert({
      where: { partyId: session.partyId },
      update: {
        inviteToken: token,
        inviteTokenExpiresAt: expires,
      },
      create: {
        practiceId: user.practiceId,
        partyId: session.partyId,
        inviteToken: token,
        inviteTokenExpiresAt: expires,
      },
    })

    await prisma.immRehearsalSession.update({
      where: { id: session.id },
      data: { status: 'consent_pending' },
    })

    const inviteUrl = buildImmInviteUrl({
      token,
      practice,
      sessionId: session.id,
    })

    return NextResponse.json({
      inviteUrl,
      expiresAt: expires.toISOString(),
      partyName: session.party.fullName,
      partyEmail: session.party.email,
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create invite' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}
