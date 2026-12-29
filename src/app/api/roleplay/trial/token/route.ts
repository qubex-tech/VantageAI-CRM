import { randomUUID } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireAuth } from '@/lib/middleware'
import {
  immigrationDisabledResponse,
  isImmigrationRehearsalEnabled,
} from '@/lib/immigration/enabled'
import { createTrialParticipantToken, livekitTrialConfigured } from '@/lib/roleplay/trial-token'

const bodySchema = z.object({
  language: z.enum(['en', 'es']).default('en'),
  engine: z.enum(['pipeline', 'realtime']).default('pipeline'),
  mode: z.enum(['practice', 'exam']).default('practice'),
  consent: z.literal(true),
})

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) {
      return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    }
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }
    if (!livekitTrialConfigured()) {
      return NextResponse.json(
        { error: 'LiveKit is not configured for this environment' },
        { status: 503 }
      )
    }

    const body = bodySchema.parse(await req.json())
    const roomName = `roleplay-trial-${randomUUID()}`
    const identity = `staff-${user.id}`
    const token = await createTrialParticipantToken({
      identity,
      roomName,
      language: body.language,
      engine: body.engine,
      mode: body.mode,
    })

    return NextResponse.json({
      url: process.env.LIVEKIT_URL,
      token,
      roomName,
      language: body.language,
      engine: body.engine,
      mode: body.mode,
    })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: 'Validation error' }, { status: 400 })
    }
    const message = error instanceof Error ? error.message : 'Failed to start trial'
    const status = message === 'Unauthorized' ? 401 : 500
    return NextResponse.json({ error: message }, { status })
  }
}
