import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth-server'
import { isImmigrationRehearsalEnabled } from '@/lib/immigration/enabled'
import { ImmigrationMatterDetail } from '@/components/immigration/ImmigrationMatterDetail'

export const dynamic = 'force-dynamic'

export default async function ImmigrationMatterPage({
  params,
}: {
  params: Promise<{ matterId: string }>
}) {
  const user = await requireAuthenticatedUser()
  if (!user.practiceId) redirect('/dashboard')
  if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
    redirect('/settings?tab=ai-configuration')
  }

  const { matterId } = await params
  return <ImmigrationMatterDetail matterId={matterId} />
}
