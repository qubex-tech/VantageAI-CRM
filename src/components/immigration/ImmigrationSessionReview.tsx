'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PageIntro } from '@/components/layout/PageIntro'
import type {
  AttorneyReview,
  ClientFeedback,
  StokesComparePayload,
  TranscriptTurn,
} from '@/lib/immigration/types'

type SessionPayload = {
  session: {
    id: string
    matterId: string
    playbookId: string
    mode: string
    status: string
    attemptNumber: number
    disposition: string | null
    recordingUrl: string | null
    transcript: string | null
    transcriptJson: TranscriptTurn[] | null
    attorneyReview: AttorneyReview | null
    clientFeedback: ClientFeedback | null
    party: { fullName: string; role: string }
    matter: { title: string }
    flags: Array<{ id: string; type: string; severity: string; message: string; resolved: boolean }>
  }
  stokesCompare: StokesComparePayload | null
}

export function ImmigrationSessionReview({ sessionId }: { sessionId: string }) {
  const [data, setData] = useState<SessionPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch(`/api/immigration/sessions/${sessionId}`)
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to load session')
      setData(json)
      const existingNotes = (json.session?.attorneyReview as AttorneyReview | null)?.attorneyNotes
      if (existingNotes) setNotes(existingNotes)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load session')
    } finally {
      setLoading(false)
    }
  }, [sessionId])

  useEffect(() => {
    void load()
  }, [load])

  const turns = useMemo(() => {
    const list = (data?.session.transcriptJson as TranscriptTurn[] | null) || []
    if (!query.trim()) return list
    const q = query.toLowerCase()
    return list.filter((t) => t.text.toLowerCase().includes(q))
  }, [data, query])

  const setDisposition = async (disposition: 'assign_another' | 'mark_ready' | 'schedule_live_prep') => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/immigration/sessions/${sessionId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ disposition, attorneyNotes: notes || null }),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json.error || 'Failed to update')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update')
    } finally {
      setBusy(false)
    }
  }

  const exportTranscript = () => {
    const text = data?.session.transcript || turns.map((t) => `${t.speaker}: ${t.text}`).join('\n')
    const blob = new Blob([text], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `rehearsal-${sessionId}.txt`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (loading) return <p className="px-4 text-sm text-vantage-stone">Loading review…</p>
  if (!data) {
    return (
      <div className="px-4">
        <p className="text-sm text-red-600">{error || 'Session not found'}</p>
        <Link href="/immigration" className="text-sm underline">
          Back
        </Link>
      </div>
    )
  }

  const { session, stokesCompare } = data
  const review = session.attorneyReview

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16">
      <PageIntro
        description={
          <Link
            href={`/immigration/${session.matterId}`}
            className="inline-flex items-center gap-1 text-sm text-vantage-stone hover:text-vantage-ink"
          >
            <ArrowLeft className="h-4 w-4" />
            {session.matter.title}
          </Link>
        }
        actions={
          <Button variant="outline" size="sm" onClick={exportTranscript}>
            Export transcript
          </Button>
        }
      />

      <div className="mb-4">
        <h1 className="text-xl font-semibold text-vantage-ink">
          Review · {session.party.fullName}
        </h1>
        <p className="text-sm text-vantage-stone">
          {session.playbookId} · {session.mode} · attempt {session.attemptNumber} · {session.status}
          {session.disposition ? ` · disposition: ${session.disposition}` : ''}
        </p>
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        {/* Left: audio + transcript */}
        <section className="rounded-xl border border-vantage-border bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold">Transcript</h2>
          {session.recordingUrl ? (
            <audio controls className="mb-3 w-full" src={session.recordingUrl}>
              <track kind="captions" />
            </audio>
          ) : (
            <p className="mb-3 text-xs text-vantage-stone">
              No recording URL (mock voice sessions use transcript only).
            </p>
          )}
          <div className="relative mb-3">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-vantage-stone" />
            <Input
              className="pl-8"
              placeholder="Search transcript…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="max-h-[520px] space-y-3 overflow-y-auto text-sm">
            {turns.map((t, i) => (
              <div key={`${t.atMs}-${i}`} className="border-b border-vantage-border/50 pb-2">
                <div className="mb-0.5 flex items-center justify-between text-xs text-vantage-stone">
                  <span className="capitalize font-medium">{t.speaker}</span>
                  <span>{Math.floor(t.atMs / 1000)}s</span>
                </div>
                <p className="text-vantage-ink">{t.text}</p>
              </div>
            ))}
            {turns.length === 0 ? (
              <p className="text-vantage-stone">No transcript yet — client has not completed this round.</p>
            ) : null}
          </div>
        </section>

        {/* Right: attorney rubric */}
        <section className="rounded-xl border border-vantage-border bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold">Attorney scorecard</h2>
          {review ? (
            <>
              <p className="mb-2 text-sm text-vantage-ink">{review.readinessSummary}</p>
              {review.readinessScore != null ? (
                <p className="mb-4 text-xs text-vantage-stone">
                  Readiness score: {review.readinessScore}/100 (process consistency — not an approval
                  prediction)
                </p>
              ) : null}
              <div className="mb-4 space-y-2">
                {review.rubric.map((area) => (
                  <details key={area.id} className="rounded-lg border border-vantage-border px-3 py-2">
                    <summary className="cursor-pointer text-sm font-medium">
                      {area.label}
                      {area.score != null ? ` · ${area.score}` : ''}
                    </summary>
                    <p className="mt-2 text-xs text-vantage-stone">{area.summary}</p>
                    {area.details.length ? (
                      <ul className="mt-1 list-disc pl-4 text-xs text-vantage-ink">
                        {area.details.map((d) => (
                          <li key={d}>{d}</li>
                        ))}
                      </ul>
                    ) : null}
                  </details>
                ))}
              </div>
              {review.factSheetMismatches.length ? (
                <div className="mb-3">
                  <h3 className="text-xs font-semibold uppercase text-amber-800">Fact-sheet mismatches</h3>
                  <ul className="mt-1 space-y-1 text-xs">
                    {review.factSheetMismatches.map((m, i) => (
                      <li key={i}>
                        <strong>{m.field}</strong>: expected “{m.expected}”, said “{m.said}”
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
              {review.adverseFactFlags.length || session.flags.some((f) => f.type === 'adverse_fact') ? (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                  <strong>Adverse-fact flags — attorney review required</strong>
                  <ul className="mt-1 list-disc pl-4">
                    {review.adverseFactFlags.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                    {session.flags
                      .filter((f) => f.type === 'adverse_fact')
                      .map((f) => (
                        <li key={f.id}>{f.message}</li>
                      ))}
                  </ul>
                </div>
              ) : null}
            </>
          ) : (
            <p className="mb-4 text-sm text-vantage-stone">
              Scorecard available after the client completes the round.
            </p>
          )}

          {session.clientFeedback ? (
            <details className="mb-4 rounded-lg border border-vantage-border px-3 py-2">
              <summary className="cursor-pointer text-xs font-medium">
                Client-visible coaching (reference)
              </summary>
              <p className="mt-2 text-xs text-vantage-stone">{session.clientFeedback.disclaimer}</p>
              <ul className="mt-1 list-disc pl-4 text-xs">
                {[
                  ...session.clientFeedback.pacingNotes,
                  ...session.clientFeedback.clarityNotes,
                  ...session.clientFeedback.processReminders,
                ].map((n) => (
                  <li key={n}>{n}</li>
                ))}
              </ul>
            </details>
          ) : null}

          {stokesCompare ? (
            <div className="mb-4">
              <h3 className="mb-2 text-xs font-semibold uppercase text-vantage-stone">
                Stokes comparison snapshot
              </h3>
              <p className="text-xs text-vantage-stone">
                {stokesCompare.pairs.filter((p) => p.aligned === false).length} potential misalignments
                — open the matter page for the full table.
              </p>
            </div>
          ) : null}

          <label className="mb-2 block text-xs font-medium text-vantage-stone">Attorney notes</label>
          <textarea
            className="mb-3 min-h-[80px] w-full rounded-md border border-vantage-border px-3 py-2 text-sm"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Internal notes for the file…"
          />

          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void setDisposition('assign_another')}
            >
              Assign another round
            </Button>
            <Button size="sm" disabled={busy} onClick={() => void setDisposition('mark_ready')}>
              Mark ready
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busy}
              onClick={() => void setDisposition('schedule_live_prep')}
            >
              Schedule live prep
            </Button>
          </div>
        </section>
      </div>
    </div>
  )
}
