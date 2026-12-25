'use client'

import { cn } from '@/lib/utils'
import type { DashboardRangeKey } from '@/lib/analytics/dashboardDateRange'

const OPTIONS: { value: DashboardRangeKey; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
]

interface DashboardDateRangeToggleProps {
  range: DashboardRangeKey
  onRangeChange: (range: DashboardRangeKey) => void
}

export function DashboardDateRangeToggle({
  range,
  onRangeChange,
}: DashboardDateRangeToggleProps) {
  return (
    <div className="inline-flex flex-wrap items-center rounded-full border border-vantage-border bg-vantage-surface p-1 shadow-sm shrink-0">
      {OPTIONS.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onRangeChange(option.value)}
          className={cn(
            'rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
            range === option.value
              ? 'bg-vantage-forest text-white shadow-sm'
              : 'text-vantage-stone hover:text-vantage-ink'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
