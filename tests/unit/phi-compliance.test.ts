import { afterEach, describe, expect, it } from 'vitest'
import { assertLlmPhiAllowed, getLlmComplianceStatus } from '@/lib/ai/phi-compliance'

const ORIGINAL_ENV = { ...process.env }

afterEach(() => {
  process.env = { ...ORIGINAL_ENV }
})

describe('LLM PHI compliance gate', () => {
  it('blocks calls when the API key is missing', () => {
    delete process.env.OPENAI_API_KEY
    const status = getLlmComplianceStatus()
    expect(status.allowed).toBe(false)
    expect(status.reason).toMatch(/OPENAI_API_KEY/)
  })

  it('requires BAA and retention when HEALIX_REQUIRE_BAA is set', () => {
    process.env.OPENAI_API_KEY = 'sk-test'
    process.env.HEALIX_REQUIRE_BAA = 'true'
    delete process.env.OPENAI_BAA_CONFIRMED
    delete process.env.OPENAI_DATA_RETENTION
    const blocked = getLlmComplianceStatus()
    expect(blocked.allowed).toBe(false)
    expect(() => assertLlmPhiAllowed()).toThrow(/BAA/)

    process.env.OPENAI_BAA_CONFIRMED = 'true'
    const missingRetention = getLlmComplianceStatus()
    expect(missingRetention.allowed).toBe(false)

    process.env.OPENAI_DATA_RETENTION = 'zero_retention'
    expect(getLlmComplianceStatus().allowed).toBe(true)
  })
})
