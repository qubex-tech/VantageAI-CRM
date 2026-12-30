import { RoleplayLearnerDebrief } from '@/components/roleplay/RoleplayLearnerSession'

export default async function RoleplayPortalDebriefPage({ params }: { params: Promise<{ sessionId: string }> }) {
  const { sessionId } = await params
  return <RoleplayLearnerDebrief sessionId={sessionId} apiBase="/api/portal/roleplay" retryBase="/portal/roleplay" />
}
