/** Rotate ambient audio this often so transcription can run during the visit. */
export const ARIA_SEGMENT_MS = 35_000

const MIME_CANDIDATES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
]

export type AriaRecordedSegment = {
  blob: Blob
  mimeType: string
  durationMs: number
}

type SegmentHandler = (segment: AriaRecordedSegment) => void

export function pickRecorderMimeType(
  isTypeSupported: (type: string) => boolean = (type) =>
    typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(type)
): string {
  return MIME_CANDIDATES.find((type) => isTypeSupported(type)) || ''
}

export function extensionForMime(mimeType: string): string {
  if (mimeType.includes('webm')) return 'webm'
  if (mimeType.includes('ogg')) return 'ogg'
  if (mimeType.includes('wav')) return 'wav'
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return 'mp3'
  if (mimeType.includes('mp4') || mimeType.includes('m4a') || mimeType.includes('aac')) return 'm4a'
  return 'webm'
}

export function filenameForSegment(kind: 'ambient' | 'dictation', mimeType: string): string {
  return `aria-${kind}.${extensionForMime(mimeType)}`
}

/**
 * Browser recorder that rotates MediaRecorder segments so each chunk can be
 * uploaded and transcribed while the visit is still in progress.
 */
export class AriaWebRecorder {
  private stream: MediaStream | null = null
  private recorder: MediaRecorder | null = null
  private parts: BlobPart[] = []
  private mimeType = ''
  private rolling = false
  private paused = false
  private rotating = false
  private segmentTimer: ReturnType<typeof setInterval> | null = null
  private accumulatedMs = 0
  private spanStartedAt = 0
  private segmentStartedAt = 0
  private onSegment: SegmentHandler | null = null

  get isRecording() {
    return Boolean(this.recorder) && !this.paused
  }

  get isPaused() {
    return this.paused
  }

  elapsedMs() {
    if (!this.recorder || this.paused) return this.accumulatedMs
    return this.accumulatedMs + (Date.now() - this.spanStartedAt)
  }

  async startRolling(onSegment: SegmentHandler) {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      throw new Error('This browser cannot record audio')
    }
    if (typeof MediaRecorder === 'undefined') {
      throw new Error('This browser cannot record audio')
    }

    await this.discard()
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    this.mimeType = pickRecorderMimeType()
    this.onSegment = onSegment
    this.rolling = true
    this.paused = false
    this.accumulatedMs = 0
    this.startRecorder()
    this.segmentTimer = setInterval(() => {
      void this.rotateSegment()
    }, ARIA_SEGMENT_MS)
  }

  pause() {
    if (!this.recorder || this.paused) return
    if (this.segmentTimer) {
      clearInterval(this.segmentTimer)
      this.segmentTimer = null
    }
    if (this.recorder.state === 'recording') {
      this.recorder.pause()
      this.accumulatedMs += Date.now() - this.spanStartedAt
    }
    this.paused = true
  }

  resume() {
    if (!this.recorder || !this.paused) return
    if (this.recorder.state === 'paused') {
      this.recorder.resume()
    }
    this.spanStartedAt = Date.now()
    this.paused = false
    if (this.rolling && !this.segmentTimer) {
      this.segmentTimer = setInterval(() => {
        void this.rotateSegment()
      }, ARIA_SEGMENT_MS)
    }
  }

  async stop(): Promise<AriaRecordedSegment> {
    this.rolling = false
    if (this.segmentTimer) {
      clearInterval(this.segmentTimer)
      this.segmentTimer = null
    }
    for (let i = 0; i < 40 && this.rotating; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50))
    }
    const segment = await this.unloadRecorder()
    this.releaseStream()
    this.onSegment = null
    if (!segment) throw new Error('Recording file missing')
    return segment
  }

  async discard() {
    this.rolling = false
    if (this.segmentTimer) {
      clearInterval(this.segmentTimer)
      this.segmentTimer = null
    }
    this.onSegment = null
    if (this.recorder && this.recorder.state !== 'inactive') {
      try {
        this.recorder.stop()
      } catch {
        // Recorder may already be stopping.
      }
    }
    this.recorder = null
    this.parts = []
    this.releaseStream()
    this.accumulatedMs = 0
    this.spanStartedAt = 0
    this.segmentStartedAt = 0
    this.rotating = false
    this.paused = false
  }

  private startRecorder() {
    if (!this.stream) throw new Error('Microphone is not available')
    this.parts = []
    const recorder = this.mimeType
      ? new MediaRecorder(this.stream, { mimeType: this.mimeType })
      : new MediaRecorder(this.stream)
    this.mimeType = recorder.mimeType || this.mimeType || 'audio/webm'
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) this.parts.push(event.data)
    }
    recorder.start(1000)
    this.recorder = recorder
    this.spanStartedAt = Date.now()
    this.segmentStartedAt = Date.now()
  }

  private async rotateSegment() {
    if (!this.rolling || this.rotating || this.paused || !this.recorder) return
    this.rotating = true
    try {
      const segment = await this.unloadRecorder()
      if (this.rolling && this.stream) this.startRecorder()
      if (segment && this.onSegment) this.onSegment(segment)
    } catch (err) {
      console.warn('[ariaWebRecorder] rotate failed', err)
      if (!this.recorder && this.stream && this.rolling) {
        try {
          this.startRecorder()
        } catch {
          // Keep the visit alive if a new segment cannot start.
        }
      }
    } finally {
      this.rotating = false
    }
  }

  private unloadRecorder(): Promise<AriaRecordedSegment | null> {
    const recorder = this.recorder
    if (!recorder) return Promise.resolve(null)

    if (!this.paused && recorder.state !== 'inactive') {
      this.accumulatedMs += Date.now() - this.spanStartedAt
    }
    const durationMs = Math.max(0, Date.now() - this.segmentStartedAt)
    const mimeType = this.mimeType

    return new Promise((resolve) => {
      const finish = () => {
        const blob = new Blob(this.parts, { type: mimeType || 'audio/webm' })
        this.parts = []
        this.recorder = null
        if (!blob.size) {
          resolve(null)
          return
        }
        resolve({ blob, mimeType: blob.type || mimeType, durationMs })
      }

      if (recorder.state === 'inactive') {
        finish()
        return
      }

      recorder.onstop = () => finish()
      try {
        recorder.stop()
      } catch {
        finish()
      }
    })
  }

  private releaseStream() {
    this.stream?.getTracks().forEach((track) => track.stop())
    this.stream = null
  }
}
