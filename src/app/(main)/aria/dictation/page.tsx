import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth-server'
import { AriaDictationPicker } from '@/components/aria/AriaDictationPicker'

export const dynamic = 'force-dynamic'

export default async function AriaDictationPage() {
  const user = await requireAuthenticatedUser()
  if (!user.practiceId) redirect('/dashboard')

  return <AriaDictationPicker />
}
