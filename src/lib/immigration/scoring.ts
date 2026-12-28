import type {
  AttorneyReview,
  ClientFeedback,
  ImmFactSheetData,
  StokesComparePayload,
  TranscriptTurn,
} from './types'
import { sanitizeClientVisibleFeedback } from './guardrails'
import { getPlaybook, type PlaybookQuestion } from './playbooks'
import { CLIENT_FEEDBACK_DISCLAIMER, type ImmPlaybookId } from './types'

export { sanitizeClientVisibleFeedback }

function normalize(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'boolean') return value ? 'yes' : 'no'
  return String(value).trim().toLowerCase().replace(/\s+/g, ' ')
}

function tokens(s: string): Set<string> {
  return new Set(
    normalize(s)
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2)
  )
}

export function answersLikelyConsistent(expected: string, said: string): boolean {
  const e = normalize(expected)
  const a = normalize(said)
  if (!e || !a) return true
  if (a.includes(e) || e.includes(a)) return true
  const et = tokens(e)
  const at = tokens(a)
  if (et.size === 0) return true
  let overlap = 0
  for (const t of et) if (at.has(t)) overlap++
  return overlap / et.size >= 0.4
}

export function isThinAnswer(answer: string): boolean {
  const words = answer.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return true
  if (words.length <= 2 && !/^(yes|no)$/i.test(answer.trim())) return true
  return false
}

export function extractAnswerForQuestion(
  turns: TranscriptTurn[],
  questionPrompt: string
): string | null {
  for (let i = 0; i < turns.length; i++) {
    const turn = turns[i]
    if (turn.speaker === 'officer' && turn.text.includes(questionPrompt.slice(0, 40))) {
      const next = turns[i + 1]
      if (next?.speaker === 'client') return next.text
    }
  }
  // Fallback: match by meta.questionId if present
  for (let i = 0; i < turns.length; i++) {
    const turn = turns[i]
    if (turn.speaker === 'officer' && turn.meta?.questionId) {
      const next = turns[i + 1]
      if (next?.speaker === 'client') {
        // continue scanning; caller usually uses questionId path
      }
    }
  }
  return null
}

export function findClientAnswerByQuestionId(
  turns: TranscriptTurn[],
  questionId: string
): string | null {
  for (let i = 0; i < turns.length; i++) {
    const turn = turns[i]
    if (turn.speaker === 'officer' && turn.meta?.questionId === questionId) {
      for (let j = i + 1; j < turns.length; j++) {
        if (turns[j].speaker === 'client') return turns[j].text
        if (turns[j].speaker === 'officer') break
      }
    }
  }
  return null
}

export function scoreSession(opts: {
  playbookId: ImmPlaybookId
  factSheet: ImmFactSheetData
  turns: TranscriptTurn[]
  unansweredQuestionIds: string[]
  adverseFlags: string[]
  legalAdviceFlags: string[]
}): { clientFeedback: ClientFeedback; attorneyReview: AttorneyReview } {
  const playbook = getPlaybook(opts.playbookId)
  const mismatches: AttorneyReview['factSheetMismatches'] = []
  const clarityNotes: string[] = []
  const pacingNotes: string[] = []
  const fillerWordHints: string[] = []
  const questionsToReview: string[] = []
  const processReminders: string[] = [
    'Answer the question asked, then stop.',
    'If you do not remember, say so honestly.',
  ]

  let answered = 0
  let consistent = 0

  for (const q of playbook.questions) {
    const said = findClientAnswerByQuestionId(opts.turns, q.id)
    if (!said) continue
    answered++

    if (/\bum+\b|\buh+\b/i.test(said)) {
      fillerWordHints.push(`On “${q.topic}”, try pausing instead of filler words.`)
    }
    if (said.split(/\s+/).length > 80) {
      pacingNotes.push(`On “${q.topic}”, shorter answers are easier to follow.`)
    }
    if (isThinAnswer(said) && q.required) {
      clarityNotes.push(`“${q.topic}” sounded incomplete — practice a clear, truthful answer.`)
      questionsToReview.push(q.prompt)
    }

    const expectedBits = (q.factFields || [])
      .map((f) => opts.factSheet[f])
      .filter((v) => v != null && String(v).trim() !== '')
      .map((v) => String(v))

    if (expectedBits.length > 0) {
      const expected = expectedBits.join(' / ')
      if (!answersLikelyConsistent(expected, said)) {
        mismatches.push({
          field: (q.factFields || []).join(','),
          expected,
          said,
          questionId: q.id,
        })
        questionsToReview.push(q.prompt)
      } else {
        consistent++
      }
    } else {
      consistent++
    }
  }

  const unansweredLabels = opts.unansweredQuestionIds
    .map((id) => playbook.questions.find((q) => q.id === id)?.prompt || id)

  const consistencyScore =
    answered === 0 ? null : Math.round((consistent / Math.max(answered, 1)) * 100)
  const coverageScore =
    playbook.questions.length === 0
      ? null
      : Math.round((answered / playbook.questions.length) * 100)

  const readinessScore =
    consistencyScore == null || coverageScore == null
      ? null
      : Math.round(consistencyScore * 0.6 + coverageScore * 0.4) -
        opts.adverseFlags.length * 15 -
        opts.legalAdviceFlags.length * 10

  const clamped =
    readinessScore == null ? null : Math.max(0, Math.min(100, readinessScore))

  const rubric = [
    {
      id: 'fact_consistency',
      label: 'Fact-sheet consistency',
      score: consistencyScore,
      summary:
        mismatches.length === 0
          ? 'Spoken answers largely aligned with the staff-confirmed fact sheet.'
          : `${mismatches.length} possible mismatch(es) vs the fact sheet.`,
      details: mismatches.map((m) => `${m.field}: expected “${m.expected}”, said “${m.said}”`),
    },
    {
      id: 'clarity',
      label: 'Clarity / directness',
      score: clarityNotes.length === 0 ? 80 : Math.max(40, 80 - clarityNotes.length * 10),
      summary:
        clarityNotes.length === 0
          ? 'Answers were generally clear.'
          : 'Some answers were thin or rambling.',
      details: clarityNotes,
    },
    {
      id: 'unanswered',
      label: 'Unanswered questions',
      score: unansweredLabels.length === 0 ? 100 : Math.max(0, 100 - unansweredLabels.length * 15),
      summary:
        unansweredLabels.length === 0
          ? 'No required questions left unanswered.'
          : `${unansweredLabels.length} question(s) unanswered.`,
      details: unansweredLabels,
    },
    {
      id: 'adverse_flags',
      label: 'Adverse-fact / advice flags',
      score: opts.adverseFlags.length + opts.legalAdviceFlags.length === 0 ? 100 : 20,
      summary:
        opts.adverseFlags.length + opts.legalAdviceFlags.length === 0
          ? 'No attorney-review pause flags.'
          : 'Session paused for attorney review.',
      details: [...opts.adverseFlags, ...opts.legalAdviceFlags],
    },
  ]

  const safe = sanitizeClientVisibleFeedback({
    pacingNotes,
    clarityNotes,
    fillerWordHints,
    questionsToReview: [...new Set(questionsToReview)].slice(0, 8),
    processReminders,
  })

  const clientFeedback: ClientFeedback = {
    ...safe,
    disclaimer: CLIENT_FEEDBACK_DISCLAIMER,
  }

  const attorneyReview: AttorneyReview = {
    readinessSummary:
      clamped == null
        ? 'Insufficient answers to score readiness.'
        : clamped >= 75
          ? 'Practice looks solid on consistency and coverage. Attorney should still spot-check mismatches.'
          : clamped >= 50
            ? 'Needs another round on consistency or clarity before live prep.'
            : 'Not ready — review flags and mismatches with the client.',
    readinessScore: clamped,
    rubric,
    factSheetMismatches: mismatches,
    unansweredQuestions: unansweredLabels,
    adverseFactFlags: opts.adverseFlags,
    legalAdviceFlags: opts.legalAdviceFlags,
  }

  return { clientFeedback, attorneyReview }
}

export function buildStokesCompare(opts: {
  leftPartyId: string
  rightPartyId: string
  leftSessionId: string
  rightSessionId: string
  leftTurns: TranscriptTurn[]
  rightTurns: TranscriptTurn[]
  questions: PlaybookQuestion[]
}): StokesComparePayload {
  return {
    leftPartyId: opts.leftPartyId,
    rightPartyId: opts.rightPartyId,
    leftSessionId: opts.leftSessionId,
    rightSessionId: opts.rightSessionId,
    pairs: opts.questions.map((q) => {
      const leftAnswer = findClientAnswerByQuestionId(opts.leftTurns, q.id)
      const rightAnswer = findClientAnswerByQuestionId(opts.rightTurns, q.id)
      let aligned: boolean | null = null
      if (leftAnswer && rightAnswer) {
        aligned = answersLikelyConsistent(leftAnswer, rightAnswer)
      }
      return {
        questionId: q.id,
        prompt: q.prompt,
        leftAnswer,
        rightAnswer,
        aligned,
      }
    }),
  }
}
