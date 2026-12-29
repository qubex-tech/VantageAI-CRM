import { describe, expect, it } from 'vitest'
import { buildCharacterBrief, characterInstructions } from '../character-brief'
import { TRIAL_JUDGE_FACT_STRINGS, TRIAL_JUDGE_FACTS } from '../judge-facts'

describe('roleplay character brief', () => {
  it('never includes judge-only facts', () => {
    for (const language of ['en', 'es'] as const) {
      const brief = buildCharacterBrief({ language, mode: 'practice' })
      const serialized = JSON.stringify(brief)
      const instructions = characterInstructions(brief)
      for (const fact of TRIAL_JUDGE_FACT_STRINGS) {
        expect(serialized).not.toContain(fact)
        expect(instructions).not.toContain(fact)
      }
      expect(serialized).not.toContain(TRIAL_JUDGE_FACTS.applicantFullName)
      expect(serialized).not.toContain(TRIAL_JUDGE_FACTS.spouseFullName)
      expect(brief).not.toHaveProperty('facts')
      expect(brief).not.toHaveProperty('judgeKnows')
    }
  })

  it('asks the wedding question without stating the file date', () => {
    const brief = buildCharacterBrief({ language: 'en', mode: 'exam' })
    const wedding = brief.topics.find((topic) => topic.id === 'wedding')
    expect(wedding?.prompt).toMatch(/when and where/i)
    expect(wedding?.prompt).not.toMatch(/july/i)
  })

  it('builds a full Spanish brief', () => {
    const brief = buildCharacterBrief({ language: 'es', mode: 'practice' })
    expect(brief.openingLine).toMatch(/práctica/)
    expect(brief.topics.some((topic) => topic.prompt.includes('cónyuge'))).toBe(true)
    expect(brief.rules.some((rule) => rule.includes('español'))).toBe(true)
  })
})
