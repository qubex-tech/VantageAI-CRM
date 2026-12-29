'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Room, RoomEvent, Track } from 'livekit-client'
import { Button } from '@/components/ui/button'
import { PageIntro } from '@/components/layout/PageIntro'

type TrialLanguage = 'en' | 'es'
type TrialEngine = 'pipeline' | 'realtime'

type Caption = {
  id: string
  speaker: string
  text: string
}

type ReplySample = {
  replyMs: number
}

export function VoiceTrialRoom() {
  const [language, setLanguage] = useState<TrialLanguage>('en')
  const [engine, setEngine] = useState<TrialEngine>('pipeline')
  const [consent, setConsent] = useState(false)
  const [status, setStatus] = useState('Not connected')
  const [error, setError] = useState<string | null>(null)
  const [captions, setCaptions] = useState<Caption[]>([])
  const [replies, setReplies] = useState<ReplySample[]>([])
  const [busy, setBusy] = useState(false)
  const [live, setLive] = useState(false)
  const [paused, setPaused] = useState(false)
  const roomRef = useRef<Room | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const userEndedAt = useRef<number | null>(null)

  const disconnect = useCallback(async () => {
    const room = roomRef.current
    roomRef.current = null
    if (room) await room.disconnect()
    setLive(false)
    setPaused(false)
    setStatus('Disconnected')
  }, [])

  useEffect(() => {
    return () => {
      void disconnect()
    }
  }, [disconnect])

  const sendControl = async (type: 'repeat' | 'pause' | 'resume') => {
    const room = roomRef.current
    if (!room) return
    const payload = new TextEncoder().encode(JSON.stringify({ type }))
    await room.localParticipant.publishData(payload, { reliable: true, topic: 'roleplay-trial' })
  }

  const start = async () => {
    setBusy(true)
    setError(null)
    setCaptions([])
    setReplies([])
    try {
      const res = await fetch('/api/roleplay/trial/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language, engine, mode: 'practice', consent: true }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not start the trial')

      const room = new Room()
      roomRef.current = room

      room.on(RoomEvent.TrackSubscribed, (track) => {
        if (track.kind === Track.Kind.Audio && audioRef.current) {
          track.attach(audioRef.current)
          if (userEndedAt.current != null) {
            const replyMs = Date.now() - userEndedAt.current
            userEndedAt.current = null
            setReplies((prev) => [...prev, { replyMs }])
          }
        }
      })
      room.on(RoomEvent.TranscriptionReceived, (segments, participant) => {
        const speaker = participant?.isLocal ? 'You' : 'Officer'
        for (const segment of segments) {
          if (!segment.text.trim()) continue
          setCaptions((prev) => {
            const next = prev.filter((item) => item.id !== segment.id)
            return [...next, { id: segment.id, speaker, text: segment.text }]
          })
          if (participant?.isLocal && segment.final) {
            userEndedAt.current = Date.now()
          }
        }
      })
      room.registerTextStreamHandler('lk.transcription', async (reader, participant) => {
        const text = await reader.readAll()
        if (!text.trim()) return
        const speaker = participant?.identity === room.localParticipant.identity ? 'You' : 'Officer'
        setCaptions((prev) => [...prev, { id: `${Date.now()}-${prev.length}`, speaker, text }])
      })
      room.on(RoomEvent.DataReceived, (payload) => {
        try {
          const message = JSON.parse(new TextDecoder().decode(payload)) as {
            type?: string
            replyMs?: number
          }
          if (message.type === 'reply' && typeof message.replyMs === 'number') {
            setReplies((prev) => [...prev, { replyMs: message.replyMs as number }])
          }
        } catch {
          // Ignore non-JSON trial messages.
        }
      })

      await room.connect(data.url, data.token)
      await room.localParticipant.setMicrophoneEnabled(true)
      setLive(true)
      setStatus(language === 'es' ? 'Conectado. Hable cuando el oficial termine.' : 'Connected. Speak after the officer finishes.')
    } catch (err) {
      await disconnect()
      setError(err instanceof Error ? err.message : 'Could not start the trial')
    } finally {
      setBusy(false)
    }
  }

  const togglePause = async () => {
    const room = roomRef.current
    if (!room) return
    if (paused) {
      await room.localParticipant.setMicrophoneEnabled(true)
      await sendControl('resume')
      setPaused(false)
      setStatus('Connected')
      return
    }
    await room.localParticipant.setMicrophoneEnabled(false)
    await sendControl('pause')
    setPaused(true)
    setStatus('Paused. The microphone is off.')
  }

  const typical = replies.length
    ? [...replies.map((item) => item.replyMs)].sort((a, b) => a - b)[Math.floor((replies.length - 1) / 2)]
    : null

  return (
    <div className="mx-auto max-w-3xl px-4 pb-16">
      <PageIntro
        description={
          <Link href="/immigration" className="text-sm text-vantage-stone hover:text-vantage-ink">
            Back to interview rehearsal
          </Link>
        }
      />
      <h1 className="text-xl font-semibold text-vantage-ink">Staff voice trial</h1>
      <p className="mt-2 text-sm text-vantage-stone">
        Made-up case only. This room checks live voice, turn-taking, and captions. It is not a client
        session, and the current rehearsal stays available.
      </p>

      <div className="mt-6 space-y-4 rounded-xl border border-vantage-border bg-white p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-sm">
            <span className="mb-1 block text-vantage-stone">Language</span>
            <select
              className="w-full rounded-md border border-vantage-border px-3 py-2"
              value={language}
              disabled={live}
              onChange={(event) => setLanguage(event.target.value as TrialLanguage)}
            >
              <option value="en">English</option>
              <option value="es">Español</option>
            </select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-vantage-stone">Engine</span>
            <select
              className="w-full rounded-md border border-vantage-border px-3 py-2"
              value={engine}
              disabled={live}
              onChange={(event) => setEngine(event.target.value as TrialEngine)}
            >
              <option value="pipeline">Pipeline</option>
              <option value="realtime">Realtime</option>
            </select>
          </label>
        </div>

        <label className="flex items-start gap-2 text-sm text-vantage-ink">
          <input
            type="checkbox"
            className="mt-1"
            checked={consent}
            disabled={live}
            onChange={(event) => setConsent(event.target.checked)}
          />
          <span>
            I am staff, this is a made-up trial, and I agree to use my microphone for this room.
          </span>
        </label>

        <div className="flex flex-wrap gap-2">
          {!live ? (
            <Button disabled={!consent || busy} onClick={() => void start()}>
              {busy ? 'Connecting…' : 'Start trial'}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => void sendControl('repeat')}>
                Say that again
              </Button>
              <Button variant="outline" onClick={() => void togglePause()}>
                {paused ? 'Carry on' : 'Pause'}
              </Button>
              <Button variant="secondary" onClick={() => void disconnect()}>
                End trial
              </Button>
            </>
          )}
        </div>

        <p className="text-sm text-vantage-stone">{status}</p>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        <audio ref={audioRef} autoPlay />
      </div>

      <div className="mt-4 rounded-xl border border-vantage-border bg-white p-4">
        <h2 className="text-sm font-semibold text-vantage-ink">Captions</h2>
        <div className="mt-3 max-h-72 space-y-2 overflow-y-auto text-sm">
          {captions.length === 0 ? (
            <p className="text-vantage-stone">Captions appear here once the room is live.</p>
          ) : (
            captions.map((caption) => (
              <p key={caption.id}>
                <span className="font-medium">{caption.speaker}: </span>
                {caption.text}
              </p>
            ))
          )}
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-vantage-border bg-white p-4 text-sm">
        <h2 className="font-semibold text-vantage-ink">Reply timing</h2>
        <p className="mt-2 text-vantage-stone">
          {replies.length === 0
            ? 'No reply times yet. A time is recorded from the end of your caption to the officer’s audio.'
            : `${replies.length} replies. Median ${typical} ms. Latest ${replies[replies.length - 1]?.replyMs} ms.`}
        </p>
      </div>
    </div>
  )
}
