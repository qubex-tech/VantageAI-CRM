'use client'

import { useState, useEffect, useCallback } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { CalendarDays, List, Search, X, Plus, RefreshCw, Calendar, Ban } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AppointmentsListView } from './AppointmentsListView'
import {
  AppointmentsCalendarView,
  type CalendarBlockOccurrenceView,
} from './AppointmentsCalendarView'
import { CalendarBlockForm } from './CalendarBlockForm'
import { formatEhrSyncStatusLine } from '@/lib/integrations/ehr/syncStatusDisplay'
import { patientMatchesSearch } from '@/lib/patient-search'

interface Appointment {
  id: string
  patient: {
    id: string | null
    name: string
    phone: string | null
    primaryPhone: string | null
  }
  startTime: Date
  endTime: Date | null
  visitType: string | null
  status: string
  reason: string | null
  isCalBooking?: boolean
  providerReference?: string | null
  providerName?: string | null
  odConfirmedLabel?: string | null
}

interface AppointmentsViewProps {
  initialAppointments: Appointment[]
  practitioners: Array<{
    id: string
    reference: string
    name: string
  }>
  openDentalActions?: boolean
}

type ViewMode = 'list' | 'week' | 'day'

function parseViewParam(raw: string | null): ViewMode {
  if (raw === 'week' || raw === 'day' || raw === 'list') return raw
  if (raw === 'calendar') return 'week'
  return 'day'
}

function parseLocalDateInput(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, (month || 1) - 1, day || 1, 0, 0, 0, 0)
}

function toLocalDateInputValue(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function AppointmentsView({
  initialAppointments,
  practitioners,
  openDentalActions = false,
}: AppointmentsViewProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    parseViewParam(searchParams?.get('view') ?? null)
  )
  const [appointments, setAppointments] = useState(initialAppointments)
  const [searchQuery, setSearchQuery] = useState(searchParams?.get('search') || '')
  const [statusFilter, setStatusFilter] = useState(searchParams?.get('status') || 'all')
  const [dateFilter, setDateFilter] = useState(searchParams?.get('date') || '')
  const [isSyncing, setIsSyncing] = useState(false)
  const [syncMessage, setSyncMessage] = useState<string | null>(null)
  const [syncStatusLine, setSyncStatusLine] = useState<string | null>(null)
  const [selectedPractitionerRefs, setSelectedPractitionerRefs] = useState<string[]>([])
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string | null>(null)
  const [calendarBlocks, setCalendarBlocks] = useState<CalendarBlockOccurrenceView[]>([])
  const [blockFormOpen, setBlockFormOpen] = useState(false)
  const [editingBlock, setEditingBlock] = useState<CalendarBlockOccurrenceView | null>(null)
  const [createBlockStart, setCreateBlockStart] = useState<Date | null>(null)
  const [createBlockEnd, setCreateBlockEnd] = useState<Date | null>(null)
  const [visibleRange, setVisibleRange] = useState<{ from: Date; to: Date } | null>(null)

  const loadCalendarBlocks = useCallback(async (from: Date, to: Date) => {
    try {
      const params = new URLSearchParams({
        from: from.toISOString(),
        to: to.toISOString(),
      })
      const res = await fetch(`/api/calendar-blocks?${params}`)
      if (!res.ok) return
      const data = await res.json()
      const blocks = (data.blocks || []).map((b: CalendarBlockOccurrenceView) => ({
        ...b,
        startTime: new Date(b.startTime),
        endTime: new Date(b.endTime),
      }))
      setCalendarBlocks(blocks)
    } catch {
      // non-fatal for appointments page
    }
  }, [])

  const handleVisibleRangeChange = useCallback((from: Date, to: Date) => {
    setVisibleRange((prev) => {
      if (
        prev &&
        prev.from.getTime() === from.getTime() &&
        prev.to.getTime() === to.getTime()
      ) {
        return prev
      }
      return { from, to }
    })
  }, [])

  useEffect(() => {
    if (!visibleRange) return
    loadCalendarBlocks(visibleRange.from, visibleRange.to)
  }, [visibleRange, loadCalendarBlocks])

  useEffect(() => {
    let cancelled = false
    fetch('/api/appointments/sync-ehr')
      .then((res) => (res.ok ? res.json() : null))
      .then((payload) => {
        if (cancelled || !payload?.status) return
        setSyncStatusLine(formatEhrSyncStatusLine(payload.status))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  // Update URL when filters change (Day is default — omit `view` for clean /appointments URLs)
  useEffect(() => {
    const params = new URLSearchParams()
    if (viewMode === 'list') params.set('view', 'list')
    if (viewMode === 'week') params.set('view', 'week')
    if (searchQuery) params.set('search', searchQuery)
    if (statusFilter !== 'all') params.set('status', statusFilter)
    if (dateFilter) params.set('date', dateFilter)
    
    const newUrl = params.toString() ? `?${params.toString()}` : ''
    router.replace(`/appointments${newUrl}`, { scroll: false })
  }, [viewMode, searchQuery, statusFilter, dateFilter, router])

  // Filter appointments
  useEffect(() => {
    let filtered = [...initialAppointments]

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase()
      filtered = filtered.filter(apt =>
        patientMatchesSearch(apt.patient, searchQuery) ||
        apt.visitType?.toLowerCase().includes(query) ||
        apt.reason?.toLowerCase().includes(query)
      )
    }

    // Status filter
    if (statusFilter !== 'all') {
      filtered = filtered.filter(apt => apt.status === statusFilter)
    }

    // Date filter (list view only). Week/day grids handle focus date internally.
    if (dateFilter && viewMode === 'list') {
      const filterDate = parseLocalDateInput(dateFilter)
      const startOfDay = new Date(filterDate)
      startOfDay.setHours(0, 0, 0, 0)
      const endOfDay = new Date(filterDate)
      endOfDay.setHours(23, 59, 59, 999)
      
      filtered = filtered.filter(apt => {
        const aptDate = new Date(apt.startTime)
        return aptDate >= startOfDay && aptDate <= endOfDay
      })
    }

    // Practitioner filter
    if (selectedPractitionerRefs.length > 0) {
      filtered = filtered.filter((apt) => {
        if (!apt.providerReference) return false
        return selectedPractitionerRefs.includes(apt.providerReference)
      })
    }

    setAppointments(filtered)
  }, [initialAppointments, searchQuery, statusFilter, dateFilter, selectedPractitionerRefs, viewMode])

  const clearFilters = () => {
    setSearchQuery('')
    setStatusFilter('all')
    setDateFilter('')
    setSelectedPractitionerRefs([])
  }

  const togglePractitioner = (reference: string) => {
    setSelectedPractitionerRefs((current) =>
      current.includes(reference)
        ? current.filter((item) => item !== reference)
        : [...current, reference]
    )
  }

  const setAllPractitioners = () => {
    setSelectedPractitionerRefs([])
  }

  const handleManualSync = async () => {
    if (isSyncing) return
    setIsSyncing(true)
    setSyncMessage(null)

    try {
      const response = await fetch('/api/appointments/sync-ehr', {
        method: 'POST',
      })
      const payload = await response.json()
      if (!response.ok) {
        throw new Error(payload?.error || 'Sync failed')
      }

      const result = payload?.result
      if (result?.status === 'skipped') {
        const reason = result.reason || 'unknown'
        setSyncMessage(`EHR sync skipped (${reason}).`)
      } else {
        const syncedCount = Number(result?.synced || 0)
        const createdCount = Number(result?.created || 0)
        const dayErrors = Number(result?.dayErrors || 0)
        const prunedCount = Number(result?.pruned || 0)
        const isOpenDental = result?.provider === 'opendental' || openDentalActions
        let message = `EHR sync complete. Synced ${syncedCount} appointment(s) (${createdCount} new).`
        if (prunedCount > 0) {
          message += ` Cleared ${prunedCount} stale appointment(s).`
        }
        if (dayErrors > 0) {
          message += isOpenDental
            ? ` ${dayErrors} appointment(s) failed — check Open Dental connection.`
            : ` ${dayErrors} day(s) failed — check EHR connection.`
        }
        if (syncedCount === 0 && prunedCount === 0) {
          message = isOpenDental
            ? 'EHR sync finished but no appointments were returned. Verify the Open Dental schedule for this date range.'
            : 'EHR sync finished but no appointments were returned. Verify ECW schedule and practitioner configuration.'
        }
        const insurance = result?.insuranceEnrich
        if (insurance && insurance.eligiblePatientCount > 0) {
          const parts: string[] = []
          if (insurance.enriched > 0) parts.push(`${insurance.enriched} insurance profile(s) updated`)
          if (insurance.partial > 0) parts.push(`${insurance.partial} partial`)
          if (insurance.queued > 0) parts.push(`${insurance.queued} queued for background sync`)
          if (insurance.skipped > 0) parts.push(`${insurance.skipped} skipped`)
          if (insurance.failed > 0) parts.push(`${insurance.failed} failed`)
          if (parts.length > 0) {
            message += ` Insurance: ${parts.join(', ')}.`
          }
        }
        setSyncMessage(message)
      }

      if (payload?.status) {
        setSyncStatusLine(formatEhrSyncStatusLine(payload.status))
      }

      router.refresh()
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to sync EHR schedule'
      setSyncMessage(message)
    } finally {
      setIsSyncing(false)
    }
  }

  const hasActiveFilters =
    searchQuery || statusFilter !== 'all' || dateFilter || selectedPractitionerRefs.length > 0

  return (
    <div className="space-y-4">
      {/* Header with View Toggle and Filters */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={viewMode === 'list' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('list')}
              className="gap-2"
            >
              <List className="h-4 w-4" />
              <span className="hidden sm:inline">List</span>
            </Button>
            <Button
              variant={viewMode === 'week' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('week')}
              className="gap-2"
            >
              <Calendar className="h-4 w-4" />
              <span className="hidden sm:inline">Week</span>
            </Button>
            <Button
              variant={viewMode === 'day' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('day')}
              className="gap-2"
            >
              <CalendarDays className="h-4 w-4" />
              <span className="hidden sm:inline">Day</span>
            </Button>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
            <Button
              size="sm"
              variant="outline"
              onClick={handleManualSync}
              disabled={isSyncing}
              className="gap-2"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
              {isSyncing
                ? openDentalActions
                  ? 'Syncing Open Dental…'
                  : 'Syncing schedule & insurance…'
                : 'Sync EHR'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="gap-2"
              onClick={() => {
                const start = new Date()
                start.setMinutes(0, 0, 0)
                if (start.getHours() < 12) start.setHours(12)
                const end = new Date(start.getTime() + 60 * 60 * 1000)
                setEditingBlock(null)
                setCreateBlockStart(start)
                setCreateBlockEnd(end)
                setBlockFormOpen(true)
              }}
            >
              <Ban className="h-4 w-4" />
              Block time
            </Button>
            <Link href="/appointments/new">
              <Button size="sm" className="gap-2">
                <Plus className="h-4 w-4" />
                New Appointment
              </Button>
            </Link>
          </div>
        </div>

        {practitioners.length > 1 && (
          <div className="border border-gray-200 rounded-lg p-3">
            <p className="text-sm font-medium text-gray-700 mb-2">Practitioners</p>
            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedPractitionerRefs.length === 0}
                  onChange={setAllPractitioners}
                  className="h-4 w-4 rounded border-gray-300"
                />
                All practitioners
              </label>
              {practitioners.map((practitioner) => (
                <label
                  key={practitioner.reference}
                  className="inline-flex items-center gap-2 text-sm text-gray-700 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={selectedPractitionerRefs.includes(practitioner.reference)}
                    onChange={() => togglePractitioner(practitioner.reference)}
                    className="h-4 w-4 rounded border-gray-300"
                  />
                  {practitioner.name}
                </label>
              ))}
            </div>
          </div>
        )}

        {/* Search and Filters */}
        <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              type="search"
              placeholder="Search appointments..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              enterKeyHint="search"
            />
          </div>
          
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-[140px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="scheduled">Scheduled</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
              <SelectItem value="cancelled">Cancelled</SelectItem>
            </SelectContent>
          </Select>

          <Input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="w-full sm:w-[160px]"
            placeholder="Filter by date"
          />

          {hasActiveFilters && (
            <Button
              variant="outline"
              size="sm"
              onClick={clearFilters}
              className="gap-2"
            >
              <X className="h-4 w-4" />
              Clear
            </Button>
          )}
        </div>
      </div>

      {/* Active Filters Display */}
      {hasActiveFilters && (
        <div className="flex flex-wrap gap-2 items-center text-sm">
          <span className="text-gray-500">Active filters:</span>
          {searchQuery && (
            <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded-lg">
              Search: {searchQuery}
            </span>
          )}
          {statusFilter !== 'all' && (
            <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded-lg">
              Status: {statusFilter}
            </span>
          )}
          {dateFilter && (
            <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded-lg">
              Date: {parseLocalDateInput(dateFilter).toLocaleDateString()}
            </span>
          )}
          {selectedPractitionerRefs.length > 0 && (
            <span className="px-2 py-1 bg-blue-50 text-blue-700 rounded-lg">
              Practitioners: {selectedPractitionerRefs.length}
            </span>
          )}
        </div>
      )}

      {(syncStatusLine || syncMessage) && (
        <div className="text-sm text-gray-600 space-y-1">
          {syncStatusLine && <p>{syncStatusLine}</p>}
          {syncMessage && <p>{syncMessage}</p>}
        </div>
      )}

      {/* View Content */}
      {viewMode === 'list' && appointments.length > 0 && (
        <p className="text-sm text-gray-500">
          Select an appointment to pull from Open Dental or cancel it. Click the card to open full details.
        </p>
      )}
      {viewMode === 'list' ? (
        <AppointmentsListView
          appointments={appointments}
          openDentalActions={openDentalActions}
          selectedId={selectedAppointmentId}
          onSelect={(id) =>
            setSelectedAppointmentId((current) => (current === id ? null : id))
          }
        />
      ) : (
        <AppointmentsCalendarView
          layout={viewMode === 'day' ? 'day' : 'week'}
          appointments={appointments}
          calendarBlocks={calendarBlocks}
          selectedDate={dateFilter ? parseLocalDateInput(dateFilter) : undefined}
          onDateSelect={(date) => setDateFilter(date ? toLocalDateInputValue(date) : '')}
          onVisibleRangeChange={handleVisibleRangeChange}
          onCreateBlock={(start, end) => {
            setEditingBlock(null)
            setCreateBlockStart(start)
            setCreateBlockEnd(end)
            setBlockFormOpen(true)
          }}
          onEditBlock={(block) => {
            setEditingBlock(block)
            setCreateBlockStart(null)
            setCreateBlockEnd(null)
            setBlockFormOpen(true)
          }}
        />
      )}

      <CalendarBlockForm
        open={blockFormOpen}
        onOpenChange={setBlockFormOpen}
        practitioners={practitioners}
        initial={editingBlock}
        defaultStart={createBlockStart}
        defaultEnd={createBlockEnd}
        onSaved={() => {
          if (visibleRange) {
            loadCalendarBlocks(visibleRange.from, visibleRange.to)
          }
        }}
      />
    </div>
  )
}
