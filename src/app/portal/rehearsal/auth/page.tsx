'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

function RehearsalAuthInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const partyHint = searchParams.get('party') || ''
  const sessionId = searchParams.get('sessionId')
  const nextPath = searchParams.get('next')
  const roleplayNext = nextPath?.startsWith('/portal/roleplay') ? nextPath : null
  const [step, setStep] = useState<'request' | 'verify'>('request')
  const [fullName, setFullName] = useState(partyHint)
  const [otp, setOtp] = useState('')
  const [deliveryHint, setDeliveryHint] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const requestOtp = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/portal/immigration/auth/otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fullName: fullName.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to send code')
      setDeliveryHint(data.message || 'A code was sent to the email or phone on file.')
      setStep('verify')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send code')
    } finally {
      setLoading(false)
    }
  }

  const verify = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/portal/immigration/auth/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ otp: otp.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Invalid code')
      router.replace(roleplayNext || (sessionId ? `/portal/rehearsal/${sessionId}` : '/portal/rehearsal'))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid code')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white/90 p-6 shadow-sm">
      <h1 className="text-xl font-semibold">Client sign-in</h1>
      <p className="mt-1 text-sm text-slate-600">
        Firm invite required. Confirm your name. We will send a code to the email or phone on file.
      </p>

      {step === 'request' ? (
        <form onSubmit={requestOtp} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="fullName">Full legal name</Label>
            <Input
              id="fullName"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="As shown on your invite"
            />
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <Button type="submit" disabled={loading || !fullName.trim()}>
            {loading ? 'Sending…' : 'Send code'}
          </Button>
        </form>
      ) : (
        <form onSubmit={verify} className="mt-6 space-y-4">
          {deliveryHint ? (
            <p className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              {deliveryHint}
            </p>
          ) : null}
          <div className="space-y-2">
            <Label htmlFor="otp">One-time code</Label>
            <Input
              id="otp"
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
            />
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep('request')}>
              Back
            </Button>
            <Button type="submit" disabled={loading || !otp.trim()}>
              {loading ? 'Verifying…' : 'Continue'}
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}

export default function RehearsalAuthPage() {
  return (
    <Suspense fallback={<p className="text-sm text-slate-500">Loading…</p>}>
      <RehearsalAuthInner />
    </Suspense>
  )
}
