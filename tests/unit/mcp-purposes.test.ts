import { describe, expect, it } from 'vitest'
import { isToolAllowedForPurpose, isWriteTool, toolsForPurpose } from '@/lib/mcp/purposes'

describe('MCP purpose packs', () => {
  it('keeps Retell insurance verification on the original tool set', () => {
    const tools = toolsForPurpose('insurance_verification')
    expect(tools).toContain('get_verification_bundle')
    expect(tools).not.toContain('send_sms')
    expect(isToolAllowedForPurpose('book_appointment', 'insurance_verification')).toBe(false)
  })

  it('exposes staff ops domain tools including scheduling writes', () => {
    const names = toolsForPurpose('staff_ops')
    expect(names).toContain('search_patients')
    expect(names).toContain('book_appointment')
    expect(names).toContain('send_sms')
    expect(names).toContain('search_kb')
    expect(names).toContain('get_practice_context')
  })

  it('treats communications and booking tools as writes', () => {
    expect(isWriteTool('send_sms')).toBe(true)
    expect(isWriteTool('search_patients')).toBe(false)
    expect(isWriteTool('get_slots')).toBe(false)
  })
})
