import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { prisma } from '@/lib/db'
import { messageText } from '@/lib/healix/history'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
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

  const conversations = await prisma.healixConversation.findMany({
    where: { practiceId: user.practiceId, userId: user.id },
    orderBy: { updatedAt: 'desc' },
    take: 50,
    include: {
      messages: {
        where: { role: { not: 'system' } },
        orderBy: { createdAt: 'desc' },
        take: 1,
      },
    },
  })

  return NextResponse.json({
    conversations: conversations.map((conversation) => ({
      id: conversation.id,
      title: conversation.title || 'New chat',
      updatedAt: conversation.updatedAt,
      createdAt: conversation.createdAt,
      preview: conversation.messages[0] ? messageText(conversation.messages[0].content).slice(0, 120) : '',
    })),
  })
}

export async function POST(req: NextRequest) {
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
  const conversation = await prisma.healixConversation.create({
    data: {
      practiceId: user.practiceId,
      userId: user.id,
      title: 'New chat',
    },
  })
  return NextResponse.json({ conversation })
}
