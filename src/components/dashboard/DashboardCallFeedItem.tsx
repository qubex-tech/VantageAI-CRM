'use client'

import Link from 'next/link'
import { formatDistanceToNow } from 'date-fns'
import { Building2, Mail, Phone, PhoneForwarded, PhoneOff, Shield, Stethoscope } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CallFeedItem, CallFeedPatientType } from '@/lib/dashboard/callFeed'

export interface DashboardCallFeedItemProps {
  item: CallFeedItem
  practiceId: string
  timeZone: string
}

const TRANSFER_BADGE: Record<
  CallFeedItem['transferStatus'],
  { label: string; className: string; Icon: typeof Phone }
> = {
  none: {
    label: 'Not transferred',
    className: 'bg-vantage-surface text-vantage-stone border border-vantage-border',
    Icon: Phone,
  },
  successful: {
    label: 'Transferred',
    className: 'bg-orange-50 text-orange-500',
    Icon: PhoneForwarded,
  },
  unsuccessful: {
    label: 'Failed transfer',
    className: 'bg-red-50 text-red-700',
    Icon: PhoneOff,
  },
}

const PATIENT_TYPE_BADGE: Record<CallFeedPatientType, string> = {
  'New Patient': 'bg-vantage-pale text-vantage-forest border border-vantage-pale-border',
  'Existing Patient': 'bg-sky-50 text-sky-700',
  Other: 'bg-vantage-surface text-vantage-stone border border-vantage-border',
}

function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  const remaining = seconds % 60
  return remaining === 0 ? `${minutes}m` : `${minutes}m ${remaining}s`
}

function formatClock(startedAt: string, timeZone: string): string {
  return new Date(startedAt).toLocaleTimeString('en-US', {
    timeZone,
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function DashboardCallFeedItem({
  item,
  practiceId,
  timeZone,
}: DashboardCallFeedItemProps) {
  const badge = TRANSFER_BADGE[item.transferStatus]
  const BadgeIcon = badge.Icon
  const href = item.retellCallId
    ? `/calls/${encodeURIComponent(item.retellCallId)}?practiceId=${encodeURIComponent(practiceId)}`
    : null
  const relativeTime = formatDistanceToNow(new Date(item.startedAt), { addSuffix: true })

  const body = (
    <article
      className={cn(
        'rounded-[14px] border border-vantage-border bg-white p-4 shadow-card transition-shadow sm:p-5',
        href && 'hover:shadow-md',
        item.transferStatus === 'unsuccessful' && 'border-l-4 border-l-red-500'
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-semibold text-vantage-ink">
              {item.callerDisplayName}
            </h3>
            <span
              className={cn(
                'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                PATIENT_TYPE_BADGE[item.patientType]
              )}
            >
              {item.patientType}
            </span>
            {item.callerPhone && item.callerPhone !== item.callerDisplayName ? (
              <span className="text-xs text-vantage-muted">{item.callerPhone}</span>
            ) : null}
          </div>
          <p
            className={cn(
              'mt-1.5 text-sm leading-relaxed',
              item.summary ? 'text-vantage-stone' : 'text-vantage-muted italic'
            )}
          >
            {item.summary ?? 'Summary not available yet'}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
          {item.insuranceInfoUpdate ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
              <Shield className="h-3 w-3" />
              Insurance info update
            </span>
          ) : null}
          {item.medicalHistoryUpdate ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-xs font-medium text-teal-700">
              <Stethoscope className="h-3 w-3" />
              Medical history update
            </span>
          ) : null}
          {item.recordsRequestToPatient ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-xs font-medium text-violet-700">
              <Mail className="h-3 w-3" />
              Records to patient
            </span>
          ) : null}
          {item.recordsRequestToOtherOffice ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
              <Building2 className="h-3 w-3" />
              Records to other office
            </span>
          ) : null}
          {item.transferStatus !== 'none' ||
          (!item.insuranceInfoUpdate &&
            !item.medicalHistoryUpdate &&
            !item.recordsRequestToPatient &&
            !item.recordsRequestToOtherOffice) ? (
            <span
              title={item.transferOutcomeRaw ?? undefined}
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
                badge.className
              )}
            >
              <BadgeIcon className="h-3 w-3" />
              {badge.label}
            </span>
          ) : null}
          <p className="text-xs text-vantage-muted">
            {relativeTime}
            <span className="mx-1 text-vantage-border">·</span>
            {formatClock(item.startedAt, timeZone)}
            {item.durationSeconds != null ? (
              <>
                <span className="mx-1 text-vantage-border">·</span>
                {formatDuration(item.durationSeconds)}
              </>
            ) : null}
          </p>
        </div>
      </div>
    </article>
  )

  if (!href) return body

  return (
    <Link href={href} className="block rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-vantage-forest focus-visible:ring-offset-2">
      {body}
    </Link>
  )
}
