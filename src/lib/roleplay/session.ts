import { prisma } from '@/lib/db'
import { inngest } from '@/inngest/client'
import { buildCharacterBrief, buildJudgeBrief } from './brief'
import { parseScenario, type RoleplayLanguage, type RoleplayMode } from './scenario'
import { judgeTurns, type LearnerCoaching } from './judge/score'
import type { JudgeTurn } from './judge/evidence'
import {
  closeRoleplayRoom,
  createLearnerToken,
  createRoleplayRoom,
  dispatchRoleplayAgent,
  livekitConfigured,
  startRoleplayRecording,
  stopRoleplayRecording,
} from './livekit'
import { learnerDebriefView, learnerSessionView } from './learner-view'

const RECONNECT_MS = 2 * 60 * 1000

export async function loadSessionForPractice(sessionId: string, practiceId: string) {
  return prisma.roleplaySession.findFirst({
    where: { id: sessionId, practiceId },
    include: {
      assignment: true,
      scenarioVersion: true,
    },
  })
}

export function sessionOwnedByLearner(
  session: { assignment: { learnerType: string; learnerId: string } },
  learner: { learnerType: string; learnerId: string }
) {
  return (
    session.assignment.learnerType === learner.learnerType &&
    session.assignment.learnerId === learner.learnerId
  )
}

export async function learnerSettleView(sessionId: string, practiceId: string, greetingName: string) {
  const session = await loadSessionForPractice(sessionId, practiceId)
  if (!session) return null
  const scenario = parseScenario(session.scenarioVersion.definition)
  return learnerSessionView({
    id: session.id,
    status: session.status,
    language: session.language,
    mode: session.assignment.mode,
    minutes: session.assignment.minutes,
    title: scenario.title,
    characterRole: scenario.character.role,
    greetingName,
  })
}

export async function startRoleplaySession(input: {
  sessionId: string
  practiceId: string
  learner: { learnerType: string; learnerId: string; identity: string }
  consent: boolean
  language: RoleplayLanguage
}) {
  const session = await loadSessionForPractice(input.sessionId, input.practiceId)
  if (!session || !sessionOwnedByLearner(session, input.learner)) {
    return { error: 'Not found', status: 404 as const }
  }
  if (!input.consent && !session.consentAt) {
    return { error: 'Recording consent is required before starting', status: 400 as const }
  }
  if (!livekitConfigured()) {
    return { error: 'LiveKit is not configured for this environment', status: 503 as const }
  }
  if (session.status === 'judged' || session.status === 'finished' || session.status === 'judging') {
    return { error: 'This round has already finished', status: 409 as const }
  }

  const roomName = session.roomName || `roleplay-${session.id}`
  const consentAt = session.consentAt ?? new Date()
  if (!session.consentAt) {
    await prisma.roleplaySession.updateMany({
      where: { id: session.id, practiceId: input.practiceId },
      data: { consentAt, language: input.language, status: 'ready' },
    })
  }

  await createRoleplayRoom(roomName)
  await dispatchRoleplayAgent(roomName, session.id)
  const recordingKey = `roleplay/${input.practiceId}/${session.id}/${Date.now()}.ogg`
  let egressId: string | null = null
  try {
    egressId = await startRoleplayRecording(roomName, recordingKey)
  } catch {
    egressId = null
  }

  await prisma.roleplaySession.updateMany({
    where: { id: session.id, practiceId: input.practiceId },
    data: {
      status: 'live',
      language: input.language,
      roomName,
      recordingKey: egressId ? recordingKey : session.recordingKey,
      recordingEgressId: egressId,
      startedAt: session.startedAt ?? new Date(),
      disconnectedAt: null,
    },
  })

  const token = await createLearnerToken({
    identity: input.learner.identity,
    roomName,
    sessionId: session.id,
  })
  const scenario = parseScenario(session.scenarioVersion.definition)
  const brief = buildCharacterBrief({
    scenario,
    language: input.language,
    mode: session.assignment.mode as RoleplayMode,
    minutes: session.assignment.minutes,
    focusTopicId: session.focusTopicId,
  })

  return {
    status: 200 as const,
    url: process.env.LIVEKIT_URL,
    token,
    roomName,
    character: brief.characterRole,
    roundLabel: scenario.title,
    endMessage: 'Take a moment. Your results are ready when you are.',
  }
}

export async function characterBriefForWorker(sessionId: string) {
  const found = await prisma.roleplaySession.findFirst({
    where: { id: sessionId },
    select: { practiceId: true },
  })
  if (!found) return null
  const session = await prisma.roleplaySession.findFirst({
    where: { id: sessionId, practiceId: found.practiceId },
    include: { assignment: true, scenarioVersion: true },
  })
  if (!session || !session.consentAt) return null
  const scenario = parseScenario(session.scenarioVersion.definition)
  return buildCharacterBrief({
    scenario,
    language: session.language === 'es' ? 'es' : 'en',
    mode: session.assignment.mode === 'exam' ? 'exam' : 'practice',
    minutes: session.assignment.minutes,
    focusTopicId: session.focusTopicId,
  })
}

export async function saveRoleplayTurn(input: {
  sessionId: string
  index: number
  speaker: string
  text: string
  startMs: number
  endMs: number
  topicId?: string | null
  interrupted?: boolean
}) {
  const session = await prisma.roleplaySession.findFirst({
    where: { id: input.sessionId },
    select: { id: true, practiceId: true, status: true },
  })
  if (!session) return null
  await prisma.roleplayTurn.upsert({
    where: { sessionId_index: { sessionId: session.id, index: input.index } },
    update: {},
    create: {
      practiceId: session.practiceId,
      sessionId: session.id,
      index: input.index,
      speaker: input.speaker,
      text: input.text,
      startMs: input.startMs,
      endMs: input.endMs,
      topicId: input.topicId ?? null,
      interrupted: Boolean(input.interrupted),
    },
  })
  return { ok: true }
}

export async function finishRoleplaySession(sessionId: string, endReason: string) {
  const session = await prisma.roleplaySession.findFirst({
    where: { id: sessionId },
    include: { turns: { select: { topicId: true, speaker: true } } },
  })
  if (!session) return null
  if (session.status === 'judged' || session.status === 'judging' || session.status === 'finished') {
    await closeRoleplayRoom(session.roomName).catch(() => undefined)
    return { ok: true, duplicate: true }
  }

  await stopRoleplayRecording(session.recordingEgressId).catch(() => undefined)
  await closeRoleplayRoom(session.roomName).catch(() => undefined)
  const answered = session.turns.some((turn) => turn.speaker === 'learner' && turn.topicId)
  const interrupted = endReason === 'lost_connection'
  await prisma.roleplaySession.updateMany({
    where: { id: session.id, practiceId: session.practiceId },
    data: {
      status: interrupted && !answered ? 'interrupted' : 'finished',
      endedAt: new Date(),
      endReason,
    },
  })

  if (interrupted && !answered) return { ok: true }

  await prisma.roleplaySession.updateMany({
    where: { id: session.id, practiceId: session.practiceId, status: 'finished' },
    data: { status: 'judging' },
  })

  try {
    await inngest.send({
      name: 'roleplay/session.finished',
      data: { sessionId: session.id, practiceId: session.practiceId },
    })
  } catch {
    await runRoleplayJudge(session.id, session.practiceId)
  }
  return { ok: true }
}

export async function markDisconnected(sessionId: string) {
  const session = await prisma.roleplaySession.findFirst({
    where: { id: sessionId },
    select: { id: true, practiceId: true, status: true, disconnectedAt: true },
  })
  if (!session || session.status !== 'live') return
  const disconnectedAt = session.disconnectedAt ?? new Date()
  if (!session.disconnectedAt) {
    await prisma.roleplaySession.updateMany({
      where: { id: session.id, practiceId: session.practiceId },
      data: { disconnectedAt },
    })
  }
  if (Date.now() - disconnectedAt.getTime() >= RECONNECT_MS) {
    await finishRoleplaySession(session.id, 'lost_connection')
  }
}

export async function runRoleplayJudge(sessionId: string, practiceId: string) {
  const existing = await prisma.roleplayLearnerResult.findFirst({
    where: { sessionId, practiceId },
    select: { id: true },
  })
  if (existing) {
    await prisma.roleplaySession.updateMany({
      where: { id: sessionId, practiceId },
      data: { status: 'judged' },
    })
    return existing
  }

  const session = await prisma.roleplaySession.findFirst({
    where: { id: sessionId, practiceId },
    include: {
      scenarioVersion: true,
      turns: { orderBy: { index: 'asc' } },
    },
  })
  if (!session) return null

  const scenario = parseScenario(session.scenarioVersion.definition)
  const brief = buildJudgeBrief(scenario)
  const turns: JudgeTurn[] = session.turns.map((turn) => ({
    index: turn.index,
    speaker: turn.speaker,
    text: turn.text,
    topicId: turn.topicId,
    startMs: turn.startMs,
    endMs: turn.endMs,
  }))

  try {
    const judged = await judgeTurns(brief, turns, session.language === 'es' ? 'es' : 'en')
    await prisma.roleplayLearnerResult.create({
      data: {
        practiceId,
        sessionId,
        coaching: judged.coaching,
      },
    })
    await prisma.roleplaySession.updateMany({
      where: { id: sessionId, practiceId },
      data: { status: 'judged' },
    })
    return judged.coaching
  } catch {
    await prisma.roleplaySession.updateMany({
      where: { id: sessionId, practiceId },
      data: { status: 'judge_failed' },
    })
    throw new Error('Judge failed')
  }
}

export async function learnerDebrief(sessionId: string, practiceId: string) {
  const result = await prisma.roleplayLearnerResult.findFirst({
    where: { sessionId, practiceId },
    select: { coaching: true },
  })
  if (!result) return null
  return learnerDebriefView(result.coaching as LearnerCoaching)
}

export async function pauseRoleplayRecording(sessionId: string, practiceId: string, paused: boolean) {
  const session = await prisma.roleplaySession.findFirst({
    where: { id: sessionId, practiceId },
  })
  if (!session?.consentAt) return { error: 'Consent required', status: 400 as const }
  if (paused) {
    await stopRoleplayRecording(session.recordingEgressId).catch(() => undefined)
    await prisma.roleplaySession.updateMany({
      where: { id: session.id, practiceId },
      data: { recordingEgressId: null },
    })
    return { ok: true, recording: false }
  }
  if (!session.roomName) return { error: 'Room is not open', status: 409 as const }
  const recordingKey = `roleplay/${practiceId}/${session.id}/${Date.now()}.ogg`
  const egressId = await startRoleplayRecording(session.roomName, recordingKey).catch(() => null)
  await prisma.roleplaySession.updateMany({
    where: { id: session.id, practiceId },
    data: { recordingEgressId: egressId, recordingKey: egressId ? recordingKey : session.recordingKey },
  })
  return { ok: true, recording: Boolean(egressId) }
}
