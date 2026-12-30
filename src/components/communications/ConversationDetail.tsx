"use client"

import { useEffect, useState } from 'react'
import { MessageTimeline } from './MessageTimeline'
import { Composer } from './Composer'
import { NewMessagePanel } from './NewMessagePanel'
import { Button } from '@/components/ui/button'
import type { Conversation, Message } from './types'

export function ConversationDetail({
  conversation,
  messages,
  loading,
  onSendMessage,
  onAssignClick,
  onStartConversation,
  sending,
}: {
  conversation: Conversation | null
  messages: Message[]
  loading: boolean
  onSendMessage: (payload: { body: string; channel: string; subject?: string }) => Promise<boolean>
  onAssignClick: () => void
  onStartConversation: (payload: { patientId: string; channel: string; body: string; subject?: string }) => Promise<void>
  sending: boolean
}) {
  const [composerValue, setComposerValue] = useState('')

  useEffect(() => {
    setComposerValue('')
  }, [conversation?.id])

  useEffect(() => {
    const handleDraftApply = (event: Event) => {
      const customEvent = event as CustomEvent | null
      const detail = customEvent?.detail as { conversationId?: string; text?: string } | undefined
      if (!detail?.text) return
      if (detail.conversationId && detail.conversationId !== conversation?.id) return
      setComposerValue(detail.text)
    }

    window.addEventListener('draft-reply-apply', handleDraftApply)
    return () => window.removeEventListener('draft-reply-apply', handleDraftApply)
  }, [conversation?.id])

  if (!conversation && !loading) {
    return (
      <section className="flex w-full min-w-0 flex-1 items-center justify-center px-4 py-8">
        <NewMessagePanel onStart={onStartConversation} loading={sending} />
      </section>
    )
  }

  return (
    <section className="flex flex-1 flex-col w-full">
      <header className="hidden md:block border-b border-slate-200 px-4 md:px-8 py-4 md:py-5">
        {loading || !conversation ? (
          <div className="space-y-2">
            <div className="h-4 w-40 rounded bg-slate-100 animate-pulse" />
            <div className="h-3 w-28 rounded bg-slate-100 animate-pulse" />
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="text-lg font-semibold text-slate-900">
                {conversation.patientName}
              </div>
              <div className="text-xs text-slate-500">
                {conversation.status} · {conversation.channel.toUpperCase()}
              </div>
              {(conversation.patientEmail || conversation.patientPhone) && (
                <div className="mt-1 text-xs text-slate-400">
                  {conversation.patientEmail || 'No email'} · {conversation.patientPhone || 'No phone'}
                </div>
              )}
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={onAssignClick}
                className="rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-500 hover:text-slate-700"
              >
                {conversation.assignee ? `Assigned to ${conversation.assignee}` : 'Assign'}
              </button>
              <Button size="sm">Resolve</Button>
            </div>
          </div>
        )}
      </header>

      {/* Mobile-only conversation info bar */}
      {conversation && (
        <div className="md:hidden border-b border-slate-200 px-4 py-2 bg-slate-50">
          <div className="flex items-center justify-between">
            <div className="text-xs text-slate-500">
              {conversation.status} · {conversation.channel.toUpperCase()}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={onAssignClick}
                className="text-xs text-slate-500 hover:text-slate-700"
              >
                {conversation.assignee ? conversation.assignee : 'Assign'}
              </button>
              <Button size="sm" className="h-7 text-xs">Resolve</Button>
            </div>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 md:px-8 py-4 md:py-6">
        <MessageTimeline messages={messages} loading={loading} />
      </div>

      <div className="border-t border-slate-200 px-4 md:px-8 py-3 md:py-4 pb-4 md:pb-4">
        <Composer
          onSend={onSendMessage}
          disabled={sending}
          defaultChannel={conversation?.channel}
          value={composerValue}
          onValueChange={setComposerValue}
        />
      </div>
    </section>
  )
}
