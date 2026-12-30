'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Plus, RefreshCw, Scale } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageIntro } from '@/components/layout/PageIntro'
import { ImmigrationCreateMatterDialog } from '@/components/immigration/ImmigrationCreateMatterDialog'

type MatterRow = {
  id: string
  title: string
  caseType: string
  status: string
  officerStyle: string
  updatedAt: string
  parties: Array<{ id: string; role: string; fullName: string }>
  sessions: Array<{ id: string; status: string; mode: string; attemptNumber: number }>
  factSheet: { id: string; confirmedAt: string | null } | null
}

export function ImmigrationHome() {
  const [matters, setMatters] = useState<MatterRow[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [createOpen, setCreateOpen] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch('/api/immigration/matters')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load matters')
      setMatters(data.matters || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load matters')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <PageIntro
        description="Firm-supervised interview rehearsal for represented immigration clients. Practice coaches process only — never legal advice."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/roleplay/trial">Voice trial</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/roleplay">Scenarios</Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href="/roleplay/demo">Screen demo</Link>
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              New matter
            </Button>
          </>
        }
      />

      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-vantage-surface border border-vantage-border">
          <Scale className="h-5 w-5 text-vantage-ink" />
        </div>
        <div>
          <h1 className="text-xl font-semibold text-vantage-ink">Interview Rehearsal</h1>
          <p className="text-sm text-vantage-stone">Marriage adjustment · Stokes · (N-400 / I-751 next)</p>
        </div>
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {loading ? (
        <p className="text-sm text-vantage-stone">Loading matters…</p>
      ) : matters.length === 0 ? (
        <div className="rounded-xl border border-dashed border-vantage-border bg-vantage-surface/50 px-6 py-12 text-center">
          <p className="text-sm text-vantage-stone mb-4">
            No immigration matters yet. Create a matter, confirm the fact sheet, then assign a rehearsal
            sequence.
          </p>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Create first matter
          </Button>
        </div>
      ) : (
        <ul className="divide-y divide-vantage-border rounded-xl border border-vantage-border bg-white">
          {matters.map((m) => (
            <li key={m.id}>
              <Link
                href={`/immigration/${m.id}`}
                className="flex flex-col gap-1 px-4 py-4 hover:bg-vantage-surface/60 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium text-vantage-ink">{m.title}</p>
                  <p className="text-xs text-vantage-stone">
                    {m.caseType.replace(/_/g, ' ')} · {m.parties.map((p) => p.fullName).join(', ')} ·{' '}
                    {m.sessions.length} session{m.sessions.length === 1 ? '' : 's'}
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <span className="rounded-full border border-vantage-border px-2 py-0.5 capitalize">
                    {m.status}
                  </span>
                  {m.factSheet?.confirmedAt ? (
                    <span className="text-green-700">Fact sheet confirmed</span>
                  ) : (
                    <span className="text-amber-700">Fact sheet pending</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ImmigrationCreateMatterDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={() => {
          setCreateOpen(false)
          void load()
        }}
      />
    </div>
  )
}
