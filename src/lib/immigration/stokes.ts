import { prisma } from '@/lib/db'
import { getPlaybook } from './playbooks'
import { buildStokesCompare } from './scoring'
import type { StokesComparePayload, TranscriptTurn } from './types'

/**
 * Build side-by-side Stokes comparison for the two most recent completed
 * stokes_solo sessions on a matter (applicant vs spouse).
 */
export async function buildMatterStokesCompare(
  practiceId: string,
  matterId: string
): Promise<StokesComparePayload | null> {
  const sessions = await prisma.immRehearsalSession.findMany({
    where: {
      practiceId,
      matterId,
      playbookId: 'stokes_solo',
      status: 'completed',
    },
    include: { party: true },
    orderBy: { endedAt: 'desc' },
  })

  const byRole = new Map<string, (typeof sessions)[number]>()
  for (const s of sessions) {
    if (!byRole.has(s.party.role)) byRole.set(s.party.role, s)
  }

  const left = byRole.get('applicant')
  const right = byRole.get('spouse') || byRole.get('petitioner')
  if (!left || !right) return null

  const playbook = getPlaybook('stokes_solo')
  return buildStokesCompare({
    leftPartyId: left.partyId,
    rightPartyId: right.partyId,
    leftSessionId: left.id,
    rightSessionId: right.id,
    leftTurns: (left.transcriptJson as TranscriptTurn[]) || [],
    rightTurns: (right.transcriptJson as TranscriptTurn[]) || [],
    questions: playbook.questions,
  })
}
