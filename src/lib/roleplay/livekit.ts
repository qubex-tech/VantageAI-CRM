import { AccessToken, AgentDispatchClient, EgressClient, EncodedFileOutput, RoomServiceClient, S3Upload } from 'livekit-server-sdk'
import { RoomAgentDispatch, RoomConfiguration } from '@livekit/protocol'
import { TRIAL_AGENT_NAME } from './trial-scenario'

export function livekitConfigured(): boolean {
  return Boolean(
    process.env.LIVEKIT_URL?.trim() &&
      process.env.LIVEKIT_API_KEY?.trim() &&
      process.env.LIVEKIT_API_SECRET?.trim()
  )
}

function livekitHost(): string {
  const url = process.env.LIVEKIT_URL?.trim()
  if (!url) throw new Error('LiveKit is not configured')
  return url.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:')
}

function credentials() {
  const apiKey = process.env.LIVEKIT_API_KEY?.trim()
  const apiSecret = process.env.LIVEKIT_API_SECRET?.trim()
  if (!apiKey || !apiSecret) throw new Error('LiveKit is not configured')
  return { apiKey, apiSecret }
}

export async function createRoleplayRoom(roomName: string): Promise<void> {
  const { apiKey, apiSecret } = credentials()
  const rooms = new RoomServiceClient(livekitHost(), apiKey, apiSecret)
  await rooms.createRoom({ name: roomName, emptyTimeout: 120, departureTimeout: 120 })
}

function roleplayAgentName() {
  return process.env.LIVEKIT_AGENT_NAME?.trim() || TRIAL_AGENT_NAME
}

/**
 * Token room configuration is ignored when the room already exists.
 * Dispatch the worker explicitly after the room is created.
 */
export async function closeRoleplayRoom(roomName: string | null | undefined): Promise<void> {
  if (!roomName || !livekitConfigured()) return
  const { apiKey, apiSecret } = credentials()
  const rooms = new RoomServiceClient(livekitHost(), apiKey, apiSecret)
  await rooms.deleteRoom(roomName)
}

export async function dispatchRoleplayAgent(roomName: string, sessionId: string): Promise<void> {
  const { apiKey, apiSecret } = credentials()
  const dispatches = new AgentDispatchClient(livekitHost(), apiKey, apiSecret)
  const agentName = roleplayAgentName()
  const existing = await dispatches.listDispatch(roomName)
  for (const dispatch of existing) {
    if (dispatch.agentName === agentName && dispatch.id) {
      await dispatches.deleteDispatch(dispatch.id, roomName)
    }
  }
  await dispatches.createDispatch(roomName, agentName, {
    metadata: JSON.stringify({ sessionId }),
  })
}

export async function createLearnerToken(input: {
  identity: string
  roomName: string
  sessionId: string
}): Promise<string> {
  const { apiKey, apiSecret } = credentials()
  const token = new AccessToken(apiKey, apiSecret, {
    identity: input.identity,
    ttl: '30m',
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
        agentName: roleplayAgentName(),
        metadata: JSON.stringify({ sessionId: input.sessionId }),
      }),
    ],
  })
  return token.toJwt()
}

function recordingOutput(key: string): EncodedFileOutput | null {
  const bucket = process.env.ROLEPLAY_RECORDINGS_BUCKET?.trim()
  const accessKey = process.env.ROLEPLAY_RECORDINGS_ACCESS_KEY?.trim()
  const secret = process.env.ROLEPLAY_RECORDINGS_SECRET?.trim()
  if (!bucket || !accessKey || !secret) return null
  return new EncodedFileOutput({
    filepath: key,
    output: {
      case: 's3',
      value: new S3Upload({
        accessKey,
        secret,
        bucket,
        region: process.env.ROLEPLAY_RECORDINGS_REGION?.trim() || 'us-east-1',
        endpoint: process.env.ROLEPLAY_RECORDINGS_ENDPOINT?.trim() || undefined,
      }),
    },
  })
}

export async function startRoleplayRecording(roomName: string, key: string): Promise<string | null> {
  const output = recordingOutput(key)
  if (!output) return null
  const { apiKey, apiSecret } = credentials()
  const egress = new EgressClient(livekitHost(), apiKey, apiSecret)
  const info = await egress.startRoomCompositeEgress(roomName, output, { audioOnly: true })
  return info.egressId || null
}

export async function stopRoleplayRecording(egressId: string | null | undefined): Promise<void> {
  if (!egressId) return
  const { apiKey, apiSecret } = credentials()
  const egress = new EgressClient(livekitHost(), apiKey, apiSecret)
  await egress.stopEgress(egressId)
}
