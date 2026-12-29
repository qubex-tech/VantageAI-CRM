import { NextRequest, NextResponse } from 'next/server'
import { verifyWorkerRequest, workerSecret } from './worker-auth'

export async function readSignedWorkerRequest(req: NextRequest, path: string) {
  const secret = workerSecret()
  if (!secret) {
    return { response: NextResponse.json({ error: 'Worker signing is not configured' }, { status: 503 }) }
  }
  const body = req.method === 'GET' ? '' : await req.text()
  const ok = verifyWorkerRequest({
    secret,
    timestamp: req.headers.get('x-roleplay-timestamp'),
    nonce: req.headers.get('x-roleplay-nonce'),
    signature: req.headers.get('x-roleplay-signature'),
    method: req.method,
    path,
    body,
  })
  if (!ok) return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  return { body }
}
