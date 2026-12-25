import { beforeEach, describe, expect, it, vi } from 'vitest'

const findMany = vi.fn()

vi.mock('@/lib/db', () => ({
  prisma: {
    healixMessage: {
      findMany: (...args: unknown[]) => findMany(...args),
    },
  },
}))

describe('Healix history', () => {
  beforeEach(() => {
    findMany.mockReset()
  })

  it('loads the last N messages instead of the first 50', async () => {
    findMany.mockResolvedValue([
      { id: '3', createdAt: new Date('2026-01-03') },
      { id: '2', createdAt: new Date('2026-01-02') },
    ])
    const { loadRecentHealixMessages } = await import('@/lib/healix/history')
    const rows = await loadRecentHealixMessages('conv-1', 2)
    expect(findMany).toHaveBeenCalledWith({
      where: { conversationId: 'conv-1' },
      orderBy: { createdAt: 'desc' },
      take: 2,
    })
    expect(rows.map((row) => row.id)).toEqual(['2', '3'])
  })
})
