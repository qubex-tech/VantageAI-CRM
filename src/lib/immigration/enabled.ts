import { prisma } from '@/lib/db'

export async function isImmigrationRehearsalEnabled(
  practiceId: string | null | undefined
): Promise<boolean> {
  if (!practiceId) return false
  const settings = await prisma.practiceSettings.findUnique({
    where: { practiceId },
    select: { immigrationRehearsalEnabled: true },
  })
  return Boolean(settings?.immigrationRehearsalEnabled)
}

export function immigrationDisabledResponse() {
  return {
    error: 'Immigration Interview Rehearsal is not enabled for this practice',
    code: 'IMMIGRATION_REHEARSAL_DISABLED' as const,
  }
}
