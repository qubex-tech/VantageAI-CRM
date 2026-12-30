import type { ReactNode } from 'react'

export default function RoleplayPortalLayout({ children }: { children: ReactNode }) {
  return <div className="min-h-[100dvh] bg-vantage-cream text-vantage-ink">{children}</div>
}
