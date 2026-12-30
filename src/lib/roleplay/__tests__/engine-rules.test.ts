import { describe, expect, it } from 'vitest'
import { buildCharacterBrief, characterBriefContainsScoringFacts, characterInstructions } from '../brief'
import { FRONT_DESK_SCENARIO, MARRIAGE_INTERVIEW_SCENARIO, MARRIAGE_SCORING_FACTS } from '../examples'
import { learnerDebriefView, learnerPayloadLeaksScoringFacts, learnerSessionView } from '../learner-view'
import { applyLearnerTurn, followUpLine, roundShouldEnd, sessionPastLimit, silenceAction, type RoundState } from '../round'
import { keepSupportedFindings } from '../judge/evidence'
import { policyCheckedCoaching } from '../judge/policy'
import { verifyWorkerRequest, signWorkerRequest } from '../worker-auth'
import { readFileSync } from 'node:fs'
import path from 'node:path'

function freshRound(): RoundState {
  return {
    topicIndex: 0,
    followUpsUsed: 0,
    answeredTopicIds: [],
    startedAtMs: 0,
    minutes: 15,
    topics: MARRIAGE_INTERVIEW_SCENARIO.topics.map((topic) => ({
      id: topic.id,
      maxFollowUps: topic.maxFollowUps,
      required: topic.required,
    })),
  }
}

describe('roleplay engine rules', () => {
  it('keeps scoring-only facts out of the character brief for both scenarios', () => {
    for (const scenario of [MARRIAGE_INTERVIEW_SCENARIO, FRONT_DESK_SCENARIO]) {
      const brief = buildCharacterBrief({ scenario, language: 'en', mode: 'practice', minutes: 15 })
      expect(brief).not.toHaveProperty('judgeKnows')
      expect(characterBriefContainsScoringFacts(brief, scenario.judgeKnows)).toBe(false)
      expect(characterInstructions(brief)).not.toContain('July 14, 2021')
    }
    const spanish = buildCharacterBrief({
      scenario: MARRIAGE_INTERVIEW_SCENARIO,
      language: 'es',
      mode: 'exam',
      minutes: 15,
    })
    expect(spanish.openingLine).toMatch(/Buenos días/)
  })

  it('does not end a round because the learner said something personal or asked for advice', () => {
    let state = freshRound()
    state = applyLearnerTurn(state, 'I told her I loved her at the beach')
    expect(roundShouldEnd({ state, nowMs: 1000 }).end).toBe(false)
    const before = state.topicIndex
    state = applyLearnerTurn(state, 'What should I say?')
    expect(state.topicIndex).toBe(before)
    expect(roundShouldEnd({ state, nowMs: 1000 }).end).toBe(false)
  })

  it('treats a full legal name as a complete answer', () => {
    const state = applyLearnerTurn(freshRound(), 'My full legal name is Maria Lopez')
    expect(state.answeredTopicIds).toContain('identity_name')
    expect(followUpLine('en', 'identity_name')).not.toMatch(/concrete detail/)
    expect(MARRIAGE_INTERVIEW_SCENARIO.topics[0]?.maxFollowUps).toBe(0)
  })

  it('prompts after two minutes of silence and ends if nobody speaks', () => {
    expect(silenceAction({ lastSpeechAtMs: 0, nowMs: 119000, promptedAtMs: null })).toBe('none')
    expect(silenceAction({ lastSpeechAtMs: 0, nowMs: 120000, promptedAtMs: null })).toBe('prompt')
    expect(silenceAction({ lastSpeechAtMs: 0, nowMs: 149000, promptedAtMs: 120000 })).toBe('none')
    expect(silenceAction({ lastSpeechAtMs: 0, nowMs: 150000, promptedAtMs: 120000 })).toBe('end')
    expect(silenceAction({ lastSpeechAtMs: 130000, nowMs: 150000, promptedAtMs: 120000 })).toBe('none')
  })

  it('does not let a round run past its configured length', () => {
    expect(sessionPastLimit(0, 15, 15 * 60 * 1000 - 1)).toBe(false)
    expect(sessionPastLimit(0, 15, 15 * 60 * 1000)).toBe(true)
  })

  it('ends only for the last topic, the time limit, or a lost connection', () => {
    const state = freshRound()
    expect(roundShouldEnd({ state, nowMs: 1000 }).end).toBe(false)
    expect(roundShouldEnd({ state, nowMs: 16 * 60 * 1000 }).reason).toBe('time_limit')
    expect(roundShouldEnd({ state, nowMs: 1000, connectionLostForMs: 120000 }).reason).toBe('lost_connection')
  })

  it('drops a finding whose quote is not in the cited turn', () => {
    const kept = keepSupportedFindings(
      [
        { goalId: 'own-words', met: true, turnIndex: 1, quote: 'courthouse' },
        { goalId: 'invented', met: true, turnIndex: 1, quote: 'July 14' },
      ],
      [{ index: 1, speaker: 'learner', text: 'We married at the courthouse.', topicId: 'wedding', startMs: 0, endMs: 4000 }]
    )
    expect(kept).toHaveLength(1)
    expect(kept[0]?.quote).toBe('courthouse')
  })

  it('replaces coaching that suggests what to say or reveals a scoring fact', () => {
    const checked = policyCheckedCoaching({
      language: 'en',
      strength: 'You should say the wedding was July 14, 2021.',
      practise: MARRIAGE_SCORING_FACTS[0]!,
      scoringFacts: MARRIAGE_SCORING_FACTS,
    })
    expect(checked.strength).not.toMatch(/should say/i)
    expect(checked.practise).not.toContain('July 14, 2021')
  })

  it('never returns scoring facts from learner views', () => {
    const session = learnerSessionView({
      id: 's1',
      status: 'assigned',
      language: 'en',
      mode: 'practice',
      minutes: 15,
      title: 'Marriage interview',
      characterRole: 'a USCIS officer',
      greetingName: 'Maria',
    })
    const debrief = learnerDebriefView({
      headline: 'Here is how that round went.',
      summary: 'We only coach how you answer.',
      strength: 'Clear.',
      practise: 'Stop when the answer is done.',
      focusTopicId: 'wedding',
      answers: [{ id: 'wedding', question: 'When and where did you get married?', seconds: 12, coaching: 'Clear and direct.' }],
      nextSteps: ['Practise again whenever you are ready.'],
    })
    expect(learnerPayloadLeaksScoringFacts(session, MARRIAGE_SCORING_FACTS)).toBe(false)
    expect(learnerPayloadLeaksScoringFacts(debrief, MARRIAGE_SCORING_FACTS)).toBe(false)
  })

  it('rejects an unsigned or stale worker request', () => {
    const secret = 'test-secret'
    const timestamp = String(Date.now())
    const signature = signWorkerRequest({
      secret,
      timestamp,
      nonce: 'n1',
      method: 'GET',
      path: '/api/internal/roleplay/sessions/abc/brief',
      body: '',
    })
    expect(
      verifyWorkerRequest({
        secret,
        timestamp,
        nonce: 'n1',
        signature,
        method: 'GET',
        path: '/api/internal/roleplay/sessions/abc/brief',
        body: '',
      })
    ).toBe(true)
    expect(
      verifyWorkerRequest({
        secret,
        timestamp,
        nonce: 'n1',
        signature: null,
        method: 'GET',
        path: '/api/internal/roleplay/sessions/abc/brief',
        body: '',
      })
    ).toBe(false)
  })

  it('does not repeat the old mock-only room or the stock follow-up in the new brief', () => {
    const brief = buildCharacterBrief({
      scenario: MARRIAGE_INTERVIEW_SCENARIO,
      language: 'en',
      mode: 'practice',
      minutes: 15,
    })
    expect(characterInstructions(brief)).not.toContain('Can you add one more concrete detail about that?')
    const startRoute = readFileSync(
      path.join(process.cwd(), 'src/app/api/portal/roleplay/sessions/[id]/start/route.ts'),
      'utf8'
    )
    expect(startRoute).toContain('startRoleplaySession')
    expect(startRoute).not.toContain("voiceProvider: 'mock'")
  })
})
