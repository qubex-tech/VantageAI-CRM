import { ReactNode } from 'react'
import { headers } from 'next/headers'
import { PortalSidebar } from '@/components/portal/PortalSidebar'
import { RetellChatWidgetWrapper } from '@/components/portal/RetellChatWidgetWrapper'

/** Always fresh session + Retell agent id from DB (no static cache of layout shell). */
export const dynamic = 'force-dynamic'

/**
 * Portal Layout
 * Medical patient portal chrome by default; immigration rehearsal uses its own shell
 * (see /portal/rehearsal/layout.tsx) and skips medical sidebar/chat.
 */
export default async function PortalLayout({
  children,
}: {
  children: ReactNode
}) {
  const headerStore = await headers()
  const pathname =
    headerStore.get('x-pathname') ||
    headerStore.get('x-invoke-path') ||
    headerStore.get('x-matched-path') ||
    ''
  const isRehearsal = pathname.startsWith('/portal/rehearsal') || pathname.startsWith('/portal/roleplay')

  if (isRehearsal) {
    return <>{children}</>
  }

  return (
    <div className="min-h-screen bg-vantage-cream">
      <PortalSidebar />
      <div className="md:ml-64 pt-14 md:pt-0">{children}</div>
      <RetellChatWidgetWrapper />
    </div>
  )
}
