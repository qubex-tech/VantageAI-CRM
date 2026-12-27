'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { format } from 'date-fns'
import { Mic, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { PageIntro } from '@/components/layout/PageIntro'
import { AriaConsentDialog } from '@/components/aria/AriaConsentDialog'
import {
  ARIA_CONTINUE_STATUSES,
  createAriaSession,
  fetchAriaFeatures,
  fetchAriaSchedule,
  fetchAriaSessions,
  type AriaScheduleAppointment,
  type AriaWebSession,
} from '@/lib/aria/web-client'

function statusLabel(status: string) {
  return status.replace(/_/g, ' ')
}

export function AriaHome() {
  const router = useRouter()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [userId, setUserId] = useState<string | null>(null)
  const [appointments, setAppointments] = useState<AriaScheduleAppointment[]>([])
  const [sessions, setSessions] = useState<AriaWebSession[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState<AriaScheduleAppointment | null>(null)
  const [starting, setStarting] = useState(false)

  const load = useCallback(async () => {
    setError(null)
    try {
      const features = await fetchAriaFeatures()
      setEnabled(features.ariaScribeEnabled)
      setUserId(features.userId)
      if (!features.ariaScribeEnabled) {
        setAppointments([])
        setSessions([])
        return
      }
      const [schedule, drafts] = await Promise.all([fetchAriaSchedule(), fetchAriaSessions()])
      setAppointments(schedule.appointments)
      setSessions(drafts.sessions)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Aria')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const continueSessions = useMemo(
    () =>
      sessions.filter(
        (session) =>
          ARIA_CONTINUE_STATUSES.includes(session.status) &&
          (!userId || session.providerUserId === userId)
      ),
    [sessions, userId]
  )

  const startVisit = async () => {
    if (!pending) return
    setStarting(true)
    setError(null)
    try {
      const { session } = await createAriaSession({
        patientId: pending.patient.id,
        appointmentId: pending.id,
        mode: 'hybrid',
        consent: true,
      })
      router.push(`/aria/${session.id}?start=1&kind=ambient`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start session')
      setStarting(false)
      setPending(null)
    }
  }

  if (loading) {
    return <div className="px-4 py-10 text-sm text-vantage-stone sm:px-6">Loading Aria…</div>
  }

  if (enabled === false) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pb-24 pt-6 sm:px-6 md:pb-8">
        <h1 className="text-2xl font-semibold text-vantage-ink">Aria</h1>
        <p className="mt-2 text-sm text-vantage-stone">
          Aria is off for this practice. An admin can turn it on in Settings.
        </p>
        <Button asChild className="mt-4">
          <Link href="/settings">Open settings</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-24 sm:px-6 md:pb-8">
      <PageIntro
        description="Ambient and dictation notes. Review the draft before you sign."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => void load()}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button asChild size="sm">
              <Link href="/aria/dictation">
                <Mic className="h-4 w-4" />
                Dictation only
              </Link>
            </Button>
          </>
        }
      />

      {error ? <p className="mb-4 text-sm text-red-600">{error}</p> : null}

      {continueSessions.length > 0 ? (
        <section className="mb-8">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-vantage-stone">Continue</h2>
          <div className="space-y-2">
            {continueSessions.map((session) => (
              <Link
                key={session.id}
                href={`/aria/${session.id}`}
                className="flex items-center justify-between rounded-[12px] border border-vantage-border bg-white px-4 py-3 hover:bg-vantage-surface"
              >
                <div>
                  <p className="font-medium text-vantage-ink">{session.patient?.name || 'Patient'}</p>
                  <p className="text-xs capitalize text-vantage-stone">{statusLabel(session.status)}</p>
                </div>
                <span className="text-sm text-vantage-forest">Open</span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <section>
        <h2 className="mb-3 text-xs font-semibold uppercase tracking-wide text-vantage-stone">Today</h2>
        {appointments.length === 0 ? (
          <div className="rounded-[12px] border border-dashed border-vantage-border px-4 py-10 text-center">
            <p className="font-medium text-vantage-ink">No visits today</p>
            <p className="mt-1 text-sm text-vantage-stone">Start a dictation with Aria anytime.</p>
          </div>
        ) : (
          <div className="overflow-hidden rounded-[12px] border border-vantage-border bg-white">
            {appointments.map((appt) => (
              <div
                key={appt.id}
                className="flex items-center gap-3 border-b border-vantage-border px-4 py-3 last:border-b-0"
              >
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-vantage-forest">
                    {format(new Date(appt.startTime), 'h:mm a')}
                  </p>
                  <p className="truncate font-medium text-vantage-ink">{appt.patient.name}</p>
                  <p className="truncate text-sm text-vantage-stone">
                    {appt.visitType || appt.reason || 'Visit'}
                  </p>
                </div>
                <Button size="sm" onClick={() => setPending(appt)}>
                  Start
                </Button>
              </div>
            ))}
          </div>
        )}
      </section>

      <AriaConsentDialog
        open={Boolean(pending)}
        patientName={pending?.patient.name || 'this patient'}
        detail="Aria will listen during the visit and draft a SOAP note for your review."
        busy={starting}
        onCancel={() => {
          if (!starting) setPending(null)
        }}
        onConfirm={() => void startVisit()}
      />
    </div>
  )
}
