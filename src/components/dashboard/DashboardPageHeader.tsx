'use client'

interface DashboardPageHeaderProps {
  userName: string
  rangeLabel: string
}

export function DashboardPageHeader({ userName, rangeLabel }: DashboardPageHeaderProps) {
  return (
    <p className="pt-5 mb-5 text-sm text-vantage-stone">
      Welcome back, {userName}
      <span className="text-vantage-border mx-2">·</span>
      <span className="text-vantage-muted">{rangeLabel}</span>
    </p>
  )
}
