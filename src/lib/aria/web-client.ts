import type { AriaMode, AriaSessionStatus, AriaSoapNote } from '@/lib/aria/types'

export type AriaWebPatient = {
  id: string
  name: string
  firstName?: string | null
  lastName?: string | null
  dateOfBirth?: string | null
  primaryPhone?: string | null
}

export type AriaWebSession = {
  id: string
  practiceId: string
  patientId: string
  appointmentId: string | null
  providerUserId: string
  mode: AriaMode
  status: AriaSessionStatus
  consentAt: string | null
  startedAt: string
  endedAt: string | null
  transcript: string | null
  soap: AriaSoapNote
  patientNoteId: string | null
  ehrDocumentReferenceId: string | null
  ehrWritebackStatus: string | null
  ehrWritebackError: string | null
  error: string | null
  createdAt: string
  updatedAt: string
  chunkCount?: number
  patient: AriaWebPatient | null
}

export type AriaScheduleAppointment = {
  id: string
  startTime: string
  endTime: string
  visitType: string | null
  reason: string | null
  status: string
  timezone: string | null
  patient: AriaWebPatient
}

export class AriaApiError extends Error {
  status: number
  code?: string

  constructor(message: string, status: number, code?: string) {
    super(message)
    this.name = 'AriaApiError'
    this.status = status
    this.code = code
  }
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  try {
    const data = (await res.json()) as Record<string, unknown>
    return data && typeof data === 'object' ? data : {}
  } catch {
    return {}
  }
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  const res = await fetch(input, {
    credentials: 'include',
    ...init,
  })
  const data = await readJson(res)
  if (!res.ok) {
    const message = typeof data.error === 'string' ? data.error : 'Aria request failed'
    const code = typeof data.code === 'string' ? data.code : undefined
    throw new AriaApiError(message, res.status, code)
  }
  return data as T
}

export function fetchAriaFeatures() {
  return request<{ ariaScribeEnabled: boolean; userId: string }>('/api/scribe/features')
}

export function fetchAriaSchedule(date?: string) {
  const query = date ? `?date=${encodeURIComponent(date)}` : ''
  return request<{ date: string; appointments: AriaScheduleAppointment[] }>(`/api/scribe/schedule${query}`)
}

export function fetchAriaSessions(params?: { patientId?: string; status?: string }) {
  const search = new URLSearchParams()
  if (params?.patientId) search.set('patientId', params.patientId)
  if (params?.status) search.set('status', params.status)
  const query = search.toString()
  return request<{ sessions: AriaWebSession[] }>(`/api/scribe/sessions${query ? `?${query}` : ''}`)
}

export function fetchAriaSession(id: string) {
  return request<{ session: AriaWebSession }>(`/api/scribe/sessions/${id}`)
}

export function createAriaSession(payload: {
  patientId: string
  appointmentId?: string | null
  mode?: AriaMode
  consent: true
}) {
  return request<{ session: AriaWebSession }>('/api/scribe/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

function audioForm(params: {
  blob: Blob
  kind: 'ambient' | 'dictation'
  durationMs?: number
  filename: string
}) {
  const form = new FormData()
  form.append('file', params.blob, params.filename)
  form.append('kind', params.kind)
  if (params.durationMs != null) form.append('durationMs', String(params.durationMs))
  return form
}

export function uploadAriaChunk(params: {
  sessionId: string
  blob: Blob
  kind: 'ambient' | 'dictation'
  durationMs?: number
  filename: string
}) {
  return request<{
    chunk: { id: string; seq: number; kind: string; transcript?: string }
    transcript?: string
  }>(`/api/scribe/sessions/${params.sessionId}/chunks`, {
    method: 'POST',
    body: audioForm(params),
  })
}

export function finalizeAriaSession(params: {
  sessionId: string
  blob: Blob
  kind: 'ambient' | 'dictation'
  durationMs?: number
  filename: string
}) {
  return request<{ session: AriaWebSession }>(`/api/scribe/sessions/${params.sessionId}/finalize`, {
    method: 'POST',
    body: audioForm(params),
  })
}

export function stopAriaSession(sessionId: string) {
  return request<{ session: AriaWebSession }>(`/api/scribe/sessions/${sessionId}/stop`, {
    method: 'POST',
  })
}

export function processAriaSession(sessionId: string) {
  return request<{ session: AriaWebSession }>(`/api/scribe/sessions/${sessionId}/process`, {
    method: 'POST',
  })
}

export function patchAriaNote(sessionId: string, soap: Partial<AriaSoapNote>) {
  return request<{ session: AriaWebSession }>(`/api/scribe/sessions/${sessionId}/note`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(soap),
  })
}

export function signAriaSession(sessionId: string) {
  return request<{ session: AriaWebSession }>(`/api/scribe/sessions/${sessionId}/sign`, {
    method: 'POST',
  })
}

export function discardAriaSession(sessionId: string) {
  return request<{ session: AriaWebSession }>(`/api/scribe/sessions/${sessionId}/discard`, {
    method: 'POST',
  })
}

export async function searchAriaPatients(search: string) {
  const query = new URLSearchParams({ search, limit: '20' })
  const data = await request<{
    patients: Array<{
      id: string
      name: string
      firstName?: string | null
      lastName?: string | null
      primaryPhone?: string | null
      phone?: string | null
    }>
  }>(`/api/patients?${query.toString()}`)

  return data.patients.map((patient) => ({
    id: patient.id,
    name:
      [patient.firstName, patient.lastName].filter(Boolean).join(' ').trim() || patient.name,
    primaryPhone: patient.primaryPhone || patient.phone || null,
  }))
}

export const ARIA_CONTINUE_STATUSES: AriaSessionStatus[] = [
  'recording',
  'uploading',
  'transcribing',
  'generating',
  'ready_for_review',
  'failed',
]
