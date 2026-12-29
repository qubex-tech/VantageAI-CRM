import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth-server'
import { isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { RoleplayStaffApp } from '@/components/roleplay/RoleplayStaffApp'

export const dynamic = 'force-dynamic'

export default async function RoleplayHomePage() {
  const user = await requireAuthenticatedUser()
  if (!user.practiceId) redirect('/dashboard')
  if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
    redirect('/settings?tab=ai-configuration')
  }
  return <RoleplayStaffApp />
}
