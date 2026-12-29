import { AccessToken } from 'livekit-server-sdk'
import { RoomAgentDispatch, RoomConfiguration } from '@livekit/protocol'
import {
  TRIAL_AGENT_NAME,
  type TrialEngine,
  type TrialLanguage,
  type TrialMode,
} from './trial-scenario'

export type TrialTokenInput = {
  identity: string
  roomName: string
  language: TrialLanguage
  engine: TrialEngine
  mode: TrialMode
}

export function livekitTrialConfigured(): boolean {
  return Boolean(
    process.env.LIVEKIT_URL?.trim() &&
      process.env.LIVEKIT_API_KEY?.trim() &&
      process.env.LIVEKIT_API_SECRET?.trim()
  )
}

export async function createTrialParticipantToken(input: TrialTokenInput): Promise<string> {
  const apiKey = process.env.LIVEKIT_API_KEY?.trim()
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim()
  if (!apiKey || !apiSecret) {
    throw new Error('LiveKit is not configured')
  }

  const token = new AccessToken(apiKey, apiSecret, {
    identity: input.identity,
    ttl: '20m',
  })
  token.addGrant({
    roomJoin: true,
    room: input.roomName,
    canPublish: true,
    canSubscribe: true,
    canPublishData: true,
  })
  token.roomConfig = new RoomConfiguration({
    agents: [
      new RoomAgentDispatch({
        agentName: process.env.LIVEKIT_AGENT_NAME?.trim() || TRIAL_AGENT_NAME,
        metadata: JSON.stringify({
          language: input.language,
          engine: input.engine,
          mode: input.mode,
        }),
      }),
    ],
  })
  return token.toJwt()
}
