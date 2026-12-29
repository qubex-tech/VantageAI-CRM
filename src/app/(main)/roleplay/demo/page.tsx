import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth-server'
import { isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { RoleplayDemoClient } from './RoleplayDemoClient'

export const dynamic = 'force-dynamic'

export default async function RoleplayDemoPage() {
  const user = await requireAuthenticatedUser()
  if (!user.practiceId) redirect('/dashboard')
  if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
    redirect('/settings?tab=ai-configuration')
  }

  return <RoleplayDemoClient />
}
