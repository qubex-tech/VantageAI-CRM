/**
 * Session-scoped MCP invocation for internal agents such as Healix.
 * Practice and actor always come from the authenticated staff session.
 */

import { randomUUID } from 'crypto'
import { invokeTool, listToolsForPurpose } from './registry'
import type { RequestContext } from './handlers'

export interface InternalAgentSession {
  practiceId: string
  userId: string
  role?: string | null
  purpose?: string
}

export function staffMcpContext(session: InternalAgentSession): RequestContext {
  return {
    requestId: randomUUID(),
    actorId: session.userId,
    actorType: 'user',
    purpose: session.purpose || 'staff_ops',
    allowUnmasked: true,
    practiceId: session.practiceId,
  }
}

export async function invokeInternalTool(
  toolName: string,
  input: unknown,
  session: InternalAgentSession
) {
  if (!session.practiceId || !session.userId) {
    return {
      output: {},
      error: { code: 'UNAUTHORIZED', message: 'Staff session is required' },
    }
  }
  return invokeTool(toolName, input ?? {}, {
    ...staffMcpContext(session),
    logRoute: 'healix-internal',
    logSource: 'in_process',
  })
}

export function listInternalTools(purpose = 'staff_ops') {
  return listToolsForPurpose(purpose)
}
