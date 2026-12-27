import { describe, expect, it } from 'vitest'
import {
  extensionForMime,
  filenameForSegment,
  pickRecorderMimeType,
} from '@/lib/aria/web-recorder'

describe('aria web recorder helpers', () => {
  it('prefers opus webm when the browser supports it', () => {
    const mime = pickRecorderMimeType((type) => type === 'audio/webm;codecs=opus' || type === 'audio/mp4')
    expect(mime).toBe('audio/webm;codecs=opus')
  })

  it('falls back to mp4 for Safari-style recorders', () => {
    const mime = pickRecorderMimeType((type) => type === 'audio/mp4')
    expect(mime).toBe('audio/mp4')
  })

  it('names uploaded segments from the recorder mime type', () => {
    expect(extensionForMime('audio/webm;codecs=opus')).toBe('webm')
    expect(extensionForMime('audio/mp4')).toBe('m4a')
    expect(filenameForSegment('dictation', 'audio/ogg')).toBe('aria-dictation.ogg')
  })
})
