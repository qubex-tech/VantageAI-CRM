import { describe, expect, it } from 'vitest'
import { defaultSequenceForMarriage, getPlaybook, listActivePlaybooks } from '../playbooks'

describe('immigration playbooks', () => {
  it('exposes marriage and Stokes as active v1 playbooks', () => {
    const active = listActivePlaybooks().map((p) => p.id)
    expect(active).toEqual(['marriage_i485', 'stokes_solo'])
  })

  it('keeps N-400 and I-751 placeholders for drop-in', () => {
    expect(getPlaybook('naturalization_n400').questions).toEqual([])
    expect(getPlaybook('i751').questions).toEqual([])
  })

  it('defaults to practice → exam → Stokes solos', () => {
    const seq = defaultSequenceForMarriage()
    expect(seq.map((s) => `${s.playbookId}:${s.mode}:${s.partyRole}`)).toEqual([
      'marriage_i485:practice:applicant',
      'marriage_i485:exam:applicant',
      'stokes_solo:exam:applicant',
      'stokes_solo:exam:spouse',
    ])
  })
})
