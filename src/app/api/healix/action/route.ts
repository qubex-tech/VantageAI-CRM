import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { prisma } from '@/lib/db'
import { resumeHealixAfterApproval, type HealixSseEvent } from '@/lib/healix/runtime'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) {
      return Response.json({ error: 'Practice ID is required' }, { status: 400 })
    }

    const body = await req.json()
    const { conversationId, approvalId, decision, editedArgs } = body
    if (!conversationId || !approvalId || (decision !== 'approve' && decision !== 'cancel')) {
      return Response.json(
        { error: 'conversationId, approvalId, and decision (approve|cancel) are required' },
        { status: 400 }
      )
    }

    const conversation = await prisma.healixConversation.findFirst({
      where: { id: conversationId, practiceId: user.practiceId, userId: user.id },
    })
    if (!conversation) {
      return Response.json({ error: 'Conversation not found' }, { status: 404 })
    }

    const stream = new ReadableStream({
      async start(controller) {
        const emit = (event: HealixSseEvent) => {
          controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`))
        }
        try {
          await resumeHealixAfterApproval({
            conversationId,
            practiceId: user.practiceId!,
            userId: user.id,
            approvalId,
            decision,
            editedArgs,
            emit,
            abortSignal: req.signal,
          })
          emit({ type: 'done' })
          controller.close()
        } catch (error) {
          emit({ type: 'error', error: error instanceof Error ? error.message : 'Failed to resolve approval' })
          controller.close()
        }
      },
    })

    return new Response(stream, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to execute action'
    return Response.json(
      { error: message },
      { status: message === 'Unauthorized' ? 401 : 500 }
    )
  }
}
