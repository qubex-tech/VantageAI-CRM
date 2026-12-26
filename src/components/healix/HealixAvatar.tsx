'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import {
  helixAngles,
  helixRungs,
  helixStrandPath,
  staticHelixAngles,
  type HealixBotState,
  type HelixAngles,
} from '@/lib/healix/helix-motion'

export type { HealixBotState }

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

function palette(state: HealixBotState) {
  if (state === 'waiting') return { front: '#92400E', back: '#D97706', rung: '#B45309' }
  if (state === 'blocked') return { front: '#991B1B', back: '#EF4444', rung: '#B91C1C' }
  return { front: '#14532D', back: '#16A34A', rung: '#15803D' }
}

export function HealixAvatar({ state = 'idle', size = 32, className, title }: HealixAvatarProps) {
  const rootRef = useRef<HTMLSpanElement>(null)
  const strandARef = useRef<SVGPathElement>(null)
  const strandBRef = useRef<SVGPathElement>(null)
  const rungRefs = useRef<Array<SVGLineElement | null>>([])
  const stateRef = useRef(state)
  const [reducedMotion, setReducedMotion] = useState(false)
  stateRef.current = state

  const samples = size < 28 ? 20 : 32
  const rungCount = size < 28 ? 5 : 8
  const colors = palette(state)
  const stroke = Math.max(1.8, size * 0.085)
  const rungStroke = Math.max(1.3, size * 0.05)
  const initial = staticHelixAngles()
  const initialA = helixStrandPath(size, 0, initial, samples)
  const initialB = helixStrandPath(size, Math.PI, initial, samples)
  const initialRungs = helixRungs(size, initial, rungCount)

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setReducedMotion(media.matches)
    sync()
    media.addEventListener('change', sync)
    return () => media.removeEventListener('change', sync)
  }, [])

  useEffect(() => {
    const paint = (angles: HelixAngles) => {
      const strandA = helixStrandPath(size, 0, angles, samples)
      const strandB = helixStrandPath(size, Math.PI, angles, samples)
      const frontIsA = strandA.depth >= strandB.depth
      const a = strandARef.current
      const b = strandBRef.current
      if (!a || !b) return

      a.setAttribute('d', strandA.d)
      b.setAttribute('d', strandB.d)
      a.setAttribute('stroke', frontIsA ? colors.front : colors.back)
      b.setAttribute('stroke', frontIsA ? colors.back : colors.front)
      a.setAttribute('stroke-width', String(frontIsA ? stroke : stroke * 0.9))
      b.setAttribute('stroke-width', String(frontIsA ? stroke * 0.9 : stroke))
      a.setAttribute('opacity', '1')
      b.setAttribute('opacity', '1')

      const parent = a.parentNode
      if (parent) {
        if (frontIsA) {
          parent.appendChild(b)
          parent.appendChild(a)
        } else {
          parent.appendChild(a)
          parent.appendChild(b)
        }
      }

      helixRungs(size, angles, rungCount).forEach((rung, index) => {
        const line = rungRefs.current[index]
        if (!line) return
        line.setAttribute('x1', rung.a.x.toFixed(2))
        line.setAttribute('y1', rung.a.y.toFixed(2))
        line.setAttribute('x2', rung.b.x.toFixed(2))
        line.setAttribute('y2', rung.b.y.toFixed(2))
        const near = Math.max(0.72, Math.min(1, 0.82 + rung.depth / (size * 1.4)))
        line.setAttribute('opacity', near.toFixed(2))
      })
    }

    paint(reducedMotion ? staticHelixAngles() : helixAngles(stateRef.current, 0.4, size < 28))
    if (reducedMotion) return

    let frame = 0
    let start = performance.now()
    let visible = true
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry?.isIntersecting ?? true
    })
    if (rootRef.current) observer.observe(rootRef.current)

    const tick = (now: number) => {
      if (visible && !document.hidden) {
        const time = (now - start) / 1000
        paint(helixAngles(stateRef.current, time, size < 28))
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
    }
  }, [colors.back, colors.front, reducedMotion, rungCount, samples, size, stroke])

  return (
    <span
      ref={rootRef}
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
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block">
        {Array.from({ length: rungCount }, (_, index) => (
          <line
            key={`rung-${index}`}
            ref={(node) => {
              rungRefs.current[index] = node
            }}
            x1={initialRungs[index].a.x}
            y1={initialRungs[index].a.y}
            x2={initialRungs[index].b.x}
            y2={initialRungs[index].b.y}
            stroke={colors.rung}
            strokeWidth={rungStroke}
            strokeLinecap="round"
          />
        ))}
        <path ref={strandBRef} d={initialB.d} fill="none" stroke={colors.back} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
        <path ref={strandARef} d={initialA.d} fill="none" stroke={colors.front} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  )
}
