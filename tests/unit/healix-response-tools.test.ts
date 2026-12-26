import { describe, expect, it, vi } from 'vitest'
import { healixResponseTools } from '@/lib/healix/tools'

vi.mock('@/lib/db', () => ({ prisma: {} }))
vi.mock('@/lib/mcp/db', () => ({ prisma: {} }))

describe('Healix Responses tools', () => {
  it('uses the flat Responses function shape and disables strict schemas', () => {
    const tools = healixResponseTools()
    expect(tools.length).toBeGreaterThan(0)
    expect(tools[0]).toMatchObject({
      type: 'function',
      strict: false,
    })
    expect(tools[0]?.name).toBeTruthy()
    expect(tools[0]?.parameters).toBeTruthy()
    expect(tools.every((tool) => !('function' in tool))).toBe(true)
  })
})
