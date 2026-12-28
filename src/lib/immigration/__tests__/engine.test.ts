import { describe, expect, it } from 'vitest'
import { processClientTurn, startSessionOpening } from '../engine'
import type { ImmFactSheetData } from '../types'

const factSheet: ImmFactSheetData = {
  applicantFullName: 'Jordan Lee',
  spouseFullName: 'Alex Rivera',
  howMet: 'Met at a coworking space in Austin',
  relationshipStartDate: '2019-03',
  weddingDate: '2021-08-20',
  weddingLocation: 'Austin, TX',
  currentAddress: '100 Main St, Austin, TX',
  priorAddresses: [],
  whoWakesFirst: 'Jordan',
  whoCooks: 'Alex',
  applicantEmployer: 'Acme',
  spouseEmployer: 'Beta Co',
  jointBankAccounts: true,
  fileTaxesJointly: true,
  eligibilityAnswers: {},
}

describe('immigration rehearsal engine', () => {
  it('opens with officer question in practice mode', () => {
    const opening = startSessionOpening({
      playbookId: 'marriage_i485',
      mode: 'practice',
    })
    expect(opening.officerReply).toMatch(/oath|practice/i)
    expect(opening.turns.some((t) => t.speaker === 'officer')).toBe(true)
    expect(opening.state.questionIndex).toBe(0)
  })

  it('pauses for attorney on adverse fact', () => {
    const opening = startSessionOpening({
      playbookId: 'marriage_i485',
      mode: 'practice',
    })
    const result = processClientTurn({
      playbookId: 'marriage_i485',
      mode: 'practice',
      officerStyle: 'standard',
      factSheet,
      state: opening.state,
      turns: opening.turns,
      clientUtterance: 'I was arrested and never disclosed it',
      nowMs: 1000,
    })
    expect(result.pausedForAttorney).toBe(true)
    expect(result.flag?.type).toBe('adverse_fact')
  })

  it('advances after a normal answer', () => {
    const opening = startSessionOpening({
      playbookId: 'marriage_i485',
      mode: 'exam',
    })
    const result = processClientTurn({
      playbookId: 'marriage_i485',
      mode: 'exam',
      officerStyle: 'standard',
      factSheet,
      state: opening.state,
      turns: opening.turns,
      clientUtterance: 'My full legal name is Jordan Lee',
      nowMs: 1000,
    })
    expect(result.pausedForAttorney).toBe(false)
    expect(result.state.completedQuestionIds).toContain('identity_name')
    expect(result.officerReply).toBeTruthy()
  })
})
