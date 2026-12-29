import { describe, expect, it } from 'vitest'
import { summarizeReplyTimes, wordErrorRate } from '../trial-metrics'

describe('roleplay trial metrics', () => {
  it('scores an exact transcript as zero error', () => {
    expect(wordErrorRate('I do not remember', 'I do not remember')).toBe(0)
  })

  it('scores a substituted word', () => {
    expect(wordErrorRate('the front door is blue', 'the front door is red')).toBeCloseTo(0.2)
  })

  it('summarizes typical and slow reply times', () => {
    const summary = summarizeReplyTimes([400, 800, 900, 1200, 2000])
    expect(summary.count).toBe(5)
    expect(summary.typicalMs).toBe(900)
    expect(summary.slowestFivePercentMs).toBe(2000)
  })
})
