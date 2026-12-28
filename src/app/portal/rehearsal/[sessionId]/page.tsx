'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import type { ClientFeedback, TranscriptTurn } from '@/lib/immigration/types'

type StartPayload = {
  session: {
    id: string
    mode: string
    playbookId: string
    voiceProvider: string
    status: string
  }
  turns: TranscriptTurn[]
  officerReply: string
  disclosure: string
  retell: { accessToken: string; publicKey: string; agentId: string } | null
}

export default function RehearsalSessionPage() {
  const params = useParams<{ sessionId: string }>()
  const router = useRouter()
  const sessionId = params.sessionId

  const [phase, setPhase] = useState<'gate' | 'live' | 'done' | 'paused'>('gate')
  const [consent, setConsent] = useState(false)
  const [language, setLanguage] = useState('en')
  const [micOk, setMicOk] = useState<boolean | null>(null)
  const [disclosure, setDisclosure] = useState('')
  const [mode, setMode] = useState<'practice' | 'exam'>('practice')
  const [turns, setTurns] = useState<TranscriptTurn[]>([])
  const [utterance, setUtterance] = useState('')
  const [listening, setListening] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [coachHint, setCoachHint] = useState<string | null>(null)
  const [clientFeedback, setClientFeedback] = useState<ClientFeedback | null>(null)
  const [voiceProvider, setVoiceProvider] = useState('mock')
  const recognitionRef = useRef<{ stop: () => void } | null>(null)
  const startedAtRef = useRef<number>(Date.now())

  const checkMic = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((t) => t.stop())
      setMicOk(true)
    } catch {
      setMicOk(false)
    }
  }, [])

  useEffect(() => {
    void checkMic()
  }, [checkMic])

  const start = async () => {
    setBusy(true)
    setError('')
    try {
      const res = await fetch(`/api/portal/immigration/sessions/${sessionId}/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ consent: true, language }),
      })
      const data = (await res.json()) as StartPayload & { error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not start')
      setDisclosure(data.disclosure)
      setMode(data.session.mode as 'practice' | 'exam')
      setTurns(data.turns || [])
      setVoiceProvider(data.session.voiceProvider)
      startedAtRef.current = Date.now()
      setPhase('live')
      // Speak opening via browser TTS when using mock harness
      if (data.session.voiceProvider === 'mock' && data.officerReply) {
        speak(data.officerReply)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start')
    } finally {
      setBusy(false)
    }
  }

  const speak = (text: string) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(text)
    u.lang = language === 'es' ? 'es-US' : 'en-US'
    window.speechSynthesis.speak(u)
  }

  const sendTurn = async (text: string) => {
    const trimmed = text.trim()
    if (!trimmed || busy) return
    setBusy(true)
    setError('')
    setCoachHint(null)
    try {
      const res = await fetch(`/api/portal/immigration/sessions/${sessionId}/turn`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          utterance: trimmed,
          atMs: Date.now() - startedAtRef.current,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to process answer')
      setTurns(data.turns || [])
      setUtterance('')
      if (data.coachReply) setCoachHint(data.coachReply)
      if (data.officerReply && voiceProvider === 'mock') speak(data.officerReply)
      if (data.pausedForAttorney) {
        setPhase('paused')
        return
      }
      if (data.done) {
        setClientFeedback(data.clientFeedback || null)
        setPhase('done')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to process answer')
    } finally {
      setBusy(false)
    }
  }

  const startListening = () => {
    type Recog = {
      lang: string
      interimResults: boolean
      onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
      onerror: (() => void) | null
      onend: (() => void) | null
      start: () => void
      stop: () => void
    }
    const Win = window as unknown as {
      SpeechRecognition?: new () => Recog
      webkitSpeechRecognition?: new () => Recog
    }
    const SR = Win.SpeechRecognition || Win.webkitSpeechRecognition
    if (!SR) {
      setError('Speech recognition is not available in this browser. Type your answer instead.')
      return
    }
    const recognition = new SR()
    recognition.lang = language === 'es' ? 'es-US' : 'en-US'
    recognition.interimResults = false
    recognition.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript || ''
      setUtterance(text)
      void sendTurn(text)
    }
    recognition.onerror = () => setListening(false)
    recognition.onend = () => setListening(false)
    recognitionRef.current = recognition
    setListening(true)
    recognition.start()
  }

  if (phase === 'gate') {
    return (
      <div className="space-y-6 rounded-2xl border border-slate-200 bg-white/90 p-6 shadow-sm">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Before you begin</h1>
          <p className="mt-2 text-sm text-slate-600">
            This is a practice interview with your law firm’s rehearsal agent. It is not USCIS, not
            legal advice, and does not predict your case outcome. The session may be recorded for
            your attorney to review.
          </p>
        </div>

        <div className="space-y-3 text-sm">
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-1"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
            />
            <span>
              I understand this is practice only, and I consent to recording so my attorney can
              review.
            </span>
          </label>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">Language</label>
            <select
              className="w-full rounded-md border border-slate-200 px-3 py-2"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
            >
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>
          </div>
          <p className="text-xs text-slate-500">
            Microphone:{' '}
            {micOk == null ? 'Checking…' : micOk ? 'Ready' : 'Blocked — you can still type answers'}
          </p>
          {!micOk && micOk !== null ? (
            <Button type="button" variant="outline" size="sm" onClick={() => void checkMic()}>
              Retry mic check
            </Button>
          ) : null}
        </div>

        {error ? <p className="text-sm text-red-600">{error}</p> : null}

        <Button disabled={!consent || busy} onClick={() => void start()}>
          {busy ? 'Starting…' : 'Start rehearsal'}
        </Button>
      </div>
    )
  }

  if (phase === 'paused') {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 shadow-sm">
        <h1 className="text-xl font-semibold text-amber-950">Paused for attorney review</h1>
        <p className="mt-2 text-sm text-amber-900">
          Coaching paused because something needs your attorney’s attention (for example a legal
          question or a new fact). Please contact your law firm before continuing.
        </p>
        <Button className="mt-4" variant="outline" onClick={() => router.push('/portal/rehearsal')}>
          Back to sessions
        </Button>
      </div>
    )
  }

  if (phase === 'done') {
    return (
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-6 shadow-sm">
        <h1 className="text-xl font-semibold">Round complete</h1>
        <p className="text-sm text-slate-600">
          {clientFeedback?.disclaimer ||
            'This is practice coaching only. It is not legal advice and does not predict what USCIS will decide.'}
        </p>
        {clientFeedback ? (
          <ul className="list-disc space-y-1 pl-5 text-sm text-slate-800">
            {[
              ...clientFeedback.pacingNotes,
              ...clientFeedback.clarityNotes,
              ...clientFeedback.fillerWordHints,
              ...clientFeedback.processReminders,
              ...clientFeedback.questionsToReview.map((q) => `Review: ${q}`),
            ].map((n) => (
              <li key={n}>{n}</li>
            ))}
          </ul>
        ) : null}
        <div className="flex gap-2">
          <Button onClick={() => router.push(`/portal/rehearsal/${sessionId}/feedback`)}>
            Open coaching summary
          </Button>
          <Button variant="outline" onClick={() => router.push('/portal/rehearsal')}>
            All sessions
          </Button>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 shadow-sm">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Live session</p>
          <p className="font-semibold capitalize">{mode} mode</p>
        </div>
        <span
          className={`rounded-full px-3 py-1 text-xs font-medium ${
            mode === 'practice'
              ? 'bg-sky-100 text-sky-900'
              : 'bg-slate-900 text-white'
          }`}
        >
          {mode === 'practice' ? 'Practice — coaching allowed' : 'Exam — stay in character'}
        </span>
      </div>

      {disclosure ? (
        <p className="text-xs text-slate-500">{disclosure}</p>
      ) : null}

      <div className="max-h-[420px] space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm">
        {turns.map((t, i) => (
          <div
            key={`${t.atMs}-${i}`}
            className={`rounded-xl px-3 py-2 text-sm ${
              t.speaker === 'client'
                ? 'ml-8 bg-slate-900 text-white'
                : t.speaker === 'coach'
                  ? 'border border-sky-200 bg-sky-50 text-sky-950'
                  : 'mr-8 bg-slate-100 text-slate-900'
            }`}
          >
            <p className="mb-0.5 text-[10px] uppercase opacity-70">{t.speaker}</p>
            <p>{t.text}</p>
          </div>
        ))}
      </div>

      {coachHint ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-sm text-sky-950">
          <strong>Process tip:</strong> {coachHint}
        </div>
      ) : null}

      <div className="rounded-2xl border border-slate-200 bg-white/90 p-4 shadow-sm">
        <p className="mb-2 text-xs text-slate-500">
          Tip: If you do not remember, say “I don’t remember.” Do not invent details.
        </p>
        <textarea
          className="mb-3 min-h-[88px] w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
          value={utterance}
          onChange={(e) => setUtterance(e.target.value)}
          placeholder="Type your spoken answer, or use the mic…"
          disabled={busy}
        />
        {error ? <p className="mb-2 text-sm text-red-600">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button disabled={busy || !utterance.trim()} onClick={() => void sendTurn(utterance)}>
            {busy ? 'Sending…' : 'Submit answer'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || listening}
            onClick={startListening}
          >
            {listening ? 'Listening…' : 'Speak answer'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={() => void sendTurn("I don't remember")}
          >
            I don’t remember
          </Button>
          {mode === 'practice' ? (
            <Button
              type="button"
              variant="ghost"
              disabled={busy}
              onClick={() =>
                setCoachHint(
                  'Slow down, answer the question asked, and say “I don’t remember” instead of guessing.'
                )
              }
            >
              Pause / tip
            </Button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
