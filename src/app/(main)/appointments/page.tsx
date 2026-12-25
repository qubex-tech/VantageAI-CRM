import { redirect } from 'next/navigation'
import { requireAuthenticatedUser } from '@/lib/auth-server'
import { prisma } from '@/lib/db'
import { format } from 'date-fns'
import { getCalClient } from '@/lib/cal'
import { syncBookingToPatient } from '@/lib/sync-booking-to-patient'
import { resolvePatientByContact } from '@/lib/patient-identity'
import {
  calBookingAlreadyInLocalAppointments,
  canonicalCalBookingId,
  consolidateCalBookingDuplicates,
  findAppointmentByCalBookingIds,
} from '@/lib/cal-booking-id'
import { AppointmentsView } from '@/components/appointments/AppointmentsView'
import { PageIntro } from '@/components/layout/PageIntro'
import { Card, CardContent } from '@/components/ui/card'
import {
  listEhrPractitionersForPractice,
} from '@/lib/integrations/ehr/scheduleSync'
import { getSchedulingSettings } from '@/lib/integrations/clinical-system/server'
import { usesCalForWrite } from '@/lib/integrations/clinical-system/types'
import { getOpenDentalConnection } from '@/lib/integrations/opendental/factory'

export const dynamic = 'force-dynamic'

function parseDateParam(value?: string) {
  if (!value) return null
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day, 0, 0, 0, 0)
}

function parseRangeParam(value?: string) {
  if (!value) return null
  const [year, month, day] = value.split('-').map(Number)
  if (!year || !month || !day) return null
  return new Date(year, month - 1, day, 0, 0, 0, 0)
}

export default async function AppointmentsPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; status?: string; from?: string; to?: string }>
}) {
  const params = await searchParams
  const user = await requireAuthenticatedUser()

  const date = parseDateParam(params.date)
  const rangeFrom = parseRangeParam(params.from)
  const rangeTo = parseRangeParam(params.to)
  const status = params.status

  // Practice-specific feature - require practiceId
  if (!user.practiceId) {
    // If no practiceId, return empty appointments list
    return (
      <div className="mx-auto w-full px-4 sm:px-6 lg:px-8 pb-24 md:pb-6">
        <PageIntro
          description={date ? format(date, 'MMMM d, yyyy') : 'Upcoming appointments'}
        />
        <Card className="border border-vantage-border">
          <CardContent className="py-12 text-center">
            <p className="text-sm text-vantage-muted">No appointments scheduled</p>
          </CardContent>
        </Card>
      </div>
    )
  }
  const practiceId = user.practiceId

  // Fetch local appointments from database
  const where: any = {
    practiceId: practiceId,
  }

  // If a specific date is provided, filter to that day.
  // Optional from/to supports calendar week navigation.
  // Otherwise load current week through ~8 weeks ahead for week/day views.
  if (date) {
    const startOfDay = new Date(date)
    startOfDay.setHours(0, 0, 0, 0)
    const endOfDay = new Date(date)
    endOfDay.setHours(23, 59, 59, 999)
    where.startTime = {
      gte: startOfDay,
      lte: endOfDay,
    }
  } else if (rangeFrom && rangeTo) {
    const endOfRange = new Date(rangeTo)
    endOfRange.setHours(23, 59, 59, 999)
    where.startTime = {
      gte: rangeFrom,
      lte: endOfRange,
    }
  } else {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const rangeStart = new Date(today)
    rangeStart.setDate(rangeStart.getDate() - rangeStart.getDay())
    const rangeEnd = new Date(today)
    rangeEnd.setDate(rangeEnd.getDate() + 56)
    rangeEnd.setHours(23, 59, 59, 999)
    where.startTime = {
      gte: rangeStart,
      lte: rangeEnd,
    }
  }

  if (status) {
    where.status = status
  }

  const localAppointments = await prisma.appointment.findMany({
    where,
    include: {
      patient: {
        select: {
          id: true,
          name: true,
          phone: true,
          primaryPhone: true,
        },
      },
    },
    orderBy: {
      startTime: 'asc',
    },
  })

  let practitioners: Array<{ id: string; reference: string; name: string }> = []
  try {
    practitioners = await listEhrPractitionersForPractice(practiceId)
  } catch (error) {
    console.error('[AppointmentsPage] Failed to load EHR practitioners:', error)
  }
  const practitionerNameByReference = new Map(
    practitioners.map((practitioner) => [practitioner.reference, practitioner.name] as const)
  )

  // Practices on Open Dental scheduling have no Cal.com calendar to merge — their
  // appointments live in the local DB (synced from / written back to Open Dental).
  const scheduling = await getSchedulingSettings(practiceId)
  const useCalBookings = usesCalForWrite(scheduling)
  const openDentalConnection = await getOpenDentalConnection(practiceId)
  const openDentalActions = !!openDentalConnection?.isActive

  // Fetch Cal.com bookings and merge with local appointments
  let calBookings: any[] = []
  try {
    if (useCalBookings) {
    const calClient = await getCalClient(practiceId)
      
      // Build query params for Cal.com API
      const calParams: any = {
        sortStart: 'asc',
        take: 100, // Get up to 100 bookings
      }
      
      // Map status filter if provided
      if (status) {
        const statusMap: Record<string, string[]> = {
          'scheduled': ['upcoming'],
          'confirmed': ['upcoming'],
          'cancelled': ['cancelled'],
          'completed': ['past'],
        }
        if (statusMap[status]) {
          calParams.status = statusMap[status]
        }
      } else {
        // Default to upcoming if no date filter
        if (!date) {
          calParams.status = ['upcoming']
        }
      }
      
      // Add date filters if provided
      if (date) {
        const startOfDay = new Date(date)
        startOfDay.setHours(0, 0, 0, 0)
        const endOfDay = new Date(date)
        endOfDay.setHours(23, 59, 59, 999)
        calParams.afterStart = startOfDay.toISOString()
        calParams.beforeEnd = endOfDay.toISOString()
      } else {
        // Only show upcoming bookings if no date filter
        const today = new Date()
        today.setHours(0, 0, 0, 0)
        calParams.afterStart = today.toISOString()
      }
      
      const bookingsResponse = await calClient.getBookings(calParams)
      calBookings = bookingsResponse.data || []
    }
  } catch (error) {
    // If Cal.com is not configured or fails, just use local appointments
    console.error('Error fetching Cal.com bookings:', error)
  }

  // Merge duplicate CRM rows (numeric Cal id vs UID) before combining with Cal API data.
  for (const booking of calBookings) {
    await consolidateCalBookingDuplicates({
      practiceId,
      uid: booking.uid,
      id: booking.id,
    })
  }

  const refreshedLocalAppointments = calBookings.length
    ? await prisma.appointment.findMany({
        where,
        include: {
          patient: {
            select: {
              id: true,
              name: true,
              phone: true,
              primaryPhone: true,
            },
          },
        },
        orderBy: {
          startTime: 'asc',
        },
      })
    : localAppointments

  // Filter out Cal.com bookings that already exist in the local DB (uid or numeric id).
  const newCalBookings = calBookings.filter(
    (booking) => !calBookingAlreadyInLocalAppointments(refreshedLocalAppointments, booking)
  )

  // Transform Cal.com bookings to match appointment structure for display
  // Also sync each booking to patient records
  const transformedCalBookings = await Promise.all(
    newCalBookings.map(async (booking) => {
      // Sync booking to patient record (find or create, merge info, add timeline)
      let syncResult = null
      try {
        console.log(`[AppointmentsPage] Syncing booking ${booking.uid || booking.id} to patient for practice ${practiceId}`)
        syncResult = await syncBookingToPatient(practiceId, booking, user.id)
        console.log(`[AppointmentsPage] Sync result:`, { patientId: syncResult.patientId, isNew: syncResult.isNew })
      } catch (error) {
        // Log error but don't fail the entire page load
        console.error(`[AppointmentsPage] Error syncing booking ${booking.uid || booking.id} to patient:`, error)
        console.error(`[AppointmentsPage] Error details:`, error instanceof Error ? error.stack : error)
      }
      
      // Get patient info (either from sync result or fallback to booking attendee data)
      let patient = null
      if (syncResult?.patientId) {
        patient = await prisma.patient.findUnique({
          where: { id: syncResult.patientId },
          select: {
            id: true,
            name: true,
            phone: true,
          },
        })
      }
      
      // Fallback to attendee data if sync didn't work (DOB-aware; never guess among duplicates)
      if (!patient) {
        const attendee = booking.attendees?.[0]
        const attendeeDob =
          (booking.metadata?.dateOfBirth as string | undefined) ||
          (booking.metadata?.dob as string | undefined) ||
          null
        const resolution = await resolvePatientByContact({
          practiceId,
          email: attendee?.email,
          phone: attendee?.phoneNumber?.replace(/\D/g, '') || null,
          name: attendee?.name,
          dateOfBirth: attendeeDob,
        })
        if (resolution.patient) {
          patient = await prisma.patient.findUnique({
            where: { id: resolution.patient.id },
            select: {
              id: true,
              name: true,
              phone: true,
            },
          })
        }
      }
      
      return {
        id: `cal-${canonicalCalBookingId(booking.uid, booking.id)}`,
        calBookingId: canonicalCalBookingId(booking.uid, booking.id),
        calBookingUid: booking.uid,
        patient: patient || {
          id: null,
          name: booking.attendees?.[0]?.name || 'Unknown',
          phone: booking.attendees?.[0]?.phoneNumber || null,
        },
        startTime: new Date(booking.start),
        endTime: new Date(booking.end),
        visitType: booking.title || booking.eventType?.slug || 'Appointment',
        status: booking.status === 'accepted' ? 'confirmed' : booking.status === 'cancelled' ? 'cancelled' : 'scheduled',
        reason: booking.description || null,
        isCalBooking: true, // Flag to identify Cal.com bookings
        providerReference: null,
        providerName: null,
        // Store full booking data for detail page
        rawBookingData: booking,
      }
    })
  )

  // Combine and sort all appointments
  const allAppointments = [...refreshedLocalAppointments, ...transformedCalBookings].sort((a, b) => {
    return new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
  })
  
  const appointments = allAppointments

  // Transform appointments to match component interface
  const transformedAppointments = appointments.map((apt: any) => ({
    id: apt.id,
    patient: {
      id: apt.patient?.id || null,
      name: apt.patient?.name || 'Unknown',
      phone: apt.patient?.phone || null,
      primaryPhone: apt.patient?.primaryPhone || null,
    },
    startTime: apt.startTime instanceof Date ? apt.startTime : new Date(apt.startTime),
    endTime: apt.endTime ? (apt.endTime instanceof Date ? apt.endTime : new Date(apt.endTime)) : null,
    visitType: apt.visitType || null,
    status: apt.status || 'scheduled',
    reason: apt.reason || null,
    isCalBooking: apt.isCalBooking || false,
    odConfirmedLabel: apt.odConfirmedLabel || null,
    providerReference: apt.providerReference || apt.providerId || null,
    providerName: (() => {
      const providerReference = apt.providerReference || apt.providerId || null
      if (apt.providerName) return apt.providerName
      if (!providerReference) return null
      return practitionerNameByReference.get(String(providerReference)) || null
    })(),
  }))

  return (
    <div className="mx-auto w-full px-4 sm:px-6 lg:px-8 pb-24 md:pb-6">
      <PageIntro
        description={date ? format(date, 'MMMM d, yyyy') : 'Manage and view all appointments'}
      />

      <AppointmentsView
        initialAppointments={transformedAppointments}
        practitioners={practitioners}
        openDentalActions={openDentalActions}
      />
    </div>
  )
}
