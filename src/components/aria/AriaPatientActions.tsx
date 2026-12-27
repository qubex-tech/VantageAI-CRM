'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Mic } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AriaConsentDialog } from '@/components/aria/AriaConsentDialog'
import { createAriaSession, fetchAriaFeatures } from '@/lib/aria/web-client'

type StartKind = 'visit' | 'dictation' | 'ring'

export function AriaPatientActions({
  patientId,
  patientName,
}: {
  patientId: string
  patientName: string
}) {
  const router = useRouter()
  const [enabled, setEnabled] = useState(false)
  const [pending, setPending] = useState<StartKind | null>(null)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void fetchAriaFeatures()
      .then((features) => setEnabled(features.ariaScribeEnabled))
      .catch(() => setEnabled(false))
  }, [])

  if (!enabled) return null

  const start = async () => {
    if (!pending) return
    setStarting(true)
    setError(null)
    try {
      const { session } = await createAriaSession({
        patientId,
        mode: pending === 'dictation' ? 'dictation' : 'hybrid',
        consent: true,
      })
      if (pending === 'ring') {
        router.push(`/aria/${session.id}?capture=ring`)
        return
      }
      const kind = pending === 'dictation' ? 'dictation' : 'ambient'
      router.push(`/aria/${session.id}?start=1&kind=${kind}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start Aria')
      setStarting(false)
      setPending(null)
    }
  }

  const detail =
    pending === 'ring'
      ? 'This visit will wait for Index ring dictation. The ring itself stays connected through the phone.'
      : pending === 'dictation'
        ? 'Aria will record your dictation and draft a note for review.'
        : 'Aria will listen during the visit and draft a SOAP note for your review.'

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-4 py-3 md:px-6">
      <Button size="sm" onClick={() => setPending('visit')}>
        <Mic className="h-4 w-4" />
        Start visit
      </Button>
      <Button size="sm" variant="outline" onClick={() => setPending('dictation')}>
        Dictation
      </Button>
      <Button size="sm" variant="outline" onClick={() => setPending('ring')}>
        Index ring
      </Button>
      {error ? <p className="w-full text-sm text-red-600">{error}</p> : null}
      <AriaConsentDialog
        open={Boolean(pending)}
        patientName={patientName}
        detail={detail}
        busy={starting}
        onCancel={() => {
          if (!starting) setPending(null)
        }}
        onConfirm={() => void start()}
      />
    </div>
  )
}
