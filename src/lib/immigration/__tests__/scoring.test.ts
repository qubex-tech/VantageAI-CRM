import { describe, expect, it } from 'vitest'
import { answersLikelyConsistent, buildStokesCompare, scoreSession } from '../scoring'
import type { ImmFactSheetData, TranscriptTurn } from '../types'
import { CLIENT_FEEDBACK_DISCLAIMER } from '../types'

const factSheet: ImmFactSheetData = {
  applicantFullName: 'Jordan Lee',
  spouseFullName: 'Alex Rivera',
  weddingDate: '2021-08-20',
  weddingLocation: 'Austin, TX',
  currentAddress: '100 Main St Austin TX',
  priorAddresses: [],
  eligibilityAnswers: {},
}

function turnsFor(pairs: Array<[string, string, string]>): TranscriptTurn[] {
  const out: TranscriptTurn[] = []
  let t = 0
  for (const [questionId, prompt, answer] of pairs) {
    out.push({ speaker: 'officer', text: prompt, atMs: t++, meta: { questionId } })
    out.push({ speaker: 'client', text: answer, atMs: t++ })
  }
  return out
}

describe('immigration scoring', () => {
  it('detects consistent overlapping answers', () => {
    expect(answersLikelyConsistent('100 Main St, Austin, TX', 'We live at 100 Main Street in Austin')).toBe(
      true
    )
  })

  it('scores a session and keeps client feedback process-only', () => {
    const turns = turnsFor([
      ['identity_name', 'Please state your full legal name.', 'Jordan Lee'],
      ['spouse_name', 'What is your spouse’s full legal name?', 'Alex Rivera'],
      [
        'wedding',
        'When and where did you get married?',
        'We got married on August 20 2021 in Austin Texas',
      ],
      [
        'current_address',
        'Where do you currently live together?',
        '100 Main St Austin TX',
      ],
    ])
    const scored = scoreSession({
      playbookId: 'marriage_i485',
      factSheet,
      turns,
      unansweredQuestionIds: [],
      adverseFlags: [],
      legalAdviceFlags: [],
    })
    expect(scored.clientFeedback.disclaimer).toBe(CLIENT_FEEDBACK_DISCLAIMER)
    expect(scored.attorneyReview.factSheetMismatches.length).toBe(0)
    expect(scored.attorneyReview.readinessScore).not.toBeNull()
  })

  it('builds Stokes side-by-side pairs', () => {
    const left = turnsFor([
      ['stokes_door_color', 'What color is the front door of your home?', 'Blue'],
    ])
    const right = turnsFor([
      ['stokes_door_color', 'What color is the front door of your home?', 'Green'],
    ])
    const compare = buildStokesCompare({
      leftPartyId: 'a',
      rightPartyId: 'b',
      leftSessionId: 's1',
      rightSessionId: 's2',
      leftTurns: left,
      rightTurns: right,
      questions: [
        {
          id: 'stokes_door_color',
          topic: 'Home detail',
          prompt: 'What color is the front door of your home?',
          expect: 'open',
        },
      ],
    })
    expect(compare.pairs[0].aligned).toBe(false)
  })
})
