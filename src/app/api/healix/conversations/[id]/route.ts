import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { prisma } from '@/lib/db'
import { loadRecentHealixMessages } from '@/lib/healix/history'

export const dynamic = 'force-dynamic'

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  let user
  try {
    user = await requireAuth(req)
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unauthorized'
    return NextResponse.json({ error: message }, { status: message === 'Unauthorized' ? 401 : 500 })
  }
  if (!user.practiceId) {
    return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
  }
  const { id } = await params
  const conversation = await prisma.healixConversation.findFirst({
    where: { id, practiceId: user.practiceId, userId: user.id },
    include: {
      approvals: {
        where: { status: 'pending' },
        orderBy: { createdAt: 'desc' },
      },
    },
  })
  if (!conversation) {
    return NextResponse.json({ error: 'Conversation not found' }, { status: 404 })
  }
  const messages = await loadRecentHealixMessages(conversation.id)
  return NextResponse.json({
    conversation: {
      id: conversation.id,
      title: conversation.title || 'New chat',
      createdAt: conversation.createdAt,
      updatedAt: conversation.updatedAt,
    },
    messages,
    pendingApprovals: conversation.approvals,
  })
}
