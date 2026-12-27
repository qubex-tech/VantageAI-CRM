import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth-server'
import { AriaHome } from '@/components/aria/AriaHome'

export const dynamic = 'force-dynamic'

export default async function AriaPage() {
  const user = await requireAuthenticatedUser()
  if (!user.practiceId) redirect('/dashboard')

  return <AriaHome />
}
