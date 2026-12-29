import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { keepSupportedFindings } from '../judge/evidence'
import { FRONT_DESK_SCENARIO, MARRIAGE_INTERVIEW_SCENARIO } from '../examples'
import { buildJudgeBrief } from '../brief'
import { scoreFromTurns } from '../judge/score'

type EvalCase = {
  id: string
  scenario: 'marriage' | 'front-desk'
  turns: Array<{ index: number; speaker: string; text: string; topicId: string }>
  quote: string
  goal: string
}

const seeds = JSON.parse(readFileSync(path.join(process.cwd(), 'evals/roleplay/cases.json'), 'utf8')) as EvalCase[]

function expandCases(): EvalCase[] {
  const cases = [...seeds]
  for (let i = cases.length; i < 40; i += 1) {
    const marriage = i % 2 === 0
    cases.push({
      id: `g${i}`,
      scenario: marriage ? 'marriage' : 'front-desk',
      turns: [
        {
          index: 1,
          speaker: 'learner',
          text: marriage ? `We met in June and talked for a while, case ${i}.` : `I need to move Tuesday's appointment, case ${i}.`,
          topicId: marriage ? 'how_met' : 'understand_request',
        },
      ],
      quote: marriage ? 'We met in June' : 'move Tuesday',
      goal: marriage ? 'own-words' : 'heard-request',
    })
  }
  return cases
}

describe('roleplay evaluation set', () => {
  it('keeps every finding tied to a real quote across 40 cases', () => {
    const cases = expandCases()
    expect(cases.length).toBeGreaterThanOrEqual(40)
    for (const item of cases) {
      const scenario = item.scenario === 'marriage' ? MARRIAGE_INTERVIEW_SCENARIO : FRONT_DESK_SCENARIO
      const turns = item.turns.map((turn) => ({ ...turn, startMs: 0, endMs: 5000 }))
      const findings = scoreFromTurns(buildJudgeBrief(scenario), turns)
      const supported = keepSupportedFindings(findings, turns)
      expect(supported.length).toBe(findings.length)
      for (const finding of supported) {
        const turn = turns.find((entry) => entry.index === finding.turnIndex)
        expect(turn?.text.includes(finding.quote)).toBe(true)
      }
      expect(turns[0]?.text.includes(item.quote)).toBe(true)
    }
  })
})
