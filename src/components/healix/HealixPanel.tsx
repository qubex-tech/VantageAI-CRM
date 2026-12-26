'use client'

import { createPortal } from 'react-dom'
import { useState, useEffect, useRef, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/card'
import { Maximize2, Minimize2, Plus, Send, Square, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { type HealixContextPayload } from '@/hooks/useHealixContext'
import { formatMarkdown } from '@/lib/healix-formatter'
import { ConversationSummary } from '@/components/communications/ConversationSummary'
import { DraftReplyComposer } from '@/components/communications/DraftReplyComposer'
import type { ConversationSummaryData } from '@/components/communications/types'
import { HealixAvatar, healixStatusLabel, type HealixBotState } from './HealixAvatar'
import FadeContent from '@/components/react-bits/FadeContent'
import Magnet from '@/components/react-bits/Magnet'

async function fetchJson<T>(input: RequestInfo, init?: RequestInit): Promise<T> {
  const res = await fetch(input, init)
  if (!res.ok) {
    const error = await res.json().catch(() => ({}))
    throw new Error(error?.error || 'Request failed')
  }
  return res.json()
}

export interface HealixMessage {
  id: string
  role: 'user' | 'assistant' | 'tool'
  content: string
  timestamp: Date
}

interface ThreadSummary {
  id: string
  title: string
  preview: string
  updatedAt: string
}

interface ToolTrace {
  id: string
  tool: string
  label: string
  status: 'running' | 'done' | 'error'
  summary?: string
}

interface PendingApproval {
  id: string
  tool: string
  label: string
  why: string | null
  risk: string
  args: Record<string, unknown>
}

interface HealixPanelProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  context: HealixContextPayload
  initialPrompt?: string
  onInitialPromptConsumed?: () => void
}

const STORAGE_KEY = 'healix.activeConversationId'

function displayContent(role: string, content: unknown): string {
  if (typeof content === 'string') return content
  if (!content || typeof content !== 'object') return ''
  const record = content as Record<string, unknown>
  if (typeof record.text === 'string') return record.text
  if (typeof record.answer === 'string') return record.answer
  if (role === 'tool') {
    const result = record.result as Record<string, unknown> | undefined
    if (result && typeof result.message === 'string') return result.message
    if (typeof record.tool === 'string') return `${record.tool.replace(/_/g, ' ')} completed`
  }
  return ''
}

export function HealixPanel({
  open,
  onOpenChange,
  context,
  initialPrompt,
  onInitialPromptConsumed,
}: HealixPanelProps) {
  const [messages, setMessages] = useState<HealixMessage[]>([])
  const [threads, setThreads] = useState<ThreadSummary[]>([])
  const [input, setInput] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [currentResponse, setCurrentResponse] = useState('')
  const [conversationId, setConversationId] = useState<string | null>(null)
  const [toolTraces, setToolTraces] = useState<ToolTrace[]>([])
  const [pendingApprovals, setPendingApprovals] = useState<PendingApproval[]>([])
  const [followups, setFollowups] = useState<string[]>([])
  const [expanded, setExpanded] = useState(false)
  const [editingApprovalId, setEditingApprovalId] = useState<string | null>(null)
  const [editedArgsText, setEditedArgsText] = useState('')
  const [justDone, setJustDone] = useState(false)
  const [blocked, setBlocked] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const [summary, setSummary] = useState<ConversationSummaryData | null>(null)
  const [summaryLoading, setSummaryLoading] = useState(false)
  const [summaryError, setSummaryError] = useState(false)
  const summaryDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, currentResponse, toolTraces])

  useEffect(() => {
    if (open && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [open])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        if (!open) onOpenChange(true)
        else inputRef.current?.focus()
      }
      if (e.key === 'Escape' && open) onOpenChange(false)
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [open, onOpenChange])

  const loadThreads = useCallback(async () => {
    try {
      const data = await fetchJson<{ conversations: ThreadSummary[] }>('/api/healix/conversations')
      setThreads(data.conversations || [])
    } catch {
      setThreads([])
    }
  }, [])

  const loadConversation = useCallback(async (id: string) => {
    const data = await fetchJson<{
      conversation: { id: string; title: string }
      messages: Array<{ id: string; role: 'user' | 'assistant' | 'tool' | 'system'; content: unknown; createdAt: string }>
      pendingApprovals: Array<{ id: string; toolName: string; label: string | null; why: string | null; risk: string; toolArgs: Record<string, unknown> }>
    }>(`/api/healix/conversations/${id}`)
    setConversationId(data.conversation.id)
    sessionStorage.setItem(STORAGE_KEY, data.conversation.id)
    setMessages(
      (data.messages || [])
        .filter((message): message is typeof message & { role: HealixMessage['role'] } => message.role !== 'system')
        .map((message) => ({
        id: message.id,
        role: message.role,
        content: displayContent(message.role, message.content),
        timestamp: new Date(message.createdAt),
      })).filter((message) => message.content)
    )
    setPendingApprovals(
      (data.pendingApprovals || []).map((approval) => ({
        id: approval.id,
        tool: approval.toolName,
        label: approval.label || approval.toolName,
        why: approval.why,
        risk: approval.risk,
        args: approval.toolArgs || {},
      }))
    )
  }, [])

  useEffect(() => {
    if (!open) return
    loadThreads()
    const stored = sessionStorage.getItem(STORAGE_KEY)
    if (stored && !conversationId) {
      loadConversation(stored).catch(() => sessionStorage.removeItem(STORAGE_KEY))
    }
  }, [open, conversationId, loadConversation, loadThreads])

  const loadSummary = useCallback(async (inboxConversationId: string) => {
    try {
      const data = await fetchJson<{ data: { summary: ConversationSummaryData | null; needsReview: boolean } }>(
        `/api/conversations/${inboxConversationId}/summary`
      )
      const summaryData = data.data.summary
      if (!summaryData) {
        setSummary(null)
        return false
      }
      setSummary({ ...summaryData, needsReview: data.data.needsReview })
      return true
    } catch {
      setSummaryError(true)
      return false
    }
  }, [])

  const refreshSummary = useCallback(async (inboxConversationId: string) => {
    setSummaryLoading(true)
    setSummaryError(false)
    try {
      const data = await fetchJson<{ data: { summary: ConversationSummaryData | null; needsReview: boolean } }>(
        `/api/conversations/${inboxConversationId}/summarize`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messageLimit: 20 }),
        }
      )
      if (data.data.summary) {
        setSummary({ ...data.data.summary, needsReview: data.data.needsReview })
      }
    } catch {
      setSummaryError(true)
    } finally {
      setSummaryLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    if (!context.conversationId) {
      setSummary(null)
      return
    }
    setSummary(null)
    setSummaryError(false)
    loadSummary(context.conversationId).then((hasSummary) => {
      if (!hasSummary) refreshSummary(context.conversationId!)
    })
  }, [context.conversationId, loadSummary, open, refreshSummary])

  useEffect(() => {
    if (!open || !context.conversationId) return
    const scheduleRefresh = () => {
      if (summaryDebounceRef.current) clearTimeout(summaryDebounceRef.current)
      summaryDebounceRef.current = setTimeout(() => {
        refreshSummary(context.conversationId!)
      }, 1200)
    }
    const handleSummaryRefresh = (event: Event) => {
      const customEvent = event as CustomEvent | null
      const eventConversationId = customEvent?.detail?.conversationId
      if (eventConversationId && eventConversationId !== context.conversationId) return
      scheduleRefresh()
    }
    window.addEventListener('conversation-summary-refresh', handleSummaryRefresh)
    window.addEventListener('inbox-unread-updated', scheduleRefresh)
    return () => {
      window.removeEventListener('conversation-summary-refresh', handleSummaryRefresh)
      window.removeEventListener('inbox-unread-updated', scheduleRefresh)
    }
  }, [context.conversationId, open, refreshSummary])

  const consumeStream = useCallback(async (response: Response) => {
    const reader = response.body?.getReader()
    const decoder = new TextDecoder()
    if (!reader) throw new Error('No response body')
    let buffer = ''
    let fullAnswer = ''
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      const lines = buffer.split('\n\n')
      buffer = lines.pop() || ''
      for (const line of lines) {
        if (!line.trim().startsWith('data: ')) continue
        const jsonStr = line.trim().slice(6)
        if (!jsonStr) continue
        const data = JSON.parse(jsonStr)
        if (data.type === 'token') {
          fullAnswer += data.content
          setCurrentResponse(fullAnswer)
        } else if (data.type === 'conversation_id') {
          setConversationId(data.id)
          sessionStorage.setItem(STORAGE_KEY, data.id)
        } else if (data.type === 'title') {
          loadThreads()
        } else if (data.type === 'tool_start') {
          setToolTraces((prev) => [
            ...prev,
            { id: `${data.tool}-${Date.now()}`, tool: data.tool, label: data.label, status: 'running' },
          ])
        } else if (data.type === 'tool_result') {
          setToolTraces((prev) => {
            const next = [...prev]
            const index = [...next].reverse().findIndex((trace) => trace.tool === data.tool && trace.status === 'running')
            if (index >= 0) {
              const actual = next.length - 1 - index
              next[actual] = {
                ...next[actual],
                status: data.success ? 'done' : 'error',
                summary: data.summary,
              }
            }
            return next
          })
        } else if (data.type === 'approval_required') {
          setPendingApprovals((prev) => [data.approval, ...prev])
        } else if (data.type === 'followups') {
          setFollowups(data.items || [])
        } else if (data.type === 'done') {
          if (fullAnswer.trim()) {
            setMessages((prev) => [
              ...prev,
              { id: `${Date.now()}-assistant`, role: 'assistant', content: fullAnswer.trim(), timestamp: new Date() },
            ])
          }
          setCurrentResponse('')
        } else if (data.type === 'error') {
          throw new Error(data.error || 'Unknown error')
        }
      }
    }
  }, [loadThreads])

  const sendMessage = useCallback(async (messageText: string) => {
    if (!messageText.trim() || isLoading) return
    setMessages((prev) => [
      ...prev,
      { id: Date.now().toString(), role: 'user', content: messageText, timestamp: new Date() },
    ])
    setInput('')
    setIsLoading(true)
    setCurrentResponse('')
    setFollowups([])
    setToolTraces([])
    setJustDone(false)
    setBlocked(false)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const headers: HeadersInit = { 'Content-Type': 'application/json' }
      if (context.timeZone) headers['x-user-timezone'] = context.timeZone
      if (context.locale) headers['x-user-locale'] = context.locale
      const response = await fetch('/api/healix/chat', {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          conversationId,
          userMessage: messageText,
          contextPayload: context,
        }),
      })
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}))
        throw new Error(errorData.error || `HTTP ${response.status}: Failed to send message`)
      }
      await consumeStream(response)
      await loadThreads()
      setJustDone(true)
    } catch (error) {
      if ((error as { name?: string }).name === 'AbortError') {
        setMessages((prev) => [
          ...prev,
          { id: Date.now().toString(), role: 'assistant', content: 'Stopped.', timestamp: new Date() },
        ])
      } else {
        const errorText = error instanceof Error ? error.message : 'Failed to send message'
        setBlocked(true)
        setMessages((prev) => [
          ...prev,
          { id: Date.now().toString(), role: 'assistant', content: `Error: ${errorText}`, timestamp: new Date() },
        ])
      }
    } finally {
      setIsLoading(false)
      setCurrentResponse('')
      abortRef.current = null
    }
  }, [consumeStream, context, conversationId, isLoading, loadThreads])

  useEffect(() => {
    if (!open || !initialPrompt || isLoading) return
    sendMessage(initialPrompt)
    onInitialPromptConsumed?.()
  }, [open, initialPrompt, isLoading, sendMessage, onInitialPromptConsumed])

  const resolveApproval = useCallback(async (approval: PendingApproval, decision: 'approve' | 'cancel', editedArgs?: Record<string, unknown>) => {
    if (!conversationId) return
    setIsLoading(true)
    setCurrentResponse('')
    setJustDone(false)
    setBlocked(false)
    const controller = new AbortController()
    abortRef.current = controller
    try {
      const response = await fetch('/api/healix/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          conversationId,
          approvalId: approval.id,
          decision,
          editedArgs,
        }),
      })
      if (!response.ok) throw new Error('Failed to resolve approval')
      setPendingApprovals((prev) => prev.filter((item) => item.id !== approval.id))
      setEditingApprovalId(null)
      await consumeStream(response)
      await loadThreads()
      setJustDone(true)
    } catch (error) {
      setBlocked(true)
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now().toString(),
          role: 'assistant',
          content: `Error: ${error instanceof Error ? error.message : 'Failed to resolve approval'}`,
          timestamp: new Date(),
        },
      ])
    } finally {
      setIsLoading(false)
      setCurrentResponse('')
      abortRef.current = null
    }
  }, [consumeStream, conversationId, loadThreads])

  const startNewChat = () => {
    abortRef.current?.abort()
    setConversationId(null)
    sessionStorage.removeItem(STORAGE_KEY)
    setMessages([])
    setPendingApprovals([])
    setToolTraces([])
    setFollowups([])
    setCurrentResponse('')
    setJustDone(false)
    setBlocked(false)
  }

  useEffect(() => {
    if (!justDone) return
    const timer = setTimeout(() => setJustDone(false), 1800)
    return () => clearTimeout(timer)
  }, [justDone])

  const contextChips = []
  if (context.patientId) contextChips.push({ label: 'Patient', value: context.patientId.slice(0, 8) })
  if (context.appointmentId) contextChips.push({ label: 'Appointment', value: context.appointmentId.slice(0, 8) })
  if (context.invoiceId) contextChips.push({ label: 'Invoice', value: context.invoiceId.slice(0, 8) })
  if (context.conversationId) contextChips.push({ label: 'Inbox', value: context.conversationId.slice(0, 8) })
  if (context.screenTitle) contextChips.push({ label: 'Screen', value: context.screenTitle })

  const runningTrace = [...toolTraces].reverse().find((trace) => trace.status === 'running')
  const botState: HealixBotState = pendingApprovals.length
    ? 'waiting'
    : blocked
      ? 'blocked'
      : runningTrace
        ? 'working'
        : isLoading && !currentResponse
          ? 'thinking'
          : isLoading
            ? 'working'
            : justDone
              ? 'done'
              : 'idle'
  const statusLabel = healixStatusLabel(
    botState,
    runningTrace?.label || (isLoading && currentResponse ? 'Writing' : null)
  )

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div
      className={cn(
        'fixed z-[60] bg-white border-vantage-border flex shadow-xl overflow-hidden',
        expanded ? 'inset-0 border-0' : 'inset-y-0 right-0 border-l w-full sm:w-[720px] lg:w-[760px]',
        'max-h-screen'
      )}
    >
      <aside className={cn('hidden sm:flex w-60 shrink-0 flex-col border-r border-vantage-border bg-[#F7F4EC]', expanded && 'sm:flex')}>
        <div className="flex items-center gap-3 px-3 py-4 border-b border-vantage-border">
          <HealixAvatar state={botState} size={40} title={`Healix, ${statusLabel}`} />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-vantage-ink">Healix</div>
            <div className="text-[11px] text-vantage-stone truncate">{statusLabel}</div>
          </div>
          <Button size="icon" variant="ghost" className="h-7 w-7" onClick={startNewChat} aria-label="New chat">
            <Plus className="h-4 w-4" />
          </Button>
        </div>
        <div className="px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-vantage-stone">Conversations</div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {threads.map((thread) => (
            <button
              key={thread.id}
              onClick={() => loadConversation(thread.id)}
              className={cn(
                'w-full rounded-xl px-2.5 py-2 text-left text-xs hover:bg-white',
                conversationId === thread.id ? 'bg-white shadow-sm ring-1 ring-vantage-border' : ''
              )}
            >
              <div className="font-medium text-vantage-ink truncate">{thread.title}</div>
              <div className="text-vantage-stone truncate">{thread.preview || 'No messages yet'}</div>
            </button>
          ))}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col bg-[#FCFBF7]">
        <div className="flex items-center justify-between px-4 py-3 border-b border-vantage-border bg-white/90 backdrop-blur-sm">
          <div className="flex items-center gap-3 min-w-0">
            <HealixAvatar state={botState} size={38} title={`Healix, ${statusLabel}`} />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-vantage-ink truncate">Healix</h2>
              <p className="text-[11px] text-vantage-stone truncate">{statusLabel}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="icon" className="h-8 w-8 sm:hidden" onClick={startNewChat} aria-label="New chat">
              <Plus className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 hidden sm:inline-flex"
              onClick={() => setExpanded((value) => !value)}
              aria-label={expanded ? 'Exit full view' : 'Open Healix full view'}
            >
              {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
            <Button variant="ghost" size="icon" onClick={() => onOpenChange(false)} className="h-8 w-8">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {contextChips.length > 0 && (
            <div className="px-4 py-2 border-b border-vantage-border bg-vantage-surface">
              <div className="flex flex-wrap gap-2">
                {contextChips.map((chip, idx) => (
                  <div key={idx} className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-white border border-vantage-border rounded-full">
                    <span className="text-vantage-stone">{chip.label}:</span>
                    <span className="text-vantage-ink">{chip.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {context.conversationId && (
            <div className="px-4 py-3 border-b border-gray-200 bg-white">
              <ConversationSummary
                summary={summary}
                loading={summaryLoading}
                error={summaryError}
                onRefresh={() => {
                  if (context.conversationId) refreshSummary(context.conversationId)
                }}
              />
            </div>
          )}

          {context.conversationId && (
            <div className="px-4 py-3 border-b border-gray-200 bg-white">
              <DraftReplyComposer
                conversationId={context.conversationId}
                disabled={!open}
                onApplyDraft={(value) => {
                  if (typeof window !== 'undefined') {
                    window.dispatchEvent(
                      new CustomEvent('draft-reply-apply', {
                        detail: { conversationId: context.conversationId, text: value },
                      })
                    )
                  }
                }}
              />
            </div>
          )}

          <div className="flex-1 px-4 py-5 space-y-5">
            {messages.length === 0 && !isLoading && (
              <FadeContent trigger="mount" duration={0.45} blur={8} effect="focus" className="flex flex-col items-center text-center py-12">
                <HealixAvatar state="idle" size={72} title="Healix" />
                <p className="mt-4 text-base font-semibold text-vantage-ink">Healix</p>
                <p className="mt-1 max-w-sm text-sm text-vantage-stone">
                  Your staff operations bot. Ask about patients, schedule, inbox, or insurance.
                </p>
                <p className="text-xs mt-2 text-vantage-muted">Press Cmd/Ctrl+K to focus</p>
              </FadeContent>
            )}

            {messages.map((message) => (
              <div
                key={message.id}
                className={cn('flex gap-2.5', message.role === 'user' ? 'justify-end' : 'justify-start')}
              >
                {message.role !== 'user' && (
                  <HealixAvatar
                    state={message.content.startsWith('Error:') ? 'blocked' : 'idle'}
                    size={28}
                    className="mt-0.5"
                  />
                )}
                <div
                  className={cn(
                    'max-w-[85%]',
                    message.role === 'user'
                      ? 'rounded-2xl rounded-br-md bg-vantage-forest px-3.5 py-2 text-white'
                      : message.role === 'tool'
                        ? 'rounded-xl border border-vantage-border bg-white px-3 py-2 text-vantage-stone'
                        : 'min-w-0 pt-0.5 text-vantage-ink'
                  )}
                >
                  {message.role === 'assistant' ? (
                    <div
                      className="text-sm break-words prose prose-sm max-w-none"
                      dangerouslySetInnerHTML={{ __html: formatMarkdown(message.content) }}
                    />
                  ) : (
                    <div className="text-sm whitespace-pre-wrap break-words">{message.content}</div>
                  )}
                </div>
              </div>
            ))}

            {toolTraces.length > 0 && (
              <div className="space-y-1 pl-10">
                {toolTraces.map((trace) => (
                  <div key={trace.id} className="text-xs text-vantage-stone">
                    <span className="font-medium text-vantage-ink">{trace.label}</span>
                    {trace.summary ? ` — ${trace.summary}` : trace.status === 'running' ? '…' : ''}
                  </div>
                ))}
              </div>
            )}

            {(isLoading || currentResponse) && (
              <FadeContent trigger="mount" duration={0.28} blur={6} className="flex justify-start gap-2.5 healix-presence">
                <HealixAvatar state={botState} size={28} className="mt-0.5" title={`Healix, ${statusLabel}`} />
                <div className="min-w-0 max-w-[85%] pt-0.5">
                  {currentResponse ? (
                    <div
                      className="text-sm break-words prose prose-sm max-w-none text-vantage-ink"
                      dangerouslySetInnerHTML={{
                        __html: formatMarkdown(currentResponse),
                      }}
                    />
                  ) : (
                    <p className="text-sm text-vantage-stone">{statusLabel}</p>
                  )}
                </div>
              </FadeContent>
            )}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {pendingApprovals.length > 0 && (
          <div className="px-4 py-3 border-t border-amber-200 bg-amber-50">
            <div className="mb-2 flex items-center gap-2">
              <HealixAvatar state="waiting" size={22} />
              <h3 className="text-xs font-semibold text-gray-900">Healix is waiting for your approval</h3>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {pendingApprovals.map((approval) => (
                <Card key={approval.id} className="p-2">
                  <div className="font-medium text-xs text-gray-900">{approval.label}</div>
                  {approval.why && <div className="text-xs text-gray-500 mt-0.5">{approval.why}</div>}
                  <div className="text-xs text-amber-700 mt-0.5">Risk: {approval.risk}</div>
                  {editingApprovalId === approval.id && (
                    <textarea
                      className="mt-2 w-full rounded border border-gray-200 p-2 text-xs"
                      rows={4}
                      value={editedArgsText}
                      onChange={(event) => setEditedArgsText(event.target.value)}
                    />
                  )}
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      className="h-7 text-xs"
                      onClick={() => {
                        let edited: Record<string, unknown> | undefined
                        if (editingApprovalId === approval.id) {
                          try {
                            edited = JSON.parse(editedArgsText)
                          } catch {
                            return
                          }
                        }
                        resolveApproval(approval, 'approve', edited)
                      }}
                    >
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-xs"
                      onClick={() => {
                        setEditingApprovalId(approval.id)
                        setEditedArgsText(JSON.stringify(approval.args, null, 2))
                      }}
                    >
                      Edit
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => resolveApproval(approval, 'cancel')}>
                      Cancel
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        )}

        {followups.length > 0 && (
          <div className="px-4 py-2 border-t border-gray-200 flex flex-wrap gap-2">
            {followups.map((item) => (
              <Magnet key={item} padding={28} magnetStrength={4} maxOffset={5} tilt={6}>
                <Button size="sm" variant="outline" className="h-7 text-xs" onClick={() => sendMessage(item)}>
                  {item}
                </Button>
              </Magnet>
            ))}
          </div>
        )}

        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (input.trim()) sendMessage(input.trim())
          }}
          className="px-4 py-3 border-t border-vantage-border bg-white"
        >
          <div className="flex items-center gap-2 rounded-full border border-vantage-border bg-[#F7F4EC] px-2 py-1.5 focus-within:border-vantage-pale-border focus-within:bg-white">
            <HealixAvatar state={botState} size={28} />
            <Input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={context.patientId ? 'Message Healix about this patient' : 'Message Healix'}
              disabled={isLoading}
              className="flex-1 border-0 bg-transparent text-sm shadow-none focus-visible:ring-0"
            />
            {isLoading ? (
              <Button type="button" size="icon" variant="outline" className="h-8 w-8 rounded-full" onClick={() => abortRef.current?.abort()} aria-label="Stop">
                <Square className="h-4 w-4" />
              </Button>
            ) : (
              <Magnet padding={24} magnetStrength={3.4} maxOffset={4} scale={1.06} disabled={!input.trim()}>
                <Button type="submit" disabled={!input.trim()} size="icon" className="h-8 w-8 flex-shrink-0 rounded-full">
                  <Send className="h-4 w-4" />
                </Button>
              </Magnet>
            )}
          </div>
        </form>
      </div>
    </div>,
    document.body
  )
}
