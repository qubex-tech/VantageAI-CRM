import { describe, expect, it } from 'vitest'
import { helixAngles, helixModelPoint, projectHelixPoint } from '@/lib/healix/helix-motion'

describe('Healix helix motion', () => {
  it('turns the helix on yaw, pitch, and roll as time advances', () => {
    const start = helixAngles('idle', 0)
    const later = helixAngles('idle', 1.2)

    expect(later.yaw).toBeGreaterThan(start.yaw)
    expect(later.pitch).not.toBe(start.pitch)
    expect(later.roll).not.toBe(start.roll)
  })

  it('uses a stronger roll while Healix is working than while idle', () => {
    const idle = helixAngles('idle', 0.8)
    const working = helixAngles('working', 0.8)

    expect(Math.abs(working.roll)).toBeGreaterThan(Math.abs(idle.roll))
    expect(working.yaw).toBeGreaterThan(idle.yaw)
  })

  it('projects a pitched point away from the flat front view', () => {
    const flat = projectHelixPoint(helixModelPoint(72, 0.2, 0, { yaw: 0.4, pitch: 0, roll: 0 }), 72)
    const pitched = projectHelixPoint(helixModelPoint(72, 0.2, 0, { yaw: 0.4, pitch: 0.55, roll: 0.3 }), 72)

    expect(pitched.y).not.toBeCloseTo(flat.y, 1)
    expect(pitched.x).not.toBeCloseTo(flat.x, 1)
  })
})
