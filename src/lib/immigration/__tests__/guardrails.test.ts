import { describe, expect, it } from 'vitest'
import {
  detectClientGuardrailHit,
  sanitizeClientVisibleFeedback,
} from '../guardrails'

describe('immigration guardrails', () => {
  it('flags legal advice requests', () => {
    const hit = detectClientGuardrailHit('What should I say about my prior arrest?')
    expect(hit?.kind).toBe('legal_advice_request')
  })

  it('flags adverse facts', () => {
    const hit = detectClientGuardrailHit('I was arrested last year and never told anyone')
    expect(hit?.kind).toBe('adverse_fact')
  })

  it('allows ordinary answers', () => {
    expect(detectClientGuardrailHit('We met at a university event in 2019')).toBeNull()
  })

  it('strips legal-advice language from client-visible feedback', () => {
    const safe = sanitizeClientVisibleFeedback({
      pacingNotes: ['Slow down.'],
      clarityNotes: ['You will get approved if you answer this way'],
      fillerWordHints: [],
      questionsToReview: ['Where do you live?'],
      processReminders: ['Say I do not remember if needed'],
    })
    expect(safe.clarityNotes.every((n) => !/approv/i.test(n))).toBe(true)
  })
})
