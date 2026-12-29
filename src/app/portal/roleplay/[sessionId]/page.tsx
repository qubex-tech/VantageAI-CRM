import { RoleplayLearnerSession } from '@/components/roleplay/RoleplayLearnerSession'

export default async function RoleplayPortalSessionPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  return (
    <RoleplayLearnerSession
      sessionId={sessionId}
      apiBase="/api/portal/roleplay"
      debriefPath={`/portal/roleplay/${sessionId}/debrief`}
    />
  )
}
