import type OpenAI from 'openai'
import { messageText } from './history'

type ResponseInputItem = OpenAI.Responses.ResponseInputItem

interface HealixHistoryMessage {
  id: string
  role: string
  content: unknown
}

function asRecord(content: unknown): Record<string, unknown> | null {
  return content && typeof content === 'object' ? (content as Record<string, unknown>) : null
}

function toolCallId(content: Record<string, unknown> | null, fallback: string): string {
  if (typeof content?.toolCallId === 'string' && content.toolCallId) return content.toolCallId
  return fallback
}

export function historyToResponseInput(
  history: HealixHistoryMessage[],
  userMessage: string,
  contextString?: string | null
): ResponseInputItem[] {
  const input: ResponseInputItem[] = []
  if (contextString) {
    input.push({ role: 'developer', content: `Current page context:\n${contextString}` })
  }

  const completedToolIds = new Set<string>()
  for (const msg of history) {
    const content = asRecord(msg.content)
    if (msg.role === 'tool' && content?.status !== 'pending_approval') {
      completedToolIds.add(toolCallId(content, msg.id))
    }
  }

  for (const msg of history) {
    const content = asRecord(msg.content)
    if (msg.role === 'user') {
      input.push({ role: 'user', content: messageText(msg.content) })
      continue
    }
    if (msg.role === 'system') {
      input.push({ role: 'user', content: messageText(msg.content) })
      continue
    }
    if (msg.role === 'assistant') {
      if (Array.isArray(content?.responseItems) && content.responseItems.length > 0) {
        input.push(...(content.responseItems as ResponseInputItem[]))
        continue
      }
      if (Array.isArray(content?.tool_calls)) {
        const text = typeof content.text === 'string' ? content.text : ''
        if (text) input.push({ role: 'assistant', content: text })
        for (const call of content.tool_calls as Array<Record<string, unknown>>) {
          const fn = call.function && typeof call.function === 'object' ? (call.function as Record<string, unknown>) : null
          const name = typeof fn?.name === 'string' ? fn.name : typeof call.name === 'string' ? call.name : ''
          const args =
            typeof fn?.arguments === 'string'
              ? fn.arguments
              : typeof call.arguments === 'string'
                ? call.arguments
                : '{}'
          const callId = typeof call.id === 'string' ? call.id : typeof call.call_id === 'string' ? call.call_id : ''
          if (!name || !callId) continue
          input.push({
            type: 'function_call',
            call_id: callId,
            name,
            arguments: args,
          })
        }
        continue
      }
      input.push({ role: 'assistant', content: messageText(msg.content) })
      continue
    }
    if (msg.role === 'tool') {
      const callId = toolCallId(content, msg.id)
      if (content?.status === 'pending_approval' && completedToolIds.has(callId)) continue
      input.push({
        type: 'function_call_output',
        call_id: callId,
        output: JSON.stringify(
          content?.status === 'pending_approval'
            ? { success: false, message: 'Waiting for staff approval' }
            : (content?.result ?? msg.content)
        ),
      })
    }
  }

  const lastVisibleUser = [...history].reverse().find((msg) => msg.role === 'user' || msg.role === 'system')
  if (!lastVisibleUser || messageText(lastVisibleUser.content) !== userMessage) {
    input.push({ role: 'user', content: userMessage })
  }
  return input
}

export function responseItemsForReplay(
  outputItems: OpenAI.Responses.ResponseOutputItem[]
): ResponseInputItem[] {
  return outputItems as ResponseInputItem[]
}
