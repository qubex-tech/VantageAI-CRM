import { prisma } from '@/lib/db'

export const HEALIX_HISTORY_LIMIT = 50

export async function loadRecentHealixMessages(conversationId: string, limit = HEALIX_HISTORY_LIMIT) {
  const rows = await prisma.healixMessage.findMany({
    where: { conversationId },
    orderBy: { createdAt: 'desc' },
    take: limit,
  })
  return rows.reverse()
}

export function messageText(content: unknown): string {
  if (typeof content === 'string') return content
  if (!content || typeof content !== 'object') return ''
  const record = content as Record<string, unknown>
  if (typeof record.text === 'string') return record.text
  if (typeof record.answer === 'string') return record.answer
  if (typeof record.summary === 'string') return record.summary
  return JSON.stringify(content)
}
