import { afterEach, describe, expect, it } from 'vitest'
import { estimateCostUsd, resolveModel, shouldEscalateHealixTurn, usesReasoningDefaults } from '@/lib/ai/model-router'

const ORIGINAL_ENV = { ...process.env }

afterEach(() => {
  process.env = { ...ORIGINAL_ENV }
})

describe('model router', () => {
  it('defaults Healix agent turns to Terra and cheap jobs to Luna', () => {
    delete process.env.OPENAI_MODEL
    delete process.env.HEALIX_AGENT_MODEL
    delete process.env.HEALIX_TITLE_MODEL
    expect(resolveModel('healix.agent').model).toBe('gpt-6.1-terra')
    expect(resolveModel('healix.title').model).toBe('gpt-6-luna')
    expect(resolveModel('inbox.intent').model).toBe('gpt-6-luna')
    expect(resolveModel('aria.soap').model).toBe('gpt-6.1-terra')
    expect(resolveModel('healix.escalate').model).toBe('gpt-6.2-sol')
  })

  it('remaps legacy gpt-4o-mini defaults to the task tier', () => {
    process.env.OPENAI_MODEL = 'gpt-4o-mini'
    expect(resolveModel('healix.agent').model).toBe('gpt-6.1-terra')
    expect(resolveModel('kb.faq').model).toBe('gpt-6-luna')
  })

  it('estimates cost without using prompt text', () => {
    const cost = estimateCostUsd('gpt-6.1-terra', {
      inputTokens: 8000,
      outputTokens: 800,
      cachedInputTokens: 0,
    })
    expect(cost).toBeCloseTo(0.012, 5)
  })

  it('treats GPT-6 defaults as reasoning models that omit Chat Completions temperature', () => {
    expect(usesReasoningDefaults('gpt-6.1-terra')).toBe(true)
    expect(usesReasoningDefaults('gpt-6.2-sol')).toBe(true)
    expect(usesReasoningDefaults('gpt-6-luna')).toBe(true)
    expect(usesReasoningDefaults('gpt-4o-mini')).toBe(false)
  })

  it('escalates multi-step planning and repeated tool errors', () => {
    expect(shouldEscalateHealixTurn('hello', 0)).toBe(false)
    expect(shouldEscalateHealixTurn('hello', 2)).toBe(true)
    expect(
      shouldEscalateHealixTurn('Please plan a worklist across every patient with open insurance tasks today', 0)
    ).toBe(true)
  })
})
