import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth-server'
import { isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { RoleplayLearnerSession } from '@/components/roleplay/RoleplayLearnerSession'

export const dynamic = 'force-dynamic'

export default async function RoleplayPreviewPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const user = await requireAuthenticatedUser()
  if (!user.practiceId) redirect('/dashboard')
  if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
    redirect('/settings?tab=ai-configuration')
  }
  const { sessionId } = await params
  return (
    <RoleplayLearnerSession
      sessionId={sessionId}
      apiBase="/api/roleplay/preview"
      debriefPath={`/roleplay/preview/${sessionId}`}
    />
  )
}
