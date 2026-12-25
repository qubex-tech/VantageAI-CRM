import { NextRequest } from 'next/server'
import { requireAuth } from '@/lib/middleware'
import { prisma } from '@/lib/db'
import { resolveLocale, resolveTimeZone } from '@/lib/timezone'
import { assertLlmPhiAllowed } from '@/lib/ai/phi-compliance'
import { generateHealixTitle, runHealixTurn, type HealixSseEvent } from '@/lib/healix/runtime'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) {
      return Response.json({ error: 'Practice ID is required' }, { status: 400 })
    }

    const body = await req.json()
    const { conversationId, userMessage, contextPayload } = body
    const timeZone = await resolveTimeZone(req.headers, contextPayload?.timeZone)
    const locale = resolveLocale(req.headers, contextPayload?.locale)

    if (!userMessage || typeof userMessage !== 'string') {
      return Response.json({ error: 'userMessage is required' }, { status: 400 })
    }

    try {
      assertLlmPhiAllowed()
    } catch (error) {
      return Response.json(
        { error: error instanceof Error ? error.message : 'LLM use is not allowed' },
        { status: 503 }
      )
    }

    let conversation
    if (conversationId) {
      conversation = await prisma.healixConversation.findFirst({
        where: {
          id: conversationId,
          practiceId: user.practiceId,
          userId: user.id,
        },
      })
      if (!conversation) {
        return Response.json({ error: 'Conversation not found' }, { status: 404 })
      }
    } else {
      conversation = await prisma.healixConversation.create({
        data: {
          practiceId: user.practiceId,
          userId: user.id,
        },
      })
    }

    await prisma.healixMessage.create({
      data: {
        conversationId: conversation.id,
        role: 'user',
        content: { text: userMessage },
      },
    })

    const stream = new ReadableStream({
      async start(controller) {
        const emit = (event: HealixSseEvent) => {
          controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify(event)}\n\n`))
        }
        try {
          if (!conversationId) {
            emit({ type: 'conversation_id', id: conversation.id })
          }
          if (!conversation.title) {
            const title = await generateHealixTitle(userMessage)
            await prisma.healixConversation.update({
              where: { id: conversation.id },
              data: { title },
            })
            emit({ type: 'title', title })
          }
          await runHealixTurn(
            {
              conversationId: conversation.id,
              practiceId: user.practiceId!,
              userId: user.id,
              userMessage,
              contextPayload,
              timeZone,
              locale,
              abortSignal: req.signal,
            },
            emit
          )
          await prisma.healixConversation.update({
            where: { id: conversation.id },
            data: { updatedAt: new Date() },
          })
          emit({ type: 'done' })
          controller.close()
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : String(error)
          emit({ type: 'error', error: errorMessage })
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
    const errorMessage = error instanceof Error ? error.message : 'Failed to process chat request'
    const status = errorMessage === 'Unauthorized' ? 401 : 500
    return Response.json({ error: errorMessage }, { status })
  }
}
