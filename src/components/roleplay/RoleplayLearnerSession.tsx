'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Room, RoomEvent, Track } from 'livekit-client'
import { Debrief, LiveRoom, SettleIn, type DebriefAnswer, type Language, type RoomState, type SettleInCopy } from './RoleplayClient'
import { sessionPastLimit, silenceAction, silencePrompt } from '@/lib/roleplay/round'

type SessionView = {
  id: string
  status: string
  language: string
  mode: string
  minutes: number
  title: string
  characterRole: string
  greetingName: string
}

function settleCopy(view: SessionView): Record<Language, SettleInCopy> {
  const name = view.greetingName.split(' ')[0] || view.greetingName
  return {
    en: {
      setUpBy: 'Set up for you',
      greeting: `Hello, ${name}. Take a breath.`,
      intro: `You're about to practise ${view.title} for around ${view.minutes} minutes. You can pause whenever you like, and "I don't remember" is a good answer.`,
      consent: 'I agree to this practice round being recorded.',
      notice: 'This is practice. It is not a real interview, and it is not legal advice.',
    },
    es: {
      setUpBy: 'Preparado para usted',
      greeting: `Hola, ${name}. Respire hondo.`,
      intro: `Va a practicar ${view.title} durante unos ${view.minutes} minutos. Puede hacer una pausa cuando quiera, y "no recuerdo" es una buena respuesta.`,
      consent: 'Acepto que se grabe esta sesión de práctica.',
      notice: 'Esto es una práctica. No es una entrevista real ni es asesoría legal.',
    },
  }
}

export function RoleplayLearnerSession({
  sessionId,
  apiBase,
  debriefPath,
}: {
  sessionId: string
  apiBase: string
  debriefPath: string
}) {
  const router = useRouter()
  const [view, setView] = useState<SessionView | null>(null)
  const [language, setLanguage] = useState<Language>('en')
  const [phase, setPhase] = useState<'settle' | 'room'>('settle')
  const [state, setState] = useState<RoomState>('connecting')
  const [question, setQuestion] = useState('')
  const [caption, setCaption] = useState('')
  const [elapsed, setElapsed] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [starting, setStarting] = useState(false)
  const [typed, setTyped] = useState('')
  const [typedMode, setTypedMode] = useState(false)
  const roomRef = useRef<Room | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const pendingAudio = useRef<Track | null>(null)
  const characterArrived = useRef(false)
  const lastSpeechAt = useRef(Date.now())
  const silencePromptedAt = useRef<number | null>(null)
  const roundStartedAt = useRef<number | null>(null)
  const questionSegment = useRef<string | null>(null)
  const character = view?.characterRole?.includes('officer') || view?.characterRole?.includes('oficial') ? 'Officer' : 'Caller'

  const attachCharacterAudio = useCallback((track: Track) => {
    if (track.kind !== Track.Kind.Audio) return
    if (audioRef.current) {
      track.attach(audioRef.current)
      pendingAudio.current = null
      return
    }
    pendingAudio.current = track
  }, [])

  useEffect(() => {
    void fetch(`${apiBase}/sessions/${sessionId}`)
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Could not open this round')
        setView(data)
        setLanguage(data.language === 'es' ? 'es' : 'en')
        if (data.status === 'judged' || data.status === 'judging' || data.status === 'finished') {
          router.replace(debriefPath)
        }
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not open this round'))
  }, [apiBase, debriefPath, router, sessionId])

  const endRound = useCallback(
    async (reason: 'time_limit' | 'silence' | 'lost_connection') => {
      const room = roomRef.current
      roomRef.current = null
      if (room) await room.disconnect()
      await fetch(`${apiBase}/sessions/${sessionId}/end`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      }).catch(() => undefined)
      setState('ended')
    },
    [apiBase, sessionId]
  )

  useEffect(() => {
    return () => {
      const room = roomRef.current
      roomRef.current = null
      if (room) void room.disconnect()
      if (roundStartedAt.current) {
        void fetch(`${apiBase}/sessions/${sessionId}/end`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ reason: 'lost_connection' }),
          keepalive: true,
        })
      }
    }
  }, [apiBase, sessionId])

  useEffect(() => {
    if (phase !== 'room' || state === 'paused' || state === 'ended') return
    const timer = window.setInterval(() => {
      setElapsed((value) => value + 1)
      const started = roundStartedAt.current
      if (started && view && sessionPastLimit(started, view.minutes, Date.now())) {
        void endRound('time_limit')
        return
      }
      const silence = silenceAction({
        lastSpeechAtMs: lastSpeechAt.current,
        nowMs: Date.now(),
        promptedAtMs: silencePromptedAt.current,
      })
      if (silence === 'prompt') {
        silencePromptedAt.current = Date.now()
        setQuestion(silencePrompt(language))
        setState('listening')
      } else if (silence === 'end') {
        void endRound('silence')
      }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [endRound, language, phase, state, view])

  const sendControl = useCallback((type: string, text?: string) => {
    const room = roomRef.current
    if (!room) return
    const payload = new TextEncoder().encode(JSON.stringify({ type, text }))
    void room.localParticipant.publishData(payload, { reliable: true, topic: 'roleplay' })
  }, [])

  const connect = useCallback(
    async (typedAnswers: boolean) => {
      setStarting(true)
      setError(null)
      try {
        const res = await fetch(`${apiBase}/sessions/${sessionId}/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ consent: true, language }),
        })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || 'Could not open the room')
        const room = new Room()
        roomRef.current = room
        characterArrived.current = false
        const markCharacter = () => {
          characterArrived.current = true
          setState((current) => (current === 'paused' || current === 'ended' ? current : 'speaking'))
        }
        room.on(RoomEvent.TrackSubscribed, (track) => {
          attachCharacterAudio(track)
          markCharacter()
        })
        room.on(RoomEvent.TranscriptionReceived, (segments, participant) => {
          for (const segment of segments) {
            if (!segment.text.trim()) continue
            lastSpeechAt.current = Date.now()
            silencePromptedAt.current = null
            if (participant?.isLocal) setCaption(segment.text)
            else {
              setQuestion((current) => {
                if (questionSegment.current === segment.id && !segment.final && segment.text.length < current.length) return current
                questionSegment.current = segment.id
                return segment.text
              })
              markCharacter()
            }
          }
        })
        room.on(RoomEvent.DataReceived, (payload) => {
          try {
            const message = JSON.parse(new TextDecoder().decode(payload)) as { type?: string; state?: RoomState; question?: string }
            if (message.state || message.question) markCharacter()
            if (message.state) setState(message.state)
            if (message.question) setQuestion(message.question)
            if (message.type === 'ended') setState('ended')
          } catch {
            // Ignore messages that are not room state.
          }
        })
        room.on(RoomEvent.Disconnected, () => setState('reconnecting'))
        room.on(RoomEvent.Reconnected, () => setState('listening'))
        await room.connect(data.url, data.token)
        if (!typedAnswers) await room.localParticipant.setMicrophoneEnabled(true)
        for (const participant of room.remoteParticipants.values()) {
          for (const publication of participant.trackPublications.values()) {
            if (publication.track) {
              attachCharacterAudio(publication.track)
              markCharacter()
            }
          }
        }
        setTypedMode(typedAnswers)
        roundStartedAt.current = Date.now()
        lastSpeechAt.current = Date.now()
        silencePromptedAt.current = null
        setPhase('room')
        if (!characterArrived.current) setState('connecting')
        window.setTimeout(() => {
          if (roomRef.current !== room || characterArrived.current) return
          void endRound('lost_connection')
          setPhase('settle')
          setError('The other person did not join the room. Try again in a moment.')
        }, 20000)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not open the room')
      } finally {
        setStarting(false)
      }
    },
    [apiBase, attachCharacterAudio, language, sessionId]
  )

  if (!view) {
    return <p className="px-6 py-10 text-vantage-stone">{error || 'Opening your round…'}</p>
  }

  if (phase === 'settle') {
    return (
      <>
        <audio
          ref={(node) => {
            audioRef.current = node
            if (node && pendingAudio.current) {
              pendingAudio.current.attach(node)
              pendingAudio.current = null
            }
          }}
          autoPlay
        />
        <SettleIn
          copy={settleCopy(view)}
          language={language}
          onLanguageChange={setLanguage}
          starting={starting}
          error={error}
          onStart={() => void connect(false)}
          onTypeInstead={() => void connect(true)}
        />
      </>
    )
  }

  return (
    <>
      <audio
        ref={(node) => {
          audioRef.current = node
          if (node && pendingAudio.current) {
            pendingAudio.current.attach(node)
            pendingAudio.current = null
          }
        }}
        autoPlay
      />
      <LiveRoom
        state={state}
        character={character}
        roundLabel={view.title}
        elapsedSeconds={elapsed}
        question={question || 'The room is opening.'}
        caption={caption}
        endMessage="Take a moment. Your results are ready when you are."
        onForgot={() => {
          setCaption(language === 'es' ? 'No recuerdo.' : "I don't remember.")
          sendControl('forgot')
        }}
        onRepeat={() => sendControl('repeat')}
        onPauseToggle={() => {
          const paused = state !== 'paused'
          if (!paused) {
            lastSpeechAt.current = Date.now()
            silencePromptedAt.current = null
          }
          setState(paused ? 'paused' : 'listening')
          sendControl(paused ? 'pause' : 'resume')
          void fetch(`${apiBase}/sessions/${sessionId}/pause`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ paused }),
          })
        }}
        onContinue={() => router.push(debriefPath)}
      />
      {typedMode && state !== 'ended' ? (
        <form
          className="fixed inset-x-0 bottom-0 flex gap-2 bg-vantage-forest-deep p-4"
          onSubmit={(event) => {
            event.preventDefault()
            if (!typed.trim()) return
            setCaption(typed.trim())
            lastSpeechAt.current = Date.now()
            silencePromptedAt.current = null
            sendControl('typed', typed.trim())
            setTyped('')
          }}
        >
          <input
            aria-label={language === 'es' ? 'Escriba su respuesta' : 'Type your answer'}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            className="min-h-[44px] flex-1 rounded-xl px-3 text-vantage-ink"
          />
          <button type="submit" className="min-h-[44px] rounded-xl bg-vantage-mint px-4 font-semibold text-vantage-forest-deep">
            {language === 'es' ? 'Enviar' : 'Send'}
          </button>
        </form>
      ) : null}
    </>
  )
}

export function RoleplayLearnerDebrief({
  sessionId,
  apiBase,
  retryBase,
}: {
  sessionId: string
  apiBase: string
  retryBase: string
}) {
  const router = useRouter()
  const [debrief, setDebrief] = useState<{
    headline: string
    summary: string
    focusTopicId: string | null
    answers: DebriefAnswer[]
    nextSteps: string[]
  } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [playingId, setPlayingId] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      const res = await fetch(`${apiBase}/sessions/${sessionId}/debrief`)
      const data = await res.json()
      if (cancelled) return
      if (res.status === 409) {
        window.setTimeout(() => void load(), 2000)
        return
      }
      if (!res.ok) {
        setError(data.error || 'Results are not ready')
        return
      }
      setDebrief(data)
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [apiBase, sessionId])

  if (!debrief) return <p className="px-6 py-10 text-vantage-stone">{error || 'Preparing your results…'}</p>

  return (
    <Debrief
      headline={debrief.headline}
      summary={debrief.summary}
      answers={debrief.answers}
      focusId={debrief.focusTopicId}
      playingId={playingId}
      nextSteps={debrief.nextSteps}
      onPlay={(id) => setPlayingId((current) => (current === id ? null : id))}
      onRetry={(answerId) => {
        void fetch(`${apiBase}/sessions/${sessionId}/retry`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ topicId: answerId }),
        })
          .then(async (res) => {
            const data = await res.json()
            if (!res.ok) throw new Error(data.error || 'Could not start another try')
            router.push(`${retryBase}/${data.sessionId}`)
          })
          .catch((err: unknown) => setError(err instanceof Error ? err.message : 'Could not start another try'))
      }}
    />
  )
}
