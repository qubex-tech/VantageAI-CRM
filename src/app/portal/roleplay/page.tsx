'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'

type Round = { id: string; title: string; status: string; mode: string; attempt: number }

export default function RoleplayPortalHome() {
  const [rounds, setRounds] = useState<Round[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    void fetch('/api/portal/roleplay/sessions')
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Sign in with the invite from your firm.')
        setRounds(data.sessions || [])
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not load rounds'))
  }, [])

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-2xl flex-col gap-6 px-5 py-10">
      <h1 className="text-3xl font-semibold tracking-tight">Your practice rounds</h1>
      {error ? <p className="text-[#9A3412]">{error}</p> : null}
      <ul className="flex flex-col gap-3">
        {rounds.map((round) => (
          <li key={round.id} className="rounded-2xl bg-white px-5 py-4">
            <p className="text-lg font-semibold">{round.title}</p>
            <p className="text-sm text-vantage-stone">
              {round.mode} · attempt {round.attempt} · {round.status}
            </p>
            <Link
              className="mt-3 inline-flex min-h-[44px] items-center font-semibold text-vantage-forest"
              href={round.status === 'judged' ? `/portal/roleplay/${round.id}/debrief` : `/portal/roleplay/${round.id}`}
            >
              {round.status === 'judged' ? 'See how it went' : 'Start'}
            </Link>
          </li>
        ))}
      </ul>
    </main>
  )
}
