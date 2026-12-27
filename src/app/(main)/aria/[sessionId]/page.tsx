import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth-server'
import { AriaSessionWorkspace } from '@/components/aria/AriaSessionWorkspace'

export const dynamic = 'force-dynamic'

export default async function AriaSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ sessionId: string }>
  searchParams: Promise<{ start?: string; kind?: string; capture?: string }>
}) {
  const user = await requireAuthenticatedUser()
  if (!user.practiceId) redirect('/dashboard')

  const { sessionId } = await params
  const query = await searchParams

  return (
    <AriaSessionWorkspace
      sessionId={sessionId}
      autoStart={query.start === '1'}
      capture={query.capture === 'ring' ? 'ring' : 'mic'}
      kind={query.kind === 'dictation' ? 'dictation' : 'ambient'}
    />
  )
}
