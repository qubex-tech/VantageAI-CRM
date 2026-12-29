import { prisma } from '@/lib/db'

export async function staffOwnsTestSession(sessionId: string, practiceId: string, userId: string) {
  return prisma.roleplaySession.findFirst({
    where: {
      id: sessionId,
      practiceId,
      isTest: true,
      assignment: { learnerType: 'user', learnerId: userId },
    },
    select: { id: true },
  })
}
