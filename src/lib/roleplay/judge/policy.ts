import { sanitizeClientVisibleFeedback } from '@/lib/immigration/guardrails'

const UNSAFE =
  /\b(approv\w*|denial\w*|eligib\w*|inadmiss\w*|should say|legal advice|uscis will|you should have said|the file says)\b/i

export const SAFE_COACHING = {
  en: 'Answer the question that was asked, then stop. A short pause is fine.',
  es: 'Responda la pregunta que le hicieron y luego deténgase. Una pausa breve está bien.',
} as const

export function coachingBreaksPolicy(text: string, scoringFacts: string[]): boolean {
  if (UNSAFE.test(text)) return true
  return scoringFacts.some((fact) => fact.length > 8 && text.toLowerCase().includes(fact.toLowerCase()))
}

export function policyCheckedCoaching(input: {
  language: 'en' | 'es'
  strength: string
  practise: string
  scoringFacts: string[]
}): { strength: string; practise: string } {
  const sanitized = sanitizeClientVisibleFeedback({
    clarityNotes: [input.strength],
    processReminders: [input.practise],
  })
  const strength = sanitized.clarityNotes[0] || SAFE_COACHING[input.language]
  const practise = sanitized.processReminders[0] || SAFE_COACHING[input.language]
  return {
    strength: coachingBreaksPolicy(strength, input.scoringFacts) ? SAFE_COACHING[input.language] : strength,
    practise: coachingBreaksPolicy(practise, input.scoringFacts) ? SAFE_COACHING[input.language] : practise,
  }
}
