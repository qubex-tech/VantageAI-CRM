import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

describe('roleplay agent dispatch', () => {
  it('dispatches the worker after the room is created, because token dispatch is ignored for an existing room', () => {
    const session = readFileSync(path.join(process.cwd(), 'src/lib/roleplay/session.ts'), 'utf8')
    const livekit = readFileSync(path.join(process.cwd(), 'src/lib/roleplay/livekit.ts'), 'utf8')
    expect(session).toContain('await createRoleplayRoom(roomName)')
    expect(session).toContain('await dispatchRoleplayAgent(roomName, session.id)')
    expect(session.indexOf('await createRoleplayRoom(roomName)')).toBeLessThan(
      session.indexOf('await dispatchRoleplayAgent(roomName, session.id)')
    )
    expect(livekit).toContain('createDispatch')
    expect(livekit).toContain('sessionId')
  })
})
