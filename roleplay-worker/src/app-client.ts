import { createHmac, randomUUID } from 'node:crypto'

function appBase() {
  return (process.env.ROLEPLAY_APP_URL || process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000').replace(/\/$/, '')
}

function secret() {
  const value = process.env.ROLEPLAY_WORKER_SECRET?.trim()
  if (!value) throw new Error('ROLEPLAY_WORKER_SECRET is not set')
  return value
}

function sign(method: string, path: string, body: string) {
  const timestamp = String(Date.now())
  const nonce = randomUUID()
  const signature = createHmac('sha256', secret())
    .update(`${timestamp}.${nonce}.${method}.${path}.${body}`)
    .digest('hex')
  return { timestamp, nonce, signature }
}

export async function workerFetch(method: 'GET' | 'POST', path: string, body?: unknown) {
  const payload = body === undefined ? '' : JSON.stringify(body)
  const signed = sign(method, path, payload)
  const response = await fetch(`${appBase()}${path}`, {
    method,
    headers: {
      'content-type': 'application/json',
      'x-roleplay-timestamp': signed.timestamp,
      'x-roleplay-nonce': signed.nonce,
      'x-roleplay-signature': signed.signature,
    },
    body: method === 'GET' ? undefined : payload,
  })
  if (!response.ok) {
    throw new Error(`Roleplay worker request failed: ${response.status}`)
  }
  return response.json()
}
