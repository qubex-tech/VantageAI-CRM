'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import type { ClientFeedback } from '@/lib/immigration/types'

export default function RehearsalFeedbackPage() {
  const params = useParams<{ sessionId: string }>()
  const [feedback, setFeedback] = useState<ClientFeedback | null>(null)
  const [meta, setMeta] = useState<{ mode: string; playbookId: string; attemptNumber: number } | null>(
    null
  )
  const [error, setError] = useState('')

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch(`/api/portal/immigration/sessions/${params.sessionId}/feedback`)
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Failed to load feedback')
        setFeedback(data.clientFeedback)
        setMeta({
          mode: data.session.mode,
          playbookId: data.session.playbookId,
          attemptNumber: data.session.attemptNumber,
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to load feedback')
      }
    })()
  }, [params.sessionId])

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-6 shadow-sm">
      <div>
        <h1 className="text-xl font-semibold">Process coaching</h1>
        {meta ? (
          <p className="text-xs text-slate-500">
            {meta.playbookId} · {meta.mode} · attempt {meta.attemptNumber}
          </p>
        ) : null}
      </div>

      {error ? <p className="text-sm text-red-600">{error}</p> : null}

      {feedback ? (
        <>
          <p className="text-sm text-slate-600">{feedback.disclaimer}</p>
          <Section title="Pacing" items={feedback.pacingNotes} />
          <Section title="Clarity & directness" items={feedback.clarityNotes} />
          <Section title="Filler words" items={feedback.fillerWordHints} />
          <Section title="Process reminders" items={feedback.processReminders} />
          <Section
            title="Questions to review with your attorney"
            items={feedback.questionsToReview}
          />
        </>
      ) : !error ? (
        <p className="text-sm text-slate-500">Coaching summary will appear after you finish a round.</p>
      ) : null}

      <Button asChild variant="outline">
        <Link href="/portal/rehearsal">Back to sessions</Link>
      </Button>
    </div>
  )
}

function Section({ title, items }: { title: string; items: string[] }) {
  if (!items?.length) return null
  return (
    <div>
      <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm text-slate-700">
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  )
}
