'use client'

import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'

export type HealixBotState = 'idle' | 'thinking' | 'working' | 'waiting' | 'blocked' | 'done'

const STATE_SPEED: Record<HealixBotState, number> = {
  idle: 0.7,
  thinking: 2.1,
  working: 3.4,
  waiting: 0.95,
  blocked: 0.35,
  done: 0.55,
}

const STATE_LABEL: Record<HealixBotState, string> = {
  idle: 'Ready',
  thinking: 'Thinking',
  working: 'Working',
  waiting: 'Waiting for you',
  blocked: 'Needs attention',
  done: 'Done',
}

interface HealixAvatarProps {
  state?: HealixBotState
  size?: number
  className?: string
  title?: string
}

export function healixStatusLabel(state: HealixBotState, detail?: string | null) {
  if (detail) return detail
  return STATE_LABEL[state]
}

function strandPoint(size: number, phase: number, t: number, offset: number) {
  const pad = size * 0.16
  const radius = size * 0.3
  const angle = phase + t * Math.PI * 2.4 + offset
  return {
    x: size / 2 + Math.sin(angle) * radius,
    y: pad + t * (size - pad * 2),
    z: Math.cos(angle),
  }
}

function strandPath(size: number, phase: number, offset: number, samples: number) {
  const points = Array.from({ length: samples }, (_, index) => {
    const t = index / (samples - 1)
    return strandPoint(size, phase, t, offset)
  })
  return points.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(' ')
}

export function HealixAvatar({ state = 'idle', size = 32, className, title }: HealixAvatarProps) {
  const [phase, setPhase] = useState(0.4)
  const [reducedMotion, setReducedMotion] = useState(false)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    if (reducedMotion) return
    let frame = 0
    let last = performance.now()
    const tick = (now: number) => {
      const delta = Math.min(0.05, (now - last) / 1000)
      last = now
      setPhase((value) => value + delta * STATE_SPEED[state])
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [reducedMotion, state])

  const samples = size < 28 ? 18 : 28
  const rungCount = size < 28 ? 5 : 8
  const geometry = useMemo(() => {
    const rungs = Array.from({ length: rungCount }, (_, index) => {
      const t = (index + 0.5) / rungCount
      return {
        a: strandPoint(size, phase, t, 0),
        b: strandPoint(size, phase, t, Math.PI),
      }
    })
    return {
      strandA: strandPath(size, phase, 0, samples),
      strandB: strandPath(size, phase, Math.PI, samples),
      rungs,
      frontIsA: Math.cos(phase) >= 0,
    }
  }, [phase, rungCount, samples, size])

  const strandA = state === 'waiting' ? '#B45309' : state === 'blocked' ? '#B91C1C' : '#14532D'
  const strandB = state === 'waiting' ? '#D97706' : state === 'blocked' ? '#EF4444' : '#16A34A'
  const rung = state === 'waiting' ? '#FCD34D' : state === 'blocked' ? '#FECACA' : '#86EFAC'
  const stroke = Math.max(1.6, size * 0.075)
  const bob = reducedMotion ? 0 : Math.sin(phase * (state === 'working' ? 3.2 : 1.6)) * (state === 'idle' ? 0.5 : 1)
  const squash = state === 'thinking' ? 1.03 : state === 'working' ? 1.07 : 1

  const strand = (d: string, color: string, key: string) => (
    <path
      key={key}
      d={d}
      fill="none"
      stroke={color}
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  )

  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-vantage-pale ring-1 ring-vantage-pale-border',
        state === 'waiting' && 'bg-amber-50 ring-amber-200',
        state === 'blocked' && 'bg-red-50 ring-red-200',
        className
      )}
      style={{ width: size, height: size }}
      title={title || STATE_LABEL[state]}
      aria-hidden={title ? undefined : true}
      role={title ? 'img' : undefined}
      aria-label={title}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="block"
        style={{ transform: `translateY(${bob}px) scale(${squash})` }}
      >
        {geometry.rungs.map((rungPair, index) => (
          <line
            key={`rung-${index}`}
            x1={rungPair.a.x}
            y1={rungPair.a.y}
            x2={rungPair.b.x}
            y2={rungPair.b.y}
            stroke={rung}
            strokeWidth={Math.max(1.2, size * 0.045)}
            strokeLinecap="round"
          />
        ))}
        {geometry.frontIsA ? (
          <>
            {strand(geometry.strandB, strandB, 'back')}
            {strand(geometry.strandA, strandA, 'front')}
          </>
        ) : (
          <>
            {strand(geometry.strandA, strandA, 'back')}
            {strand(geometry.strandB, strandB, 'front')}
          </>
        )}
      </svg>
    </span>
  )
}
