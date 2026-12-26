export type HealixBotState = 'idle' | 'thinking' | 'working' | 'waiting' | 'blocked' | 'done'

export interface HelixPoint {
  x: number
  y: number
  z: number
}

export interface HelixAngles {
  yaw: number
  pitch: number
  roll: number
}

interface MotionProfile {
  yaw: number
  pitchAmp: number
  pitchSpeed: number
  rollAmp: number
  rollSpeed: number
}

const MOTION: Record<HealixBotState, MotionProfile> = {
  idle: { yaw: 0.7, pitchAmp: 0.28, pitchSpeed: 0.48, rollAmp: 0.22, rollSpeed: 0.34 },
  thinking: { yaw: 1.85, pitchAmp: 0.34, pitchSpeed: 1.35, rollAmp: 0.26, rollSpeed: 0.95 },
  working: { yaw: 2.6, pitchAmp: 0.24, pitchSpeed: 1.9, rollAmp: 0.42, rollSpeed: 1.55 },
  waiting: { yaw: 0.42, pitchAmp: 0.22, pitchSpeed: 0.62, rollAmp: 0.14, rollSpeed: 0.38 },
  blocked: { yaw: 0.16, pitchAmp: 0.08, pitchSpeed: 6.8, rollAmp: 0.06, rollSpeed: 0.28 },
  done: { yaw: 0.34, pitchAmp: 0.14, pitchSpeed: 0.5, rollAmp: 0.1, rollSpeed: 0.3 },
}

export function helixAngles(state: HealixBotState, time: number, compact = false): HelixAngles {
  const motion = MOTION[state]
  const damp = compact ? 0.64 : 1
  return {
    yaw: time * motion.yaw,
    pitch: Math.sin(time * motion.pitchSpeed) * motion.pitchAmp * damp,
    roll: Math.sin(time * motion.rollSpeed + 0.85) * motion.rollAmp * damp,
  }
}

export function staticHelixAngles(): HelixAngles {
  return { yaw: 0.7, pitch: 0.32, roll: -0.2 }
}

function rotate(point: HelixPoint, pitch: number, roll: number): HelixPoint {
  const cosPitch = Math.cos(pitch)
  const sinPitch = Math.sin(pitch)
  const pitchedY = point.y * cosPitch - point.z * sinPitch
  const pitchedZ = point.y * sinPitch + point.z * cosPitch
  const cosRoll = Math.cos(roll)
  const sinRoll = Math.sin(roll)
  return {
    x: point.x * cosRoll - pitchedY * sinRoll,
    y: point.x * sinRoll + pitchedY * cosRoll,
    z: pitchedZ,
  }
}

export function helixModelPoint(
  size: number,
  t: number,
  offset: number,
  angles: HelixAngles
): HelixPoint {
  const radius = size * 0.26
  const height = size * 0.62
  const angle = angles.yaw + t * Math.PI * 2.35 + offset
  return rotate(
    {
      x: Math.sin(angle) * radius,
      y: (t - 0.5) * height,
      z: Math.cos(angle) * radius,
    },
    angles.pitch,
    angles.roll
  )
}

export function projectHelixPoint(point: HelixPoint, size: number) {
  const perspective = size * 2.4
  const scale = perspective / (perspective - point.z)
  return {
    x: size / 2 + point.x * scale,
    y: size / 2 + point.y * scale,
    z: point.z,
    scale,
  }
}

export function helixStrandPath(
  size: number,
  offset: number,
  angles: HelixAngles,
  samples: number
) {
  const points = Array.from({ length: samples }, (_, index) => {
    const t = index / (samples - 1)
    return projectHelixPoint(helixModelPoint(size, t, offset, angles), size)
  })
  const depth = points.reduce((sum, point) => sum + point.z, 0) / points.length
  return {
    d: points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' '),
    depth,
  }
}

export function helixRungs(size: number, angles: HelixAngles, count: number) {
  return Array.from({ length: count }, (_, index) => {
    const t = (index + 0.5) / count
    const a = projectHelixPoint(helixModelPoint(size, t, 0, angles), size)
    const b = projectHelixPoint(helixModelPoint(size, t, Math.PI, angles), size)
    return { a, b, depth: (a.z + b.z) / 2 }
  })
}
