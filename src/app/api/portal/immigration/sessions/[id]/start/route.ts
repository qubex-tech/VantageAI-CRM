import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import {
  createRetellWebCallSession,
  factSheetSchema,
  getImmClientSession,
  startSessionOpening,
  type ImmFactSheetData,
  type ImmPlaybookId,
  type ImmSessionMode,
  type SessionEngineState,
  type TranscriptTurn,
} from '@/lib/immigration'

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const auth = await getImmClientSession()
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await ctx.params
    const body = await req.json().catch(() => ({}))
    const consent = Boolean(body.consent)

    if (!consent) {
      return NextResponse.json(
        { error: 'Recording consent is required before starting' },
        { status: 400 }
      )
    }

    const session = await prisma.immRehearsalSession.findFirst({
      where: {
        id,
        practiceId: auth.practiceId,
        partyId: auth.partyId,
      },
      include: {
        matter: { include: { factSheet: true } },
      },
    })

    if (!session) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    if (!['scheduled', 'consent_pending', 'in_progress'].includes(session.status)) {
      return NextResponse.json({ error: 'Session cannot be started' }, { status: 400 })
    }

    const factSheet = factSheetSchema.parse(session.matter.factSheet?.data || {})
    const opening = startSessionOpening({
      playbookId: session.playbookId as ImmPlaybookId,
      mode: session.mode as ImmSessionMode,
      nowMs: 0,
    })

    let retell: Awaited<ReturnType<typeof createRetellWebCallSession>> = null
    let voiceProvider = session.voiceProvider
    if (session.voiceProvider === 'retell') {
      retell = await createRetellWebCallSession({
        practiceId: auth.practiceId,
        sessionId: session.id,
      })
      if (!retell) voiceProvider = 'mock'
    }

    const updated = await prisma.immRehearsalSession.update({
      where: { id: session.id },
      data: {
        status: 'in_progress',
        consentAt: new Date(),
        consentIp: req.headers.get('x-forwarded-for') || null,
        startedAt: session.startedAt || new Date(),
        voiceProvider,
        retellCallId: retell?.callId || null,
        transcriptJson: opening.turns as unknown as object,
        engineState: opening.state as unknown as object,
        transcript: opening.turns.map((t) => `${t.speaker}: ${t.text}`).join('\n'),
      },
    })

    return NextResponse.json({
      session: {
        id: updated.id,
        mode: updated.mode,
        playbookId: updated.playbookId,
        officerStyle: updated.officerStyle,
        voiceProvider: updated.voiceProvider,
        status: updated.status,
      },
      turns: opening.turns,
      officerReply: opening.officerReply,
      factSheetSummary: {
        applicantFullName: factSheet.applicantFullName,
        spouseFullName: factSheet.spouseFullName,
      } satisfies Partial<ImmFactSheetData>,
      retell: retell
        ? {
            callId: retell.callId,
            accessToken: retell.accessToken,
            publicKey: retell.publicKey,
            agentId: retell.agentId,
          }
        : null,
      disclosure:
        'This is a practice interview with your law firm’s rehearsal agent. It is not USCIS, not legal advice, and does not predict your case outcome. The session may be recorded for your attorney to review.',
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to start session' },
      { status: 500 }
    )
  }
}
