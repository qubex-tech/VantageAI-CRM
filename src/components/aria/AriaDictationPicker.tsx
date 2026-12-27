'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { AriaConsentDialog } from '@/components/aria/AriaConsentDialog'
import { createAriaSession, fetchAriaFeatures, searchAriaPatients } from '@/lib/aria/web-client'

type PatientHit = { id: string; name: string; primaryPhone: string | null }

export function AriaDictationPicker() {
  const router = useRouter()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<PatientHit[]>([])
  const [searching, setSearching] = useState(false)
  const [pending, setPending] = useState<PatientHit | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void fetchAriaFeatures()
      .then((features) => setEnabled(features.ariaScribeEnabled))
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load Aria'))
  }, [])

  useEffect(() => {
    const q = query.trim()
    if (q.length < 2) {
      setResults([])
      return
    }
    const handle = setTimeout(() => {
      setSearching(true)
      void searchAriaPatients(q)
        .then(setResults)
        .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Search failed'))
        .finally(() => setSearching(false))
    }, 250)
    return () => clearTimeout(handle)
  }, [query])

  const start = async () => {
    if (!pending) return
    setStarting(true)
    setError(null)
    try {
      const { session } = await createAriaSession({
        patientId: pending.id,
        mode: 'dictation',
        consent: true,
      })
      router.push(`/aria/${session.id}?start=1&kind=dictation`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start dictation')
      setStarting(false)
      setPending(null)
    }
  }

  if (enabled === false) {
    return (
      <div className="mx-auto max-w-xl px-4 py-8">
        <p className="text-sm text-vantage-stone">Aria is off for this practice.</p>
        <Button asChild className="mt-4" variant="outline">
          <Link href="/settings">Open settings</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-xl px-4 pb-24 pt-6 sm:px-6 md:pb-8">
      <Link href="/aria" className="text-sm text-vantage-forest hover:underline">
        Back to Aria
      </Link>
      <h1 className="mt-3 text-2xl font-semibold text-vantage-ink">Dictation only</h1>
      <p className="mt-1 text-sm text-vantage-stone">Search for a patient, then dictate the note.</p>

      <Input
        className="mt-4"
        placeholder="Search patients"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        autoFocus
      />

      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
      {searching ? <p className="mt-3 text-sm text-vantage-stone">Searching…</p> : null}

      <div className="mt-4 overflow-hidden rounded-[12px] border border-vantage-border bg-white">
        {query.trim().length < 2 ? (
          <p className="px-4 py-6 text-sm text-vantage-stone">Type at least 2 characters to search.</p>
        ) : results.length === 0 && !searching ? (
          <p className="px-4 py-6 text-sm text-vantage-stone">No patients found.</p>
        ) : (
          results.map((patient) => (
            <button
              key={patient.id}
              type="button"
              className="flex w-full items-center justify-between border-b border-vantage-border px-4 py-3 text-left last:border-b-0 hover:bg-vantage-surface"
              onClick={() => setPending(patient)}
            >
              <span>
                <span className="block font-medium text-vantage-ink">{patient.name}</span>
                {patient.primaryPhone ? (
                  <span className="block text-sm text-vantage-stone">{patient.primaryPhone}</span>
                ) : null}
              </span>
              <span className="text-sm text-vantage-forest">Select</span>
            </button>
          ))
        )}
      </div>

      <AriaConsentDialog
        open={Boolean(pending)}
        patientName={pending?.name || 'this patient'}
        detail="Aria will record your dictation and draft a note for review."
        busy={starting}
        onCancel={() => {
          if (!starting) setPending(null)
        }}
        onConfirm={() => void start()}
      />
    </div>
  )
}
