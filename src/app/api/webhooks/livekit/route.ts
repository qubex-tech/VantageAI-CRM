import { NextRequest, NextResponse } from 'next/server'
import { WebhookReceiver } from 'livekit-server-sdk'
import { prisma } from '@/lib/db'
import { finishRoleplaySession, markDisconnected } from '@/lib/roleplay/session'

export async function POST(req: NextRequest) {
  const apiKey = process.env.LIVEKIT_API_KEY?.trim()
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim()
  if (!apiKey || !apiSecret) return NextResponse.json({ error: 'Not configured' }, { status: 503 })

  const body = await req.text()
  const receiver = new WebhookReceiver(apiKey, apiSecret)
  let event
  try {
    event = await receiver.receive(body, req.headers.get('authorization') || undefined)
  } catch {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const roomName = event.room?.name
  if (!roomName?.startsWith('roleplay-')) return NextResponse.json({ ok: true })
  const session = await prisma.roleplaySession.findFirst({
    where: { roomName },
    select: { id: true, practiceId: true },
  })
  if (!session) return NextResponse.json({ ok: true })

  if (event.event === 'participant_left' || event.event === 'room_finished') {
    await markDisconnected(session.id)
  }
  if (event.event === 'egress_ended' && event.egressInfo?.fileResults?.[0]?.filename) {
    await prisma.roleplaySession.updateMany({
      where: { id: session.id, practiceId: session.practiceId },
      data: { recordingKey: event.egressInfo.fileResults[0].filename },
    })
  }
  if (event.event === 'room_finished') {
    await finishRoleplaySession(session.id, 'lost_connection')
  }
  return NextResponse.json({ ok: true })
}
