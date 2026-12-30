import { createHmac, timingSafeEqual } from 'crypto'

const MAX_SKEW_MS = 5 * 60 * 1000

export function workerSecret(): string | null {
  return process.env.ROLEPLAY_WORKER_SECRET?.trim() || null
}

export function signWorkerRequest(input: {
  secret: string
  timestamp: string
  nonce: string
  method: string
  path: string
  body: string
}): string {
  return createHmac('sha256', input.secret)
    .update(`${input.timestamp}.${input.nonce}.${input.method.toUpperCase()}.${input.path}.${input.body}`)
    .digest('hex')
}

export function verifyWorkerRequest(input: {
  secret: string
  timestamp: string | null
  nonce: string | null
  signature: string | null
  method: string
  path: string
  body: string
  nowMs?: number
}): boolean {
  if (!input.timestamp || !input.nonce || !input.signature) return false
  const timestamp = Number(input.timestamp)
  if (!Number.isFinite(timestamp)) return false
  if (Math.abs((input.nowMs ?? Date.now()) - timestamp) > MAX_SKEW_MS) return false
  const expected = signWorkerRequest({
    secret: input.secret,
    timestamp: input.timestamp,
    nonce: input.nonce,
    method: input.method,
    path: input.path,
    body: input.body,
  })
  const left = Buffer.from(expected)
  const right = Buffer.from(input.signature)
  return left.length === right.length && timingSafeEqual(left, right)
}
