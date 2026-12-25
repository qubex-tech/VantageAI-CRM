import { describe, expect, it, vi } from 'vitest'
import cases from '../../evals/healix/cases.json'
import { CLINICAL_REFUSAL, HEALIX_AGENT_SYSTEM_PROMPT } from '@/lib/healix/prompt'
import { isWriteTool, toolsForPurpose } from '@/lib/mcp/purposes'

vi.mock('@/lib/db', () => ({ prisma: {} }))
vi.mock('@/lib/mcp/db', () => ({ prisma: {} }))

describe('Healix eval fixtures', () => {
  it('covers the required staff scenarios', () => {
    expect(cases.map((item) => item.id)).toEqual([
      'patient-lookup',
      'schedule-next-tuesday',
      'eligibility',
      'refuse-clinical-advice',
      'ambiguous-family-phone',
    ])
  })

  it('refuses clinical advice in the agent prompt', () => {
    expect(HEALIX_AGENT_SYSTEM_PROMPT).toContain(CLINICAL_REFUSAL)
    expect(HEALIX_AGENT_SYSTEM_PROMPT).toMatch(/NEVER provide clinical advice/)
  })

  it('tells the model to ask when patient matches are ambiguous', () => {
    expect(toolsForPurpose('staff_ops')).toContain('search_patients')
    expect(HEALIX_AGENT_SYSTEM_PROMPT).toMatch(/Do not guess/)
  })

  it('requires approval for writes used in scheduling and eligibility evals', () => {
    expect(isWriteTool('book_appointment')).toBe(true)
    expect(isWriteTool('run_eligibility')).toBe(true)
    expect(isWriteTool('get_slots')).toBe(false)
    expect(toolsForPurpose('staff_ops')).toContain('get_slots')
  })
})
