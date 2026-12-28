/**
 * Voice session harness for immigration rehearsal.
 * Uses Retell web calls when configured; otherwise a fully mockable interactive engine.
 */

import { prisma } from '@/lib/db'

export type VoiceHarnessMode = 'mock' | 'retell'

export async function resolveVoiceProvider(
  practiceId: string,
  requested?: 'mock' | 'retell'
): Promise<VoiceHarnessMode> {
  if (requested === 'mock') return 'mock'
  if (requested === 'retell') {
    const ok = await hasRetellWebCallConfig(practiceId)
    return ok ? 'retell' : 'mock'
  }
  const ok = await hasRetellWebCallConfig(practiceId)
  return ok ? 'retell' : 'mock'
}

export async function hasRetellWebCallConfig(practiceId: string): Promise<boolean> {
  const integration = await prisma.retellIntegration.findUnique({
    where: { practiceId },
    select: {
      apiKey: true,
      isActive: true,
      immigrationRehearsalAgentId: true,
      immigrationRehearsalPublicKey: true,
      portalChatPublicKey: true,
      agentId: true,
    },
  })
  if (!integration?.isActive || !integration.apiKey) return false
  const agentId = integration.immigrationRehearsalAgentId || integration.agentId
  const publicKey =
    integration.immigrationRehearsalPublicKey || integration.portalChatPublicKey
  return Boolean(agentId && publicKey)
}

/**
 * Create a Retell web call access token when configured.
 * Returns null when falling back to mock harness.
 */
export async function createRetellWebCallSession(opts: {
  practiceId: string
  sessionId: string
  metadata?: Record<string, string>
}): Promise<{
  provider: 'retell'
  callId: string
  accessToken: string
  agentId: string
  publicKey: string
} | null> {
  const integration = await prisma.retellIntegration.findUnique({
    where: { practiceId: opts.practiceId },
  })
  if (!integration?.isActive || !integration.apiKey) return null

  const agentId = integration.immigrationRehearsalAgentId || integration.agentId
  const publicKey =
    integration.immigrationRehearsalPublicKey || integration.portalChatPublicKey
  if (!agentId || !publicKey) return null

  try {
    const res = await fetch('https://api.retellai.com/v2/create-web-call', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${integration.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        agent_id: agentId,
        metadata: {
          imm_session_id: opts.sessionId,
          practice_id: opts.practiceId,
          ...(opts.metadata || {}),
        },
      }),
    })
    if (!res.ok) {
      console.error('Retell create-web-call failed', await res.text())
      return null
    }
    const data = (await res.json()) as {
      call_id: string
      access_token: string
    }
    return {
      provider: 'retell',
      callId: data.call_id,
      accessToken: data.access_token,
      agentId,
      publicKey,
    }
  } catch (err) {
    console.error('Retell create-web-call error', err)
    return null
  }
}
