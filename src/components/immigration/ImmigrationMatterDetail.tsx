'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, Copy, Link2, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageIntro } from '@/components/layout/PageIntro'
import type { StokesComparePayload } from '@/lib/immigration/types'

type Party = {
  id: string
  role: string
  fullName: string
  email: string | null
  phone: string | null
}

type Session = {
  id: string
  playbookId: string
  mode: string
  status: string
  attemptNumber: number
  disposition: string | null
  endedAt: string | null
  party: Party
  flags: Array<{ id: string; type: string; message: string }>
}

type Matter = {
  id: string
  title: string
  caseType: string
  status: string
  officerStyle: string
  interviewOffice: string | null
  notes: string | null
  parties: Party[]
  factSheet: {
    id: string
    confirmedAt: string | null
    data: Record<string, unknown>
  } | null
  sessions: Session[]
}

export function ImmigrationMatterDetail({ matterId }: { matterId: string }) {
  const [matter, setMatter] = useState<Matter | null>(null)
  const [stokesCompare, setStokesCompare] = useState<StokesComparePayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [inviteUrl, setInviteUrl] = useState<string | null>(null)

  const load = useCallback(async () => {
    setError(null)
    try {
      const res = await fetch(`/api/immigration/matters/${matterId}`)
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to load matter')
      setMatter(data.matter)
      setStokesCompare(data.stokesCompare || null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load matter')
    } finally {
      setLoading(false)
    }
  }, [matterId])

  useEffect(() => {
    void load()
  }, [load])

  const assignSequence = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/immigration/matters/${matterId}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voiceProvider: 'mock' }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to assign sessions')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign sessions')
    } finally {
      setBusy(false)
    }
  }

  const inviteClient = async (sessionId: string) => {
    setBusy(true)
    setError(null)
    setInviteUrl(null)
    try {
      const res = await fetch(`/api/immigration/sessions/${sessionId}/invite`, {
        method: 'POST',
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to create invite')
      setInviteUrl(data.inviteUrl)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invite')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <p className="px-4 text-sm text-vantage-stone">Loading matter…</p>
  }
  if (!matter) {
    return (
      <div className="px-4">
        <p className="text-sm text-red-600">{error || 'Matter not found'}</p>
        <Link href="/immigration" className="text-sm text-vantage-ink underline">
          Back to matters
        </Link>
      </div>
    )
  }

  const fs = matter.factSheet?.data || {}

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16">
      <PageIntro
        description={
          <Link
            href="/immigration"
            className="inline-flex items-center gap-1 text-sm text-vantage-stone hover:text-vantage-ink"
          >
            <ArrowLeft className="h-4 w-4" />
            All matters
          </Link>
        }
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Refresh
            </Button>
            <Button size="sm" onClick={() => void assignSequence()} disabled={busy}>
              Assign rehearsal sequence
            </Button>
          </>
        }
      />

      <div className="mb-6">
        <h1 className="text-xl font-semibold text-vantage-ink">{matter.title}</h1>
        <p className="text-sm text-vantage-stone">
          {matter.caseType.replace(/_/g, ' ')} · {matter.officerStyle} officer · status{' '}
          <span className="capitalize">{matter.status}</span>
        </p>
      </div>

      {error ? (
        <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {inviteUrl ? (
        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-vantage-border bg-vantage-surface px-4 py-3 text-sm">
          <Link2 className="h-4 w-4 shrink-0" />
          <span className="break-all font-mono text-xs">{inviteUrl}</span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void navigator.clipboard.writeText(inviteUrl)}
          >
            <Copy className="mr-1 h-3 w-3" />
            Copy
          </Button>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-vantage-border bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-vantage-ink">Staff-confirmed fact sheet</h2>
          {matter.factSheet?.confirmedAt ? (
            <p className="mb-3 text-xs text-green-700">Confirmed</p>
          ) : (
            <p className="mb-3 text-xs text-amber-700">Not confirmed — confirm before assigning</p>
          )}
          <dl className="space-y-2 text-sm">
            {(
              [
                ['Applicant', fs.applicantFullName],
                ['Spouse', fs.spouseFullName],
                ['How met', fs.howMet],
                [
                  'Wedding',
                  [fs.weddingDate, fs.weddingLocation].filter(Boolean).join(' · '),
                ],
                ['Address', fs.currentAddress],
                ['Applicant employer', fs.applicantEmployer],
                ['Spouse employer', fs.spouseEmployer],
              ] as Array<[string, unknown]>
            ).map(([label, value]) => (
              <div key={label} className="grid grid-cols-[140px_1fr] gap-2">
                <dt className="text-vantage-stone">{label}</dt>
                <dd className="text-vantage-ink">
                  {typeof value === 'string' && value ? value : '—'}
                </dd>
              </div>
            ))}
          </dl>
          <div className="mt-4">
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-vantage-stone">
              Parties
            </h3>
            <ul className="space-y-1 text-sm">
              {matter.parties.map((p) => (
                <li key={p.id}>
                  <span className="capitalize text-vantage-stone">{p.role}:</span> {p.fullName}
                  {p.email ? ` · ${p.email}` : ''}
                  {p.phone ? ` · ${p.phone}` : ''}
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="rounded-xl border border-vantage-border bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-vantage-ink">Attempt history</h2>
          {matter.sessions.length === 0 ? (
            <p className="text-sm text-vantage-stone">
              No rounds yet. Assign the default sequence (Practice → Exam → Stokes solos).
            </p>
          ) : (
            <ul className="space-y-2">
              {matter.sessions.map((s) => (
                <li
                  key={s.id}
                  className="flex flex-col gap-2 rounded-lg border border-vantage-border px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <Link
                      href={`/immigration/sessions/${s.id}`}
                      className="text-sm font-medium text-vantage-ink hover:underline"
                    >
                      {s.playbookId} · {s.mode} · attempt {s.attemptNumber}
                    </Link>
                    <p className="text-xs text-vantage-stone">
                      {s.party.fullName} ({s.party.role}) · {s.status}
                      {s.flags.length ? ` · ${s.flags.length} flag(s)` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {['scheduled', 'consent_pending'].includes(s.status) ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void inviteClient(s.id)}
                      >
                        Invite client
                      </Button>
                    ) : null}
                    <Button size="sm" variant="ghost" asChild>
                      <Link href={`/immigration/sessions/${s.id}`}>Review</Link>
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {stokesCompare ? (
        <section className="mt-6 rounded-xl border border-vantage-border bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-vantage-ink">Stokes side-by-side</h2>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-vantage-border text-xs text-vantage-stone">
                  <th className="py-2 pr-3 font-medium">Question</th>
                  <th className="py-2 pr-3 font-medium">Applicant</th>
                  <th className="py-2 pr-3 font-medium">Spouse</th>
                  <th className="py-2 font-medium">Aligned</th>
                </tr>
              </thead>
              <tbody>
                {stokesCompare.pairs.map((pair) => (
                  <tr key={pair.questionId} className="border-b border-vantage-border/60 align-top">
                    <td className="py-2 pr-3 text-vantage-stone">{pair.prompt}</td>
                    <td className="py-2 pr-3">{pair.leftAnswer || '—'}</td>
                    <td className="py-2 pr-3">{pair.rightAnswer || '—'}</td>
                    <td className="py-2">
                      {pair.aligned == null ? '—' : pair.aligned ? 'Yes' : 'Review'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  )
}
