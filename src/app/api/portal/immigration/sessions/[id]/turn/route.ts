import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { prisma } from '@/lib/db'
import {
  factSheetSchema,
  getImmClientSession,
  processClientTurn,
  scoreSession,
  type ImmFactSheetData,
  type ImmOfficerStyle,
  type ImmPlaybookId,
  type ImmSessionMode,
  type SessionEngineState,
  type TranscriptTurn,
} from '@/lib/immigration'

const schema = z.object({
  utterance: z.string().min(1).max(8000),
  atMs: z.number().int().nonnegative().optional(),
})

type Ctx = { params: Promise<{ id: string }> }

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const auth = await getImmClientSession()
    if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { id } = await ctx.params
    const body = schema.parse(await req.json())

    const session = await prisma.immRehearsalSession.findFirst({
      where: {
        id,
        practiceId: auth.practiceId,
        partyId: auth.partyId,
        status: 'in_progress',
      },
      include: {
        matter: { include: { factSheet: true } },
      },
    })

    if (!session) {
      return NextResponse.json({ error: 'Active session not found' }, { status: 404 })
    }

    const factSheet = factSheetSchema.parse(
      (session.matter.factSheet?.data || {}) as ImmFactSheetData
    )
    const state = (session.engineState as SessionEngineState) || {
      questionIndex: 0,
      completedQuestionIds: [],
    }
    const turns = (session.transcriptJson as TranscriptTurn[]) || []

    const result = processClientTurn({
      playbookId: session.playbookId as ImmPlaybookId,
      mode: session.mode as ImmSessionMode,
      officerStyle: session.officerStyle as ImmOfficerStyle,
      factSheet,
      state,
      turns,
      clientUtterance: body.utterance,
      nowMs: body.atMs ?? Date.now() - (session.startedAt?.getTime() || Date.now()),
    })

    const flagCreates = result.flag
      ? [
          prisma.immSessionFlag.create({
            data: {
              practiceId: auth.practiceId,
              sessionId: session.id,
              type: result.flag.type,
              severity: result.flag.severity,
              message: result.flag.message,
              turnIndex: result.turns.length - 1,
            },
          }),
        ]
      : []

    const adverseFlags = result.flag?.type === 'adverse_fact' ? [result.flag.message] : []
    const legalFlags =
      result.flag?.type === 'legal_advice_request' || result.flag?.type === 'guardrail'
        ? [result.flag.message]
        : []

    let scores = result.scores
    if (result.done) {
      const priorFlags = await prisma.immSessionFlag.findMany({
        where: { sessionId: session.id },
      })
      const allAdverse = [
        ...priorFlags.filter((f) => f.type === 'adverse_fact').map((f) => f.message),
        ...adverseFlags,
      ]
      const allLegal = [
        ...priorFlags
          .filter((f) => f.type === 'legal_advice_request' || f.type === 'guardrail')
          .map((f) => f.message),
        ...legalFlags,
      ]
      const unansweredIds =
        result.scores?.attorneyReview.unansweredQuestions?.length &&
        result.state.completedQuestionIds
          ? [] // engine already labeled unanswered in scores
          : []
      scores =
        result.scores ||
        scoreSession({
          playbookId: session.playbookId as ImmPlaybookId,
          factSheet,
          turns: result.turns,
          unansweredQuestionIds: unansweredIds,
          adverseFlags: allAdverse,
          legalAdviceFlags: allLegal,
        })
      if (result.scores && (allAdverse.length || allLegal.length)) {
        scores = scoreSession({
          playbookId: session.playbookId as ImmPlaybookId,
          factSheet,
          turns: result.turns,
          unansweredQuestionIds: [],
          adverseFlags: allAdverse,
          legalAdviceFlags: allLegal,
        })
        scores.attorneyReview.unansweredQuestions =
          result.scores.attorneyReview.unansweredQuestions
        scores.clientFeedback.questionsToReview =
          result.scores.clientFeedback.questionsToReview
      }
    }

    await prisma.$transaction([
      prisma.immRehearsalSession.update({
        where: { id: session.id },
        data: {
          engineState: result.state as unknown as object,
          transcriptJson: result.turns as unknown as object,
          transcript: result.turns.map((t) => `${t.speaker}: ${t.text}`).join('\n'),
          ...(result.done
            ? {
                status: 'completed',
                endedAt: new Date(),
                clientFeedback: (scores?.clientFeedback || undefined) as
                  | object
                  | undefined,
                attorneyReview: (scores?.attorneyReview || undefined) as
                  | object
                  | undefined,
              }
            : {}),
          ...(result.pausedForAttorney
            ? {
                status: 'completed',
                endedAt: new Date(),
              }
            : {}),
        },
      }),
      ...flagCreates,
    ])

    return NextResponse.json({
      officerReply: result.officerReply,
      coachReply: result.coachReply,
      turns: result.turns,
      done: result.done,
      pausedForAttorney: result.pausedForAttorney,
      // Client may only see process coaching feedback — never attorney rubric
      clientFeedback: result.done ? scores?.clientFeedback || null : null,
      mode: session.mode,
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return NextResponse.json({ error: 'Validation error' }, { status: 400 })
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to process turn' },
      { status: 500 }
    )
  }
}
