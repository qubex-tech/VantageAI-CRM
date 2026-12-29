import type { LearnerCoaching } from './judge/score'

/** Learner responses name every field. They never spread a session or result row. */
export function learnerSessionView(session: {
  id: string
  status: string
  language: string
  mode: string
  minutes: number
  title: string
  characterRole: string
  greetingName: string
}) {
  return {
    id: session.id,
    status: session.status,
    language: session.language,
    mode: session.mode,
    minutes: session.minutes,
    title: session.title,
    characterRole: session.characterRole,
    greetingName: session.greetingName,
  }
}

export function learnerDebriefView(coaching: LearnerCoaching) {
  return {
    headline: coaching.headline,
    summary: coaching.summary,
    focusTopicId: coaching.focusTopicId,
    answers: coaching.answers.map((answer) => ({
      id: answer.id,
      question: answer.question,
      seconds: answer.seconds,
      coaching: answer.coaching,
    })),
    nextSteps: coaching.nextSteps,
  }
}

export function learnerPayloadLeaksScoringFacts(payload: unknown, scoringFacts: string[]): boolean {
  const serialized = JSON.stringify(payload)
  return scoringFacts.some((fact) => fact.length > 0 && serialized.includes(fact))
}
