import type OpenAI from 'openai'
import { prisma } from '@/lib/db'
import { completeChat, resolveModel, shouldEscalateHealixTurn, streamChat } from '@/lib/ai/model-router'
import { invokeInternalTool } from '@/lib/mcp/internal'
import { isWriteTool } from '@/lib/mcp/purposes'
import { HEALIX_AGENT_SYSTEM_PROMPT, HEALIX_TITLE_PROMPT } from './prompt'
import { buildHealixContextString } from './context'
import { loadRecentHealixMessages, messageText } from './history'
import { healixOpenAiTools, healixToolLabel, healixToolRisk } from './tools'
import { redactToolArgs, summarizeToolOutput } from './redact'

const MAX_TOOL_ROUNDS = 6

export type HealixSseEvent =
  | { type: 'token'; content: string }
  | { type: 'tool_start'; tool: string; label: string; args?: unknown }
  | { type: 'tool_result'; tool: string; success: boolean; summary: string; output?: unknown }
  | {
      type: 'approval_required'
      approval: {
        id: string
        tool: string
        label: string
        why: string | null
        risk: string
        args: unknown
      }
    }
  | { type: 'conversation_id'; id: string }
  | { type: 'title'; title: string }
  | { type: 'followups'; items: string[] }
  | { type: 'done' }
  | { type: 'error'; error: string }

export interface HealixTurnInput {
  conversationId: string
  practiceId: string
  userId: string
  userMessage: string
  contextPayload?: Record<string, unknown> | null
  timeZone?: string
  locale?: string
  abortSignal?: AbortSignal
}

type Emit = (event: HealixSseEvent) => void

interface PendingToolCall {
  id: string
  name: string
  arguments: string
}

export async function runHealixTurn(input: HealixTurnInput, emit: Emit): Promise<void> {
  const history = await loadRecentHealixMessages(input.conversationId)
  const contextString = await buildHealixContextString({
    practiceId: input.practiceId,
    userMessage: input.userMessage,
    contextPayload: input.contextPayload,
    timeZone: input.timeZone,
    locale: input.locale,
  })

  const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
    { role: 'system', content: HEALIX_AGENT_SYSTEM_PROMPT },
  ]
  if (contextString) {
    messages.push({ role: 'system', content: `Current page context:\n${contextString}` })
  }
  for (const msg of history) {
    if (msg.role === 'user') {
      messages.push({ role: 'user', content: messageText(msg.content) })
    } else if (msg.role === 'assistant') {
      const content = msg.content as Record<string, unknown>
      if (Array.isArray(content.tool_calls)) {
        messages.push({
          role: 'assistant',
          content: typeof content.text === 'string' ? content.text : null,
          tool_calls: content.tool_calls as OpenAI.Chat.Completions.ChatCompletionMessageToolCall[],
        })
      } else {
        messages.push({ role: 'assistant', content: messageText(msg.content) })
      }
    } else if (msg.role === 'tool') {
      const content = msg.content as Record<string, unknown>
      messages.push({
        role: 'tool',
        tool_call_id: typeof content.toolCallId === 'string' ? content.toolCallId : msg.id,
        content: JSON.stringify(content.result ?? content),
      })
    } else if (msg.role === 'system') {
      messages.push({ role: 'user', content: messageText(msg.content) })
    }
  }
  const lastVisibleUser = [...history].reverse().find((msg) => msg.role === 'user' || msg.role === 'system')
  if (!lastVisibleUser || messageText(lastVisibleUser.content) !== input.userMessage) {
    messages.push({ role: 'user', content: input.userMessage })
  }

  let toolErrorCount = 0
  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    if (input.abortSignal?.aborted) {
      emit({ type: 'error', error: 'Stopped' })
      return
    }

    const task = shouldEscalateHealixTurn(input.userMessage, toolErrorCount) ? 'healix.escalate' : 'healix.agent'
    const streamed = await streamModelTurn(task, messages, emit, input.abortSignal)
    if (streamed.aborted) {
      emit({ type: 'error', error: 'Stopped' })
      return
    }

    if (streamed.toolCalls.length === 0) {
      const text = streamed.text.trim()
      await prisma.healixMessage.create({
        data: {
          conversationId: input.conversationId,
          role: 'assistant',
          content: { text },
        },
      })
      emit({ type: 'followups', items: suggestFollowups(input.userMessage, text) })
      return
    }

    await prisma.healixMessage.create({
      data: {
        conversationId: input.conversationId,
        role: 'assistant',
        content: {
          text: streamed.text,
          tool_calls: streamed.toolCalls.map((call) => ({
            id: call.id,
            type: 'function',
            function: { name: call.name, arguments: call.arguments },
          })),
        },
      },
    })
    messages.push({
      role: 'assistant',
      content: streamed.text || null,
      tool_calls: streamed.toolCalls.map((call) => ({
        id: call.id,
        type: 'function',
        function: { name: call.name, arguments: call.arguments },
      })),
    })

    for (const call of streamed.toolCalls) {
      const args = parseArgs(call.arguments)
      if (isWriteTool(call.name)) {
        const approval = await prisma.healixApproval.create({
          data: {
            conversationId: input.conversationId,
            practiceId: input.practiceId,
            userId: input.userId,
            toolName: call.name,
            toolArgs: args as object,
            label: healixToolLabel(call.name),
            why: `Healix requested ${call.name.replace(/_/g, ' ')}`,
            risk: healixToolRisk(call.name),
            status: 'pending',
          },
        })
        emit({
          type: 'approval_required',
          approval: {
            id: approval.id,
            tool: call.name,
            label: approval.label || call.name,
            why: approval.why,
            risk: approval.risk,
            args,
          },
        })
        await prisma.healixMessage.create({
          data: {
            conversationId: input.conversationId,
            role: 'tool',
            content: {
              tool: call.name,
              toolCallId: call.id,
              approvalId: approval.id,
              status: 'pending_approval',
              result: { success: false, message: 'Waiting for staff approval' },
            },
          },
        })
        return
      }

      emit({ type: 'tool_start', tool: call.name, label: healixToolLabel(call.name), args: redactToolArgs(args) })
      const result = await invokeInternalTool(call.name, args, {
        practiceId: input.practiceId,
        userId: input.userId,
      })
      if (result.error) toolErrorCount += 1
      const output = result.error ? { success: false, error: result.error, ...result.output } : result.output
      const success = !result.error && (output as { success?: boolean }).success !== false
      emit({
        type: 'tool_result',
        tool: call.name,
        success,
        summary: summarizeToolOutput(call.name, output),
        output,
      })
      await prisma.healixActionLog.create({
        data: {
          conversationId: input.conversationId,
          userId: input.userId,
          practiceId: input.practiceId,
          actionType: 'tool_call',
          toolName: call.name,
          toolArgs: redactToolArgs(args) as object,
          toolResult: { success, summary: summarizeToolOutput(call.name, output) },
        },
      })
      await prisma.healixMessage.create({
        data: {
          conversationId: input.conversationId,
          role: 'tool',
          content: {
            tool: call.name,
            toolCallId: call.id,
            result: output,
          },
        },
      })
      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(output),
      })
    }
  }

  await prisma.healixMessage.create({
    data: {
      conversationId: input.conversationId,
      role: 'assistant',
      content: { text: 'I reached the tool-call limit for this turn. Please narrow the request and try again.' },
    },
  })
  emit({ type: 'token', content: 'I reached the tool-call limit for this turn. Please narrow the request and try again.' })
}

export async function resumeHealixAfterApproval(params: {
  conversationId: string
  practiceId: string
  userId: string
  approvalId: string
  decision: 'approve' | 'cancel'
  editedArgs?: Record<string, unknown>
  emit: Emit
  abortSignal?: AbortSignal
}): Promise<void> {
  const approval = await prisma.healixApproval.findFirst({
    where: {
      id: params.approvalId,
      conversationId: params.conversationId,
      practiceId: params.practiceId,
      userId: params.userId,
      status: 'pending',
    },
  })
  if (!approval) {
    params.emit({ type: 'error', error: 'Approval not found' })
    return
  }

  if (params.decision === 'cancel') {
    await prisma.healixApproval.update({
      where: { id: approval.id },
      data: { status: 'cancelled', resolvedAt: new Date() },
    })
    await prisma.healixMessage.create({
      data: {
        conversationId: params.conversationId,
        role: 'assistant',
        content: { text: `Cancelled ${approval.toolName.replace(/_/g, ' ')}.` },
      },
    })
    params.emit({ type: 'token', content: `Cancelled ${approval.toolName.replace(/_/g, ' ')}.` })
    return
  }

  const args = {
    ...((approval.toolArgs as Record<string, unknown>) || {}),
    ...(params.editedArgs || {}),
  }
  params.emit({
    type: 'tool_start',
    tool: approval.toolName,
    label: healixToolLabel(approval.toolName),
    args: redactToolArgs(args),
  })
  const result = await invokeInternalTool(approval.toolName, args, {
    practiceId: params.practiceId,
    userId: params.userId,
  })
  const output = result.error ? { success: false, error: result.error, ...result.output } : result.output
  const success = !result.error && (output as { success?: boolean }).success !== false
  params.emit({
    type: 'tool_result',
    tool: approval.toolName,
    success,
    summary: summarizeToolOutput(approval.toolName, output),
    output,
  })
  await prisma.healixApproval.update({
    where: { id: approval.id },
    data: { status: 'approved', toolArgs: args as object, resolvedAt: new Date() },
  })
  await prisma.healixActionLog.create({
    data: {
      conversationId: params.conversationId,
      userId: params.userId,
      practiceId: params.practiceId,
      actionType: 'action_executed',
      toolName: approval.toolName,
      toolArgs: redactToolArgs(args) as object,
      toolResult: { success, summary: summarizeToolOutput(approval.toolName, output) },
    },
  })
  await prisma.healixMessage.create({
    data: {
      conversationId: params.conversationId,
      role: 'tool',
      content: {
        tool: approval.toolName,
        approvalId: approval.id,
        result: output,
      },
    },
  })
  const continuation = success
    ? `The staff approved ${approval.toolName}. Result: ${summarizeToolOutput(approval.toolName, output)}. Confirm this to the user in one or two sentences.`
    : `The staff approved ${approval.toolName}, but it failed: ${summarizeToolOutput(approval.toolName, output)}. Explain the failure.`
  await prisma.healixMessage.create({
    data: {
      conversationId: params.conversationId,
      role: 'system',
      content: { text: continuation },
    },
  })

  await runHealixTurn(
    {
      conversationId: params.conversationId,
      practiceId: params.practiceId,
      userId: params.userId,
      userMessage: continuation,
      abortSignal: params.abortSignal,
    },
    params.emit
  )
}

export async function generateHealixTitle(userMessage: string): Promise<string> {
  const fallback = userMessage.replace(/\s+/g, ' ').trim().slice(0, 48) || 'New chat'
  try {
    const completion = await completeChat({
      task: 'healix.title',
      messages: [
        { role: 'system', content: HEALIX_TITLE_PROMPT },
        { role: 'user', content: userMessage.slice(0, 400) },
      ],
      temperature: 0.2,
      maxTokens: 20,
    })
    const title = completion.choices[0]?.message?.content?.trim()
    return title ? title.replace(/^["']|["']$/g, '').slice(0, 80) : fallback
  } catch {
    return fallback
  }
}

async function streamModelTurn(
  task: 'healix.agent' | 'healix.escalate',
  messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[],
  emit: Emit,
  abortSignal?: AbortSignal
): Promise<{ text: string; toolCalls: PendingToolCall[]; aborted: boolean }> {
  resolveModel(task)
  const stream = await streamChat({
    task,
    messages,
    temperature: 0.4,
    tools: healixOpenAiTools(),
    toolChoice: 'auto',
  })

  let text = ''
  const toolCalls = new Map<number, PendingToolCall>()
  for await (const chunk of stream) {
    if (abortSignal?.aborted) {
      return { text, toolCalls: [...toolCalls.values()], aborted: true }
    }
    const delta = chunk.choices[0]?.delta
    if (delta?.content) {
      text += delta.content
      emit({ type: 'token', content: delta.content })
    }
    if (delta?.tool_calls) {
      for (const toolDelta of delta.tool_calls) {
        const current = toolCalls.get(toolDelta.index) || { id: '', name: '', arguments: '' }
        if (toolDelta.id) current.id = toolDelta.id
        if (toolDelta.function?.name) current.name += toolDelta.function.name
        if (toolDelta.function?.arguments) current.arguments += toolDelta.function.arguments
        toolCalls.set(toolDelta.index, current)
      }
    }
  }

  return {
    text,
    toolCalls: [...toolCalls.values()].filter((call) => call.id && call.name),
    aborted: false,
  }
}

function parseArgs(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {}
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function suggestFollowups(userMessage: string, answer: string): string[] {
  const items: string[] = []
  if (/patient|who is|lookup/i.test(userMessage)) items.push('Show upcoming appointments')
  if (/slot|schedule|book/i.test(userMessage + answer)) items.push('Find slots next Tuesday')
  if (/insurance|eligib/i.test(userMessage)) items.push('Run an eligibility check')
  if (items.length === 0) items.push('What can you help with on this page?')
  return items.slice(0, 3)
}
