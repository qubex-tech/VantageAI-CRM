import { ReactNode } from 'react'
import { PortalSidebar } from '@/components/portal/PortalSidebar'
import { RetellChatWidgetWrapper } from '@/components/portal/RetellChatWidgetWrapper'

/** Always fresh session + Retell agent id from DB (no static cache of layout shell). */
export const dynamic = 'force-dynamic'

/**
 * Portal Layout
 * Separate layout for patient portal with sidebar navigation
 */
export default function PortalLayout({
  children,
}: {
  children: ReactNode
}) {
  return (
    <div className="min-h-screen bg-vantage-cream">
      <PortalSidebar />
      {/* Main content area with sidebar spacing */}
      <div className="md:ml-64 pt-14 md:pt-0">
        {children}
      </div>
      {/* Retell Chat Widget - appears on all portal pages */}
      <RetellChatWidgetWrapper />
    </div>
  )
}
