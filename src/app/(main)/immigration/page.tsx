import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth-server'
import { isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { ImmigrationHome } from '@/components/immigration/ImmigrationHome'

export const dynamic = 'force-dynamic'

export default async function ImmigrationPage() {
  const user = await requireAuthenticatedUser()
  if (!user.practiceId) redirect('/dashboard')
  if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
    redirect('/settings?tab=ai-configuration')
  }

  return <ImmigrationHome />
}
