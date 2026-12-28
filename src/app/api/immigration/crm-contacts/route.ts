import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/db'
import { requireAuth } from '@/lib/middleware'
import {
  immigrationDisabledResponse,
  isImmigrationRehearsalEnabled,
} from '@/lib/immigration'

/**
 * Staff lookup of CRM patient contact context for matter setup.
 * Returns a small contact subset only — not the full clinical chart.
 */
export async function GET(req: NextRequest) {
  try {
    const user = await requireAuth(req)
    if (!user.practiceId) {
      return NextResponse.json({ error: 'Practice ID is required' }, { status: 400 })
    }
    if (!(await isImmigrationRehearsalEnabled(user.practiceId))) {
      return NextResponse.json(immigrationDisabledResponse(), { status: 403 })
    }

    const search = (req.nextUrl.searchParams.get('search') || '').trim()
    if (search.length < 2) {
      return NextResponse.json({ contacts: [] })
    }

    const patients = await prisma.patient.findMany({
      where: {
        practiceId: user.practiceId,
        deletedAt: null,
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { firstName: { contains: search, mode: 'insensitive' } },
          { lastName: { contains: search, mode: 'insensitive' } },
          { email: { contains: search, mode: 'insensitive' } },
          { phone: { contains: search } },
          { primaryPhone: { contains: search } },
        ],
      },
      select: {
        id: true,
        name: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        primaryPhone: true,
      },
      take: 8,
      orderBy: { updatedAt: 'desc' },
    })

    return NextResponse.json({
      contacts: patients.map((p) => ({
        id: p.id,
        fullName:
          p.name ||
          [p.firstName, p.lastName].filter(Boolean).join(' ') ||
          'Unknown',
        email: p.email || null,
        phone: p.primaryPhone || p.phone || null,
      })),
    })
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to search CRM contacts' },
      { status: error instanceof Error && error.message === 'Unauthorized' ? 401 : 500 }
    )
  }
}
