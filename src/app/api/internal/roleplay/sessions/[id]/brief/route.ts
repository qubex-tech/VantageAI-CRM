import { NextRequest, NextResponse } from 'next/server'
import { characterBriefForWorker } from '@/lib/roleplay/session'
import { readSignedWorkerRequest } from '@/lib/roleplay/internal-request'

type Ctx = { params: Promise<{ id: string }> }

export async function GET(req: NextRequest, ctx: Ctx) {
  const { id } = await ctx.params
  const signed = await readSignedWorkerRequest(req, `/api/internal/roleplay/sessions/${id}/brief`)
  if ('response' in signed) return signed.response
  const brief = await characterBriefForWorker(id)
  if (!brief) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  return NextResponse.json(brief)
}
