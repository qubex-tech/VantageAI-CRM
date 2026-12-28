'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'
import { Button } from '@/components/ui/button'

type SessionRow = {
  id: string
  mode: string
  playbookId: string
  status: string
  attemptNumber: number
  matter: { id: string; title: string }
}

function RehearsalHomeInner() {
  const searchParams = useSearchParams()
  const errorParam = searchParams.get('error')
  const [sessions, setSessions] = useState<SessionRow[]>([])
  const [loading, setLoading] = useState(true)
  const [unauthorized, setUnauthorized] = useState(false)

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/portal/immigration/sessions')
        if (res.status === 401) {
          setUnauthorized(true)
          return
        }
        const data = await res.json()
        if (res.ok) setSessions(data.sessions || [])
      } finally {
        setLoading(false)
      }
    })()
  }, [])

  if (unauthorized) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white/90 p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Sign in required</h1>
        <p className="mt-2 text-sm text-slate-600">
          Use the invite link from your law firm. This rehearsal portal is for represented clients
          only.
        </p>
        {errorParam ? (
          <p className="mt-3 text-sm text-amber-700">Invite error: {errorParam.replace(/_/g, ' ')}</p>
        ) : null}
        <Button asChild className="mt-4">
          <Link href="/portal/rehearsal/auth">Continue with invite</Link>
        </Button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your rehearsal rounds</h1>
        <p className="mt-1 text-sm text-slate-600">
          Your attorney assigned these practice interviews. Answer in your own words. If you do not
          remember, say so.
        </p>
      </div>

      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : sessions.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-8 text-center text-sm text-slate-600">
          No sessions yet. Ask your attorney to send an invite.
        </p>
      ) : (
        <ul className="space-y-3">
          {sessions.map((s) => (
            <li
              key={s.id}
              className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white/90 px-4 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <p className="font-medium">{s.matter.title}</p>
                <p className="text-xs text-slate-500">
                  {s.playbookId} · {s.mode} · attempt {s.attemptNumber} · {s.status}
                </p>
              </div>
              <div className="flex gap-2">
                {s.status === 'completed' ? (
                  <Button asChild variant="outline" size="sm">
                    <Link href={`/portal/rehearsal/${s.id}/feedback`}>View coaching</Link>
                  </Button>
                ) : (
                  <Button asChild size="sm">
                    <Link href={`/portal/rehearsal/${s.id}`}>
                      {s.status === 'in_progress' ? 'Continue' : 'Start'}
                    </Link>
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function RehearsalHomePage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
      <RehearsalHomeInner />
    </Suspense>
  )
}
