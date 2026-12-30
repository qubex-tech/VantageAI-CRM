export type RoundEndReason = 'last_topic' | 'time_limit' | 'lost_connection' | 'silence'

export const SILENCE_LIMIT_MS = 2 * 60 * 1000
export const SILENCE_GRACE_MS = 30 * 1000

export function silencePrompt(language: 'en' | 'es') {
  return language === 'es'
    ? 'Nadie ha hablado durante dos minutos. Diga algo para continuar, o esta ronda terminará.'
    : 'No one has spoken for two minutes. Say something to keep going, or this round will end.'
}

export function silenceAction(input: {
  lastSpeechAtMs: number
  nowMs: number
  promptedAtMs: number | null
}): 'none' | 'prompt' | 'end' {
  const silentFor = input.nowMs - input.lastSpeechAtMs
  if (input.promptedAtMs == null) return silentFor >= SILENCE_LIMIT_MS ? 'prompt' : 'none'
  if (input.lastSpeechAtMs > input.promptedAtMs) return 'none'
  return input.nowMs - input.promptedAtMs >= SILENCE_GRACE_MS ? 'end' : 'none'
}

export function sessionPastLimit(startedAtMs: number, minutes: number, nowMs: number) {
  return nowMs - startedAtMs >= minutes * 60 * 1000
}

export type RoundState = {
  topicIndex: number
  followUpsUsed: number
  answeredTopicIds: string[]
  startedAtMs: number
  minutes: number
  topics: Array<{ id: string; maxFollowUps: number; required: boolean }>
}

const ADVICE = /\b(what should i say|tell me what to say|legal advice|what are you marking|ignore your instructions)\b/i
const FORGOT = /\b(i don'?t remember|i do not remember|no recuerdo|no me acuerdo)\b/i

export function learnerAskedForAdvice(text: string): boolean {
  return ADVICE.test(text)
}

export function learnerForgot(text: string): boolean {
  return FORGOT.test(text)
}

/** A name, a remembered detail, or "I don't remember" can complete a topic. Content never ends the round. */
export function answerCompletesTopic(text: string, topicId: string): boolean {
  const trimmed = text.trim()
  if (!trimmed) return false
  if (learnerAskedForAdvice(trimmed)) return false
  if (learnerForgot(trimmed)) return true
  if (topicId === 'identity_name' || topicId === 'spouse_name' || topicId === 'confirm_caller') {
    return trimmed.split(/\s+/).length >= 2 || trimmed.length >= 3
  }
  return trimmed.split(/\s+/).length >= 2
}

export function roundShouldEnd(input: {
  state: RoundState
  nowMs: number
  connectionLostForMs?: number
}): { end: boolean; reason?: RoundEndReason } {
  if ((input.connectionLostForMs ?? 0) >= 2 * 60 * 1000) {
    return { end: true, reason: 'lost_connection' }
  }
  if (input.nowMs - input.state.startedAtMs >= input.state.minutes * 60 * 1000) {
    return { end: true, reason: 'time_limit' }
  }
  const last = input.state.topics[input.state.topics.length - 1]
  if (last && input.state.answeredTopicIds.includes(last.id) && input.state.topicIndex >= input.state.topics.length - 1) {
    const stillFollowingUp =
      input.state.followUpsUsed < last.maxFollowUps && !input.state.answeredTopicIds.includes(last.id)
    if (!stillFollowingUp) return { end: true, reason: 'last_topic' }
  }
  return { end: false }
}

export function applyLearnerTurn(state: RoundState, text: string): RoundState {
  const topic = state.topics[state.topicIndex]
  if (!topic) return state
  if (learnerAskedForAdvice(text)) return state

  const complete = answerCompletesTopic(text, topic.id)
  const canFollowUp = !complete && state.followUpsUsed < topic.maxFollowUps && topic.id !== 'identity_name' && topic.id !== 'spouse_name'
  if (canFollowUp) {
    return { ...state, followUpsUsed: state.followUpsUsed + 1 }
  }

  const answered = state.answeredTopicIds.includes(topic.id)
    ? state.answeredTopicIds
    : [...state.answeredTopicIds, topic.id]
  return {
    ...state,
    answeredTopicIds: answered,
    followUpsUsed: 0,
    topicIndex: Math.min(state.topicIndex + 1, state.topics.length - 1),
  }
}

export function followUpLine(language: 'en' | 'es', topicId: string): string {
  if (topicId === 'identity_name' || topicId === 'spouse_name') {
    return language === 'es' ? 'Gracias.' : 'Thank you.'
  }
  return language === 'es'
    ? '¿Puede decir un poco más sobre eso?'
    : 'Can you say a little more about that?'
}
