'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import {
  discardAriaSession,
  fetchAriaSession,
  finalizeAriaSession,
  patchAriaNote,
  processAriaSession,
  signAriaSession,
  uploadAriaChunk,
  type AriaWebSession,
} from '@/lib/aria/web-client'
import {
  AriaWebRecorder,
  filenameForSegment,
  type AriaRecordedSegment,
} from '@/lib/aria/web-recorder'
import type { AriaSoapNote } from '@/lib/aria/types'

type CaptureKind = 'ambient' | 'dictation'
type Phase = 'idle' | 'recording' | 'paused' | 'uploading' | 'processing'

const SOAP_SECTIONS: Array<{ key: keyof AriaSoapNote; label: string }> = [
  { key: 'subjective', label: 'Subjective' },
  { key: 'objective', label: 'Objective' },
  { key: 'assessment', label: 'Assessment' },
  { key: 'plan', label: 'Plan' },
  { key: 'addendum', label: 'Addendum' },
]

function formatElapsed(ms: number) {
  const totalSec = Math.floor(ms / 1000)
  const m = Math.floor(totalSec / 60)
  const s = totalSec % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function ehrLabel(session: AriaWebSession) {
  if (session.ehrWritebackStatus === 'success') {
    if (session.ehrWritebackError?.startsWith('opendental_appointment_note:')) {
      return 'Saved to Open Dental appointment note'
    }
    return 'Draft note created in the EHR'
  }
  if (session.ehrWritebackStatus === 'failed') {
    return `Writeback failed: ${session.ehrWritebackError || 'unknown error'}`
  }
  if (session.ehrWritebackStatus === 'skipped') {
    return 'Saved in Vantage. EMR sync was skipped.'
  }
  return 'Saved in Vantage'
}

export function AriaSessionWorkspace({
  sessionId,
  autoStart,
  capture,
  kind,
}: {
  sessionId: string
  autoStart: boolean
  capture: 'mic' | 'ring'
  kind: CaptureKind
}) {
  const router = useRouter()
  const [session, setSession] = useState<AriaWebSession | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [phase, setPhase] = useState<Phase>('idle')
  const [elapsed, setElapsed] = useState(0)
  const [liveSegments, setLiveSegments] = useState<Array<{ seq: number; text: string }>>([])
  const [segmentsSynced, setSegmentsSynced] = useState(0)
  const [segmentsFailed, setSegmentsFailed] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [soap, setSoap] = useState<AriaSoapNote>({
    subjective: '',
    objective: '',
    assessment: '',
    plan: '',
    addendum: '',
  })
  const [saving, setSaving] = useState(false)
  const [signing, setSigning] = useState(false)
  const [confirmSign, setConfirmSign] = useState(false)
  const signConfirmRef = useRef<HTMLDivElement>(null)
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const [dictating, setDictating] = useState(false)

  const recorderRef = useRef<AriaWebRecorder | null>(null)
  const clockRef = useRef({ accumulatedMs: 0, startedAt: 0, running: false })
  const uploadChain = useRef(Promise.resolve())
  const failedSegments = useRef<Array<AriaRecordedSegment & { kind: CaptureKind }>>([])
  const startedRef = useRef(false)
  const transcriptRef = useRef<HTMLDivElement>(null)

  const refresh = useCallback(async () => {
    const { session: next } = await fetchAriaSession(sessionId)
    setSession(next)
    if (next.soap) setSoap(next.soap)
    return next
  }, [sessionId])

  useEffect(() => {
    void refresh().catch((err: unknown) => {
      setLoadError(err instanceof Error ? err.message : 'Could not load session')
    })
  }, [refresh])

  const status = session?.status
  const processingRemote = status === 'uploading' || status === 'transcribing' || status === 'generating'

  useEffect(() => {
    if (!processingRemote && phase !== 'processing' && capture !== 'ring') return
    const handle = setInterval(() => {
      void refresh().catch(() => null)
    }, 2500)
    return () => clearInterval(handle)
  }, [processingRemote, phase, capture, refresh])

  useEffect(() => {
    if (liveSegments.length === 0) return
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight })
  }, [liveSegments])

  useEffect(() => {
    const onLeave = (event: BeforeUnloadEvent) => {
      if (phase === 'recording' || phase === 'paused') {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onLeave)
    return () => window.removeEventListener('beforeunload', onLeave)
  }, [phase])

  useEffect(() => {
    return () => {
      const recorder = recorderRef.current
      recorderRef.current = null
      void recorder?.discard()
    }
  }, [])

  useEffect(() => {
    if (!confirmSign) return
    signConfirmRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [confirmSign])

  const enqueueUpload = (segment: AriaRecordedSegment, uploadKind: CaptureKind) => {
    uploadChain.current = uploadChain.current
      .then(async () => {
        const result = await uploadAriaChunk({
          sessionId,
          blob: segment.blob,
          kind: uploadKind,
          durationMs: segment.durationMs,
          filename: filenameForSegment(uploadKind, segment.mimeType),
        })
        const text = (result.transcript || result.chunk?.transcript || '').trim()
        const seq = result.chunk?.seq ?? Date.now()
        if (text) {
          setLiveSegments((prev) => (prev.some((item) => item.seq === seq) ? prev : [...prev, { seq, text }]))
        }
        setSegmentsSynced((count) => count + 1)
      })
      .catch(() => {
        failedSegments.current.push({ ...segment, kind: uploadKind })
        setSegmentsFailed((count) => count + 1)
      })
  }

  const retryFailedUploads = async () => {
    const pending = failedSegments.current
    failedSegments.current = []
    for (const segment of pending) {
      try {
        await uploadAriaChunk({
          sessionId,
          blob: segment.blob,
          kind: segment.kind,
          durationMs: segment.durationMs,
          filename: filenameForSegment(segment.kind, segment.mimeType),
        })
        setSegmentsFailed((count) => Math.max(0, count - 1))
        setSegmentsSynced((count) => count + 1)
      } catch {
        failedSegments.current.push(segment)
        throw new Error('A recording segment failed to upload. Check the connection and try again.')
      }
    }
  }

  const beginRecording = async (uploadKind: CaptureKind) => {
    setError(null)
    if (recorderRef.current?.isRecording || recorderRef.current?.isPaused) return
    const recorder = new AriaWebRecorder()
    recorderRef.current = recorder
    clockRef.current = { accumulatedMs: 0, startedAt: Date.now(), running: true }
    setElapsed(0)
    try {
      await recorder.startRolling((segment) => enqueueUpload(segment, uploadKind))
      if (recorderRef.current !== recorder) {
        await recorder.discard()
        return
      }
      setPhase('recording')
    } catch (err) {
      clockRef.current.running = false
      setPhase('idle')
      setError(err instanceof Error ? err.message : 'Could not start the microphone')
    }
  }

  useEffect(() => {
    if (!autoStart || startedRef.current || capture === 'ring') return
    if (!session || session.status !== 'recording') return
    startedRef.current = true
    void beginRecording(kind)
    // beginRecording is stable enough for the initial auto-start.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStart, capture, kind, session])

  const readClock = () => {
    const clock = clockRef.current
    if (!clock.running) return clock.accumulatedMs
    return clock.accumulatedMs + (Date.now() - clock.startedAt)
  }

  useEffect(() => {
    if (phase !== 'recording') return
    const handle = setInterval(() => setElapsed(readClock()), 400)
    return () => clearInterval(handle)
  }, [phase])

  const finishRecording = async (uploadKind: CaptureKind) => {
    const recorder = recorderRef.current
    if (!recorder) return
    setPhase('uploading')
    setError(null)
    try {
      const last = await recorder.stop()
      await uploadChain.current
      await retryFailedUploads()
      setPhase('processing')
      const { session: next } = await finalizeAriaSession({
        sessionId,
        blob: last.blob,
        kind: uploadKind,
        durationMs: last.durationMs,
        filename: filenameForSegment(uploadKind, last.mimeType),
      })
      setSession(next)
      if (next.soap) setSoap(next.soap)
      if (next.status === 'failed') {
        setPhase('idle')
        setError(next.error || 'Note generation failed')
        return
      }
      setPhase('idle')
      setDictating(false)
    } catch (err) {
      setPhase('idle')
      setDictating(false)
      setError(err instanceof Error ? err.message : 'Could not process the recording')
    }
  }

  const generateFromUploaded = async () => {
    setPhase('processing')
    setError(null)
    try {
      if ((session?.chunkCount ?? 0) === 0 && !(session?.transcript || '').trim()) {
        throw new Error('Record or dictate audio before generating the note.')
      }
      const { session: next } = await processAriaSession(sessionId)
      setSession(next)
      if (next.soap) setSoap(next.soap)
      if (next.status === 'failed') setError(next.error || 'Note generation failed')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate the note')
    } finally {
      setPhase('idle')
    }
  }

  const saveDraft = async () => {
    setSaving(true)
    setError(null)
    try {
      const { session: next } = await patchAriaNote(sessionId, soap)
      setSession(next)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the draft')
    } finally {
      setSaving(false)
    }
  }

  const signNote = async () => {
    setSigning(true)
    setError(null)
    try {
      await patchAriaNote(sessionId, soap)
      const { session: next } = await signAriaSession(sessionId)
      setSession(next)
      setConfirmSign(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not sign the note')
    } finally {
      setSigning(false)
    }
  }

  const discard = async () => {
    setError(null)
    try {
      await recorderRef.current?.discard()
      await discardAriaSession(sessionId)
      router.push('/aria')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not discard the session')
    }
  }

  const liveTranscript = useMemo(() => {
    const local = liveSegments.map((segment) => segment.text).join('\n\n')
    return local || session?.transcript || ''
  }, [liveSegments, session?.transcript])

  if (loadError) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-8">
        <p className="text-sm text-red-600">{loadError}</p>
        <Button asChild variant="outline" className="mt-4">
          <Link href="/aria">Back to Aria</Link>
        </Button>
      </div>
    )
  }

  if (!session) {
    return <div className="px-4 py-10 text-sm text-vantage-stone">Loading session…</div>
  }

  if (session.status === 'discarded') {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-center">
        <h1 className="text-xl font-semibold text-vantage-ink">Session discarded</h1>
        <Button asChild className="mt-4">
          <Link href="/aria">Back to Aria</Link>
        </Button>
      </div>
    )
  }

  if (session.status === 'signed') {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center px-4 pb-24 text-center">
        <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">Signed</span>
        <h1 className="mt-3 text-2xl font-semibold text-vantage-ink">Note signed</h1>
        <p className="mt-1 text-vantage-stone">{session.patient?.name || 'Patient'}</p>
        <p className="mt-3 text-sm text-vantage-stone">{ehrLabel(session)}</p>
        <div className="mt-8 flex gap-2">
          {session.patientId ? (
            <Button asChild variant="outline">
              <Link href={`/patients/${session.patientId}`}>Open chart</Link>
            </Button>
          ) : null}
          <Button asChild>
            <Link href="/aria">Done</Link>
          </Button>
        </div>
      </div>
    )
  }

  const showReview = session.status === 'ready_for_review' || session.status === 'failed'
  const showRing = capture === 'ring' && !showReview && session.status === 'recording'
  const showProcessing =
    phase === 'uploading' ||
    phase === 'processing' ||
    session.status === 'uploading' ||
    session.status === 'transcribing' ||
    session.status === 'generating'

  if (showReview && !dictating) {
    return (
      <div className="mx-auto w-full max-w-3xl px-4 pb-28 pt-4 sm:px-6 md:pb-8">
        <Link href="/aria" className="text-sm text-vantage-forest hover:underline">
          Back to Aria
        </Link>
        <p className="mt-3 inline-flex rounded-full bg-vantage-pale px-3 py-1 text-xs font-semibold text-vantage-forest">
          Drafted by Aria — review required
        </p>
        <h1 className="mt-3 text-2xl font-semibold text-vantage-ink">{session.patient?.name || 'Patient'}</h1>
        {session.error || error ? (
          <p className="mt-2 text-sm text-red-600">{error || session.error}</p>
        ) : null}

        <div className="mt-5 space-y-4">
          {SOAP_SECTIONS.map(({ key, label }) => (
            <label key={key} className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-vantage-stone">{label}</span>
              <Textarea
                className="mt-1 min-h-[110px]"
                value={soap[key] || ''}
                onChange={(event) => setSoap((prev) => ({ ...prev, [key]: event.target.value }))}
                placeholder={`${label}…`}
              />
            </label>
          ))}
        </div>

        {session.transcript ? (
          <details className="mt-5 rounded-[12px] border border-vantage-border bg-white p-4">
            <summary className="cursor-pointer text-sm font-medium text-vantage-ink">Transcript</summary>
            <p className="mt-2 whitespace-pre-wrap text-sm text-vantage-stone">{session.transcript}</p>
          </details>
        ) : null}

        {confirmSign ? (
          <div ref={signConfirmRef} className="mt-5 rounded-[12px] border border-vantage-border bg-vantage-surface p-4">
            <p className="text-sm text-vantage-ink">
              I have reviewed this note. Signing saves it in Vantage and creates a draft note in the EHR.
            </p>
            <div className="mt-3 flex gap-2">
              <Button variant="outline" onClick={() => setConfirmSign(false)} disabled={signing}>
                Cancel
              </Button>
              <Button onClick={() => void signNote()} disabled={signing}>
                {signing ? 'Signing…' : 'Sign and send'}
              </Button>
            </div>
          </div>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center gap-2">
          <Button variant="ghost" className="text-red-600" onClick={() => setConfirmDiscard(true)}>
            Discard
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setDictating(true)
              void saveDraft().then(() => beginRecording('dictation'))
            }}
          >
            Dictation
          </Button>
          {session.status === 'failed' ? (
            <Button variant="outline" onClick={() => void generateFromUploaded()}>
              Retry generation
            </Button>
          ) : null}
          <Button variant="outline" onClick={() => void saveDraft()} disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
          <Button
            className="ml-auto"
            onClick={() => setConfirmSign(true)}
            disabled={signing}
          >
            Sign
          </Button>
        </div>

        {confirmDiscard ? (
          <div className="mt-4 rounded-[12px] border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-800">Audio and the draft note will be discarded.</p>
            <div className="mt-3 flex gap-2">
              <Button variant="outline" onClick={() => setConfirmDiscard(false)}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={() => void discard()}>
                Discard
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    )
  }

  if (showRing) {
    return (
      <div className="mx-auto flex w-full max-w-3xl flex-col px-4 pb-24 pt-4 sm:px-6 md:pb-8">
        <Link href="/aria" className="text-sm text-vantage-forest hover:underline">
          Back to Aria
        </Link>
        <h1 className="mt-3 text-2xl font-semibold text-vantage-ink">{session.patient?.name || 'Patient'}</h1>
        <p className="text-sm text-vantage-forest">Index ring session active</p>
        <div className="mt-4 rounded-[12px] border border-vantage-border bg-vantage-pale px-4 py-4 text-sm text-vantage-ink">
          <p className="font-medium">Dictate on the ring</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-vantage-stone">
            <li>Wear the Pebble Index ring.</li>
            <li>Double-click and hold the button.</li>
            <li>Speak the note, then release.</li>
            <li>Generate the note when the clips appear here.</li>
          </ol>
          <p className="mt-3 text-xs text-vantage-stone">
            The ring talks to the phone bridge. This page waits for those clips and drafts the note.
          </p>
        </div>
        <div className="mt-4 min-h-[220px] rounded-[12px] border border-vantage-border bg-white p-4">
          <p className="text-sm font-medium text-vantage-ink">
            Captured transcript
            {session.chunkCount ? ` · ${session.chunkCount} clip${session.chunkCount === 1 ? '' : 's'}` : ''}
          </p>
          <p className="mt-2 whitespace-pre-wrap text-sm text-vantage-stone">
            {session.transcript || 'Waiting for Index ring dictation…'}
          </p>
        </div>
        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}
        <div className="mt-4 flex gap-2">
          <Button
            onClick={() => void generateFromUploaded()}
            disabled={phase === 'processing' || ((session.chunkCount ?? 0) === 0 && !(session.transcript || '').trim())}
          >
            {phase === 'processing' ? 'Generating…' : 'Generate note'}
          </Button>
          <Button variant="outline" onClick={() => setConfirmDiscard(true)}>
            Discard
          </Button>
        </div>
        {confirmDiscard ? (
          <div className="mt-4 rounded-[12px] border border-red-200 bg-red-50 p-4">
            <p className="text-sm text-red-800">This clears the ring dictation draft.</p>
            <div className="mt-3 flex gap-2">
              <Button variant="outline" onClick={() => setConfirmDiscard(false)}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={() => void discard()}>
                Discard
              </Button>
            </div>
          </div>
        ) : null}
      </div>
    )
  }

  const statusLabel =
    phase === 'recording'
      ? 'Aria is listening…'
      : phase === 'paused'
        ? 'Paused'
        : phase === 'uploading'
          ? 'Uploading final audio…'
          : showProcessing
            ? session.status === 'generating'
              ? 'Aria is drafting the note…'
              : 'Finishing the note…'
            : 'Ready'

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col px-4 pb-24 pt-4 sm:px-6 md:pb-8">
      <Link href="/aria" className="text-sm text-vantage-forest hover:underline">
        Back to Aria
      </Link>
      <h1 className="mt-3 text-2xl font-semibold text-vantage-ink">
        {session.patient?.name || 'Patient'}
      </h1>
      <p className="text-sm text-vantage-stone">
        {dictating ? 'Addendum dictation' : kind === 'dictation' ? 'Dictation' : 'Visit capture'}
      </p>

      <div className="mt-4 flex items-center gap-3">
        <span className={`h-2.5 w-2.5 rounded-full ${phase === 'recording' ? 'bg-red-500' : 'bg-vantage-border'}`} />
        <span className="font-semibold tabular-nums text-vantage-ink">{formatElapsed(elapsed)}</span>
        <span className="text-sm text-vantage-stone">{statusLabel}</span>
      </div>

      <div className="mt-4 flex min-h-[280px] flex-1 flex-col overflow-hidden rounded-[12px] border border-vantage-border bg-white">
        <div className="flex items-center justify-between border-b border-vantage-border px-4 py-2">
          <p className="text-sm font-medium text-vantage-ink">Live transcript</p>
          <p className="text-xs text-vantage-forest">
            {segmentsSynced > 0
              ? `${segmentsSynced} segment${segmentsSynced === 1 ? '' : 's'}`
              : 'Waiting for the first segment…'}
            {segmentsFailed > 0 ? ` · ${segmentsFailed} failed` : ''}
          </p>
        </div>
        <div ref={transcriptRef} className="max-h-[420px] flex-1 overflow-y-auto px-4 py-3">
          {liveTranscript ? (
            <p className="whitespace-pre-wrap text-sm leading-6 text-vantage-ink">{liveTranscript}</p>
          ) : (
            <p className="text-sm text-vantage-stone">
              Aria transcribes about every 35 seconds. Text appears here as each segment finishes.
            </p>
          )}
        </div>
      </div>

      {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

      {showProcessing && phase !== 'recording' && phase !== 'paused' ? (
        <p className="mt-4 text-center text-sm text-vantage-stone">{statusLabel}</p>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          {phase === 'idle' ? (
            <Button onClick={() => void beginRecording(dictating ? 'dictation' : kind)}>
              {session.chunkCount ? 'Continue recording' : 'Start recording'}
            </Button>
          ) : null}
          {phase === 'recording' ? (
            <Button
              variant="outline"
              onClick={() => {
                recorderRef.current?.pause()
                clockRef.current.accumulatedMs = readClock()
                clockRef.current.running = false
                setElapsed(clockRef.current.accumulatedMs)
                setPhase('paused')
              }}
            >
              Pause
            </Button>
          ) : null}
          {phase === 'paused' ? (
            <Button
              variant="outline"
              onClick={() => {
                recorderRef.current?.resume()
                clockRef.current.startedAt = Date.now()
                clockRef.current.running = true
                setPhase('recording')
              }}
            >
              Resume
            </Button>
          ) : null}
          {phase === 'recording' || phase === 'paused' ? (
            <Button variant="destructive" onClick={() => void finishRecording(dictating ? 'dictation' : kind)}>
              Stop and generate
            </Button>
          ) : null}
          {phase === 'idle' && (session.chunkCount ?? 0) > 0 ? (
            <Button variant="outline" onClick={() => void generateFromUploaded()}>
              Generate from uploaded audio
            </Button>
          ) : null}
          <Button variant="ghost" className="text-red-600" onClick={() => setConfirmDiscard(true)}>
            Discard
          </Button>
        </div>
      )}

      {confirmDiscard ? (
        <div className="mt-4 rounded-[12px] border border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-800">Audio and the draft note will be discarded.</p>
          <div className="mt-3 flex gap-2">
            <Button variant="outline" onClick={() => setConfirmDiscard(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void discard()}>
              Discard
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
