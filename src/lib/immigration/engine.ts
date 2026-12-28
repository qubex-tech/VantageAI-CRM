import {
  attorneyPauseScript,
  buildProcessCoaching,
  detectClientGuardrailHit,
} from './guardrails'
import { getPlaybook } from './playbooks'
import { isThinAnswer, scoreSession } from './scoring'
import type {
  ImmFactSheetData,
  ImmOfficerStyle,
  ImmPlaybookId,
  ImmSessionMode,
  SessionEngineState,
  TranscriptTurn,
} from './types'

export type EngineInput = {
  playbookId: ImmPlaybookId
  mode: ImmSessionMode
  officerStyle: ImmOfficerStyle
  factSheet: ImmFactSheetData
  state: SessionEngineState
  turns: TranscriptTurn[]
  clientUtterance: string
  nowMs?: number
}

export type EngineOutput = {
  state: SessionEngineState
  turns: TranscriptTurn[]
  officerReply: string | null
  coachReply: string | null
  done: boolean
  pausedForAttorney: boolean
  flag?: {
    type: 'adverse_fact' | 'legal_advice_request' | 'guardrail'
    severity: 'high' | 'medium'
    message: string
  } | null
  scores?: ReturnType<typeof scoreSession> | null
}

function pushTurn(
  turns: TranscriptTurn[],
  speaker: TranscriptTurn['speaker'],
  text: string,
  atMs: number,
  meta?: Record<string, unknown>
): TranscriptTurn[] {
  return [...turns, { speaker, text, atMs, meta }]
}

export function createInitialEngineState(): SessionEngineState {
  return {
    questionIndex: 0,
    completedQuestionIds: [],
    followUpPending: null,
    pausedForAttorney: false,
    pauseReason: null,
  }
}

export function startSessionOpening(opts: {
  playbookId: ImmPlaybookId
  mode: ImmSessionMode
  nowMs?: number
}): { turns: TranscriptTurn[]; officerReply: string; state: SessionEngineState } {
  const playbook = getPlaybook(opts.playbookId)
  const atMs = opts.nowMs ?? 0
  const state = createInitialEngineState()
  const first = playbook.questions[0]
  const opening = `${playbook.opening}${
    opts.mode === 'practice'
      ? ' In practice mode I may pause briefly to coach process—not your case.'
      : ' In exam mode I will stay in character until the end.'
  }`

  let turns: TranscriptTurn[] = [{ speaker: 'officer', text: opening, atMs, meta: { kind: 'opening' } }]
  let officerReply = opening

  if (first) {
    turns = pushTurn(turns, 'officer', first.prompt, atMs + 1, {
      questionId: first.id,
      topic: first.topic,
    })
    officerReply = `${opening}\n\n${first.prompt}`
  }

  return { turns, officerReply, state }
}

export function processClientTurn(input: EngineInput): EngineOutput {
  const playbook = getPlaybook(input.playbookId)
  const atMs = input.nowMs ?? Date.now()
  let state = { ...input.state }
  let turns = [...input.turns]
  const utterance = input.clientUtterance.trim()

  if (!utterance) {
    return {
      state,
      turns,
      officerReply: 'Please answer out loud, or say “I don’t remember” if you are unsure.',
      coachReply: null,
      done: false,
      pausedForAttorney: false,
      flag: null,
    }
  }

  if (state.pausedForAttorney) {
    return {
      state,
      turns,
      officerReply: attorneyPauseScript(
        (state.pauseReason as 'legal_advice_request' | 'adverse_fact' | 'approval_prediction_request') ||
          'legal_advice_request'
      ),
      coachReply: null,
      done: true,
      pausedForAttorney: true,
      flag: null,
    }
  }

  const currentQuestion = playbook.questions[state.questionIndex]
  turns = pushTurn(turns, 'client', utterance, atMs, {
    questionId: currentQuestion?.id,
  })

  const hit = detectClientGuardrailHit(utterance)
  if (hit) {
    const pauseText = attorneyPauseScript(hit.kind)
    state = {
      ...state,
      pausedForAttorney: true,
      pauseReason: hit.kind,
    }
    turns = pushTurn(turns, 'system', pauseText, atMs + 1, { kind: 'attorney_pause' })
    return {
      state,
      turns,
      officerReply: pauseText,
      coachReply: null,
      done: true,
      pausedForAttorney: true,
      flag: {
        type: hit.kind === 'adverse_fact' ? 'adverse_fact' : 'legal_advice_request',
        severity: 'high',
        message: hit.message,
      },
    }
  }

  let coachReply: string | null = null
  const thin = isThinAnswer(utterance)

  if (input.mode === 'practice') {
    coachReply = buildProcessCoaching({ answer: utterance, mode: 'practice', thinAnswer: thin })
    if (coachReply) {
      turns = pushTurn(turns, 'coach', coachReply, atMs + 1, { kind: 'process_coach' })
    }
  }

  // Follow-up when probing / thin answer
  const shouldFollowUp =
    currentQuestion &&
    !state.followUpPending &&
    (input.officerStyle === 'probing' || thin) &&
    !/don'?t remember|do not remember|i'?m not sure|i am not sure/i.test(utterance)

  if (shouldFollowUp && currentQuestion) {
    const followUp = `Can you add one more concrete detail about that?`
    state = {
      ...state,
      followUpPending: { questionId: currentQuestion.id, reason: thin ? 'thin' : 'probing' },
    }
    turns = pushTurn(turns, 'officer', followUp, atMs + 2, {
      questionId: currentQuestion.id,
      kind: 'follow_up',
    })
    return {
      state,
      turns,
      officerReply: followUp,
      coachReply,
      done: false,
      pausedForAttorney: false,
      flag: null,
    }
  }

  // Complete current question
  if (currentQuestion) {
    state = {
      ...state,
      completedQuestionIds: [...state.completedQuestionIds, currentQuestion.id],
      followUpPending: null,
      questionIndex: state.questionIndex + 1,
    }
  } else {
    state = { ...state, followUpPending: null }
  }

  const next = playbook.questions[state.questionIndex]
  if (!next) {
    const closing = playbook.closing
    turns = pushTurn(turns, 'officer', closing, atMs + 3, { kind: 'closing' })
    const unanswered = playbook.questions
      .filter((q) => q.required && !state.completedQuestionIds.includes(q.id))
      .map((q) => q.id)

    const scores = scoreSession({
      playbookId: input.playbookId,
      factSheet: input.factSheet,
      turns,
      unansweredQuestionIds: unanswered,
      adverseFlags: [],
      legalAdviceFlags: [],
    })

    return {
      state,
      turns,
      officerReply: closing,
      coachReply,
      done: true,
      pausedForAttorney: false,
      flag: null,
      scores,
    }
  }

  turns = pushTurn(turns, 'officer', next.prompt, atMs + 3, {
    questionId: next.id,
    topic: next.topic,
  })

  return {
    state,
    turns,
    officerReply: next.prompt,
    coachReply,
    done: false,
    pausedForAttorney: false,
    flag: null,
  }
}
