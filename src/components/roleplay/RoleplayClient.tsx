'use client'

/**
 * AI roleplay: everything the person practising sees, plus the shared pieces.
 *
 * Screens: SettleIn -> LiveRoom -> Debrief
 * Shared:  SoundBars (the character's presence), RoleplayButton, Choice, OptionPills,
 *          Appear, Screen, formatTime
 *
 * Motion:  React Bits (./ReactBits) plus the `motion` package. Install with: npm install motion
 * Keep movement small and slow. Clients can be anxious, and a busier version of these
 * screens made a reviewer feel sick. Everything honours the reduced motion setting.
 *
 * These components only draw. They hold no session logic and call no API: data
 * comes in as props and actions go out as callbacks. The Demo at the bottom shows
 * them working with a scripted conversation. Replace it with a LiveKit session.
 *
 * Never pass a scenario's scoringFacts to these screens. The learner sees coaching on delivery only.
 */

import { useCallback, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { AnimatePresence, motion, MotionConfig } from 'motion/react'
import { cn } from '@/lib/utils'
import { BlurText, CountUp, Magnet, ShinyText, SpotlightCard } from './ReactBits'

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export type RoomState = 'connecting' | 'speaking' | 'listening' | 'thinking' | 'paused' | 'reconnecting' | 'ended'

export type Language = 'en' | 'es'

export type SettleInCopy = {
  setUpBy: string
  greeting: string
  intro: string
  consent: string
  notice: string
}

export type DebriefAnswer = {
  id: string
  question: string
  seconds: number
  /** Delivery only: pace, length, clarity. Never what the answer should have been. */
  coaching: string
}

/* ------------------------------------------------------------------ */
/* Shared pieces                                                       */
/* ------------------------------------------------------------------ */

export function formatTime(totalSeconds: number) {
  const s = Math.max(0, Math.floor(totalSeconds))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export const EASE = [0.22, 1, 0.36, 1] as const

/** Wrap each screen in this. It turns movement off for people who ask their device for less of it. */
export function Screen({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>
}

/** Fades content in with a small rise. Raise `order` to stagger neighbours. */
export function Appear({ order = 0, className, children }: { order?: number; className?: string; children: ReactNode }) {
  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: EASE, delay: 0.08 * order }}
    >
      {children}
    </motion.div>
  )
}

/** A headline whose words come gently into focus. Changing the text plays it again. */
export function Headline({ text, className }: { text: string; className?: string }) {
  return (
    <h1 className={className}>
      <BlurText key={text} text={text} trigger="load" delay={45} stepDuration={0.28} blur={5} distance={10} direction="bottom" />
    </h1>
  )
}

const BUTTON_TONES = {
  primary: 'bg-vantage-forest text-white hover:bg-vantage-forest-deep focus-visible:ring-vantage-action',
  outline: 'border-[1.5px] border-[#D6CEBD] bg-white text-vantage-ink hover:bg-vantage-surface focus-visible:ring-vantage-action',
  soft: 'bg-vantage-pale text-vantage-forest hover:bg-[#D3F0DD] focus-visible:ring-vantage-action',
  mint: 'bg-vantage-mint text-vantage-forest-deep hover:bg-[#A7F3C4] focus-visible:ring-vantage-mint focus-visible:ring-offset-vantage-forest-deep',
  cream: 'bg-vantage-cream text-vantage-forest-deep hover:bg-white focus-visible:ring-vantage-mint focus-visible:ring-offset-vantage-forest-deep',
  onDark:
    'border-[1.5px] border-[#5E9172] bg-transparent text-vantage-cream hover:bg-white/10 focus-visible:ring-vantage-mint focus-visible:ring-offset-vantage-forest-deep',
} as const

export function RoleplayButton({
  tone = 'primary',
  magnetic = false,
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: keyof typeof BUTTON_TONES
  /** Leans slightly toward the pointer. Use it on the one main action of a screen. */
  magnetic?: boolean
}) {
  const button = (
    <button
      type={type}
      className={cn(
        'inline-flex min-h-[52px] items-center justify-center rounded-[14px] px-6 py-2.5 text-base font-semibold leading-tight transition duration-200 active:scale-[0.97] motion-reduce:active:scale-100',
        'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2',
        'disabled:cursor-not-allowed disabled:border-transparent disabled:bg-vantage-border disabled:text-vantage-stone',
        BUTTON_TONES[tone],
        magnetic && 'w-full',
        className
      )}
      {...props}
    />
  )
  if (!magnetic) return button
  return (
    <Magnet padding={36} magnetStrength={9} maxOffset={6} disabled={props.disabled} style={{ display: 'block' }}>
      {button}
    </Magnet>
  )
}

/** A single option in a small set of choices. */
export function Choice({
  selected,
  dark = false,
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { selected: boolean; dark?: boolean }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        'min-h-[44px] rounded-md border-[1.5px] px-4 text-[15px] font-semibold transition duration-200 active:scale-[0.96] motion-reduce:active:scale-100',
        'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-offset-2 disabled:opacity-60',
        dark ? 'focus-visible:ring-vantage-mint focus-visible:ring-offset-vantage-forest-deep' : 'focus-visible:ring-vantage-action',
        dark
          ? selected
            ? 'border-vantage-mint bg-vantage-mint text-vantage-forest-deep'
            : 'border-[#5E9172] text-vantage-cream hover:bg-white/10'
          : selected
            ? 'border-vantage-forest bg-vantage-forest text-white'
            : 'border-[#D6CEBD] text-vantage-ink hover:bg-vantage-surface',
        className
      )}
      {...props}
    />
  )
}

/** A set of choices where the highlight slides to the one you pick. */
export function OptionPills<T extends string | number | null>({
  label,
  value,
  options,
  onChange,
  disabled,
}: {
  label: string
  value: T
  options: ReadonlyArray<readonly [T, string]>
  onChange: (value: T) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([option, name]) => {
        const on = option === value
        return (
          <button
            key={String(option)}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(option)}
            className={cn(
              'relative min-h-[44px] rounded-md border-[1.5px] border-[#D6CEBD] px-4 text-[15px] font-semibold transition-colors duration-300',
              'focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-action focus-visible:ring-offset-2 disabled:opacity-60',
              on ? 'text-white' : 'text-vantage-ink hover:bg-vantage-surface'
            )}
          >
            {on && (
              <motion.span
                layoutId={id}
                aria-hidden
                className="absolute -inset-[1.5px] bg-vantage-forest"
                style={{ borderRadius: 12 }}
                transition={{ type: 'spring', bounce: 0.12, duration: 0.45 }}
              />
            )}
            <span className="relative">{name}</span>
          </button>
        )
      })}
    </div>
  )
}

export type SoundBarsProps = {
  state?: RoomState | 'calm'
  /** The voice's real audio level, 0 to 1. Without it, speaking plays a stand-in. */
  level?: number
  /** 0 to 1. How many bars show: how finished a scenario is. */
  progress?: number
  /** 1 is normal. Lower is a slower speaker. */
  pace?: number
  /** 0 to 1. Softer and golden for a warmer character. */
  warm?: number
  /** 0 to 1. Taller for a character who pushes back. */
  firm?: number
  /** Where the bars sit, from the top. 0.5 is the middle. */
  centerY?: number
  /** How much of the width the bars cover, 0 to 1. */
  span?: number
  /** Leaves the middle bars out, so a round picture can sit there. */
  aroundPicture?: boolean
  /** Draws one frame and stops. Use it in lists. */
  still?: boolean
  label?: string
  className?: string
}

const BARS = 9
const MIDDLE_BAR = 4
/** Bar heights for a still picture: reduced motion and lists. */
const STILL_POSE = [0.3, 0.55, 0.42, 0.8, 1, 0.66, 0.86, 0.48, 0.32]
const WHITE = [250, 247, 240]
const MINT = [134, 239, 172]
const GOLD = [253, 214, 140]

/**
 * The character's presence: nine rounded sound bars on a plain background.
 *
 * Listening: short and white, barely moving. Talking: green, rising and falling with the
 * voice. Thinking or paused: dots. The bars stay in place. Keep it that way: an earlier,
 * busier version made a reviewer feel sick, so nothing scrolls, spins or flickers.
 */
export function SoundBars({ label, className, ...options }: SoundBarsProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef(options)
  latest.current = options

  useEffect(() => {
    const el = canvas.current
    const c = el?.getContext('2d')
    if (!el || !c) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const eased: Record<string, number> = {}
    let frame = 0
    let last = performance.now()
    let time = 0
    let visible = true

    const draw = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      const w = el.clientWidth
      const h = el.clientHeight
      if (!w || !h) return
      const ratio = Math.min(2, window.devicePixelRatio || 1)
      if (el.width !== Math.round(w * ratio) || el.height !== Math.round(h * ratio)) {
        el.width = Math.round(w * ratio)
        el.height = Math.round(h * ratio)
      }
      const o = latest.current
      const state = o.state ?? 'calm'
      const frozen = reduce || !!o.still
      const ease = (key: string, to: number, rate: number) =>
        (eased[key] = frozen || eased[key] === undefined ? to : eased[key] + (to - eased[key]) * (1 - Math.exp(-dt * rate)))
      if (!frozen) time += dt * (o.pace ?? 1)

      const progress = ease('progress', Math.max(0, Math.min(1, o.progress ?? 1)), 1.6)
      const talk = ease('talk', state === 'speaking' ? 1 : 0, 4)
      const warm = ease('warm', o.warm ?? 0, 2)
      const firm = ease('firm', o.firm ?? 0, 2)
      const flat = state === 'paused' || state === 'thinking' || state === 'connecting' || state === 'reconnecting'
      const alive = ease('alive', flat ? 0 : 1, 3)
      const strength = ease('strength', state === 'paused' ? 0.35 : flat ? 0.6 : 1, 3)

      const thick = (w * (o.span ?? 0.56)) / (BARS * 2 - 1)
      const middle = h * (o.centerY ?? 0.5)
      const tall = Math.min(h * 0.42, w * 0.5)
      const mint = WHITE.map((z, i) => z + (MINT[i] - z) * talk)
      const colour = mint.map((z, i) => Math.round(z + (GOLD[i] - z) * warm * 0.8))

      c.setTransform(ratio, 0, 0, ratio, 0, 0)
      c.clearRect(0, 0, w, h)
      c.lineCap = 'round'
      c.lineWidth = thick
      c.strokeStyle = `rgb(${colour.join(',')})`
      for (let i = 0; i < BARS; i++) {
        const away = Math.abs(i - MIDDLE_BAR)
        // Bars appear from the middle outward as a scenario takes shape.
        const shown = Math.max(0, Math.min(1, progress * (MIDDLE_BAR + 1) - away + 0.5))
        if (shown <= 0 || (o.aroundPicture && away < 2)) continue
        const wave = frozen
          ? STILL_POSE[i]
          : 0.5 + 0.3 * Math.sin(time * (2.6 + ((i * 37) % 5) * 0.32) + i * 2.1) + 0.2 * Math.sin(time * (4.1 + ((i * 53) % 7) * 0.2) + i * 1.3)
        const loud = (o.level === undefined ? 1 : Math.max(0, Math.min(1, o.level))) * (1 - 0.1 * away) * (1 + 0.18 * firm - 0.12 * warm)
        const listening = frozen ? 0.13 + 0.07 * (MIDDLE_BAR - away) : 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(time * 1.6 - away * 0.5))
        // The slow rate turns speech into a swell, not a flicker.
        const size = ease(`bar${i}`, alive * (listening * (1 - talk) + talk * Math.max(0.08, wave) * loud), 7)
        const half = Math.max(0.01, (tall * size * shown) / 2)
        const x = w / 2 + (i - MIDDLE_BAR) * thick * 2
        c.globalAlpha = strength * shown
        c.beginPath()
        c.moveTo(x, middle - half)
        c.lineTo(x, middle + half)
        c.stroke()
      }
    }

    const loop = (now: number) => {
      draw(now)
      frame = visible ? requestAnimationFrame(loop) : 0
    }
    const watch = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible && !frame) {
        last = performance.now()
        frame = requestAnimationFrame(loop)
      }
    })
    watch.observe(el)
    draw(last)
    return () => {
      visible = false
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
  }, [])

  return (
    <div
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
      className={cn('relative overflow-hidden bg-[#0A3019]', className)}
    >
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Microphone check                                                    */
/* ------------------------------------------------------------------ */

export type MicCheck = {
  state: 'idle' | 'asking' | 'waiting' | 'heard' | 'blocked'
  level: number
  start: () => void
  stop: () => void
}

/** Asks for the microphone and reports whether it can hear anything. Audio never leaves the browser. */
export function useMicCheck(): MicCheck {
  const [state, setState] = useState<MicCheck['state']>('idle')
  const [level, setLevel] = useState(0)
  const cleanup = useRef<(() => void) | null>(null)
  const attempt = useRef(0)

  const stop = useCallback(() => {
    attempt.current += 1
    cleanup.current?.()
    cleanup.current = null
    setLevel(0)
  }, [])

  const start = useCallback(async () => {
    stop()
    const mine = attempt.current
    setState('asking')
    let stream: MediaStream
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch {
      if (attempt.current === mine) setState('blocked')
      return
    }
    if (attempt.current !== mine) {
      stream.getTracks().forEach((track) => track.stop())
      return
    }
    const audio = new AudioContext()
    const analyser = audio.createAnalyser()
    analyser.fftSize = 512
    audio.createMediaStreamSource(stream).connect(analyser)
    const samples = new Uint8Array(analyser.fftSize)
    setState('waiting')
    const timer = window.setInterval(() => {
      analyser.getByteTimeDomainData(samples)
      let peak = 0
      for (let i = 0; i < samples.length; i++) peak = Math.max(peak, Math.abs(samples[i] - 128) / 128)
      setLevel(Math.min(1, peak * 2.5))
      if (peak > 0.08) setState('heard')
    }, 90)
    cleanup.current = () => {
      window.clearInterval(timer)
      stream.getTracks().forEach((track) => track.stop())
      void audio.close()
    }
  }, [stop])

  useEffect(() => stop, [stop])

  return { state, level, start: () => void start(), stop }
}

/* ------------------------------------------------------------------ */
/* 1. Settle in                                                        */
/* ------------------------------------------------------------------ */

const SETTLE_LABELS: Record<
  Language,
  Record<'check' | 'asking' | 'waiting' | 'heard' | 'blocked' | 'blockedHelp' | 'retry' | 'type' | 'start' | 'starting', string>
> = {
  en: {
    check: 'Check my microphone',
    asking: 'Your browser will ask to use the microphone',
    waiting: 'Say hello, so we know we can hear you',
    heard: 'We can hear you',
    blocked: 'We can’t use your microphone',
    blockedHelp: 'Allow it in your browser’s settings, then try again.',
    retry: 'Try again',
    type: 'Type my answers instead',
    start: 'I’m ready',
    starting: 'Opening the room…',
  },
  es: {
    check: 'Probar mi micrófono',
    asking: 'Su navegador le pedirá permiso para usar el micrófono',
    waiting: 'Diga hola para saber si le escuchamos',
    heard: 'Le escuchamos bien',
    blocked: 'No podemos usar su micrófono',
    blockedHelp: 'Permítalo en los ajustes de su navegador e inténtelo de nuevo.',
    retry: 'Intentar de nuevo',
    type: 'Escribir mis respuestas',
    start: 'Empezar',
    starting: 'Abriendo la sala…',
  },
}

export function SettleIn({
  copy,
  language,
  onLanguageChange,
  onStart,
  onTypeInstead,
  starting = false,
  error,
}: {
  /** Written per scenario, in each language offered. */
  copy: Record<Language, SettleInCopy>
  language: Language
  onLanguageChange: (language: Language) => void
  /** Only called once the person has agreed to be recorded. Save the consent time on the server. */
  onStart: () => void
  /** Shown when the microphone is blocked. Leave out if typed rounds are not offered. */
  onTypeInstead?: () => void
  starting?: boolean
  error?: string | null
}) {
  const [consent, setConsent] = useState(false)
  const mic = useMicCheck()
  const t = copy[language]
  const l = SETTLE_LABELS[language]
  const canStart = consent && mic.state === 'heard' && !starting

  const hearing = mic.state === 'waiting' || mic.state === 'heard'

  return (
    <Screen>
      <div lang={language} className="flex min-h-[100dvh] flex-wrap bg-vantage-cream text-vantage-ink">
        {/* The bars answer their own voice, so they see it working before the round starts. */}
        <SoundBars state={hearing ? 'speaking' : 'calm'} level={mic.level} className="min-h-[260px] flex-[1_1_380px]" />
        <div className="flex min-w-0 flex-[1.45_1_420px] flex-col justify-between gap-8 px-[clamp(22px,5vw,72px)] py-9">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-[15px] text-vantage-stone">{t.setUpBy}</span>
            <div role="group" aria-label="Language / Idioma" className="flex gap-1 rounded-[14px] bg-vantage-surface p-1">
              {(['en', 'es'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  lang={code}
                  aria-pressed={language === code}
                  onClick={() => onLanguageChange(code)}
                  className="relative min-h-[44px] rounded-[10px] px-4 text-[15px] font-semibold focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-vantage-action"
                >
                  {language === code && (
                    <motion.span
                      layoutId="roleplay-language"
                      aria-hidden
                      className="absolute inset-0 bg-white"
                      style={{ borderRadius: 10 }}
                      transition={{ type: 'spring', bounce: 0.12, duration: 0.45 }}
                    />
                  )}
                  <span className="relative">{code === 'en' ? 'English' : 'Español'}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-7">
            <Headline text={t.greeting} className="max-w-[9em] text-[clamp(36px,4.6vw,60px)] font-semibold leading-[1.06] tracking-[-0.035em]" />
            <Appear key={language} order={3}>
              <p className="max-w-[33em] text-[19px] leading-relaxed text-[#44403C]">{t.intro}</p>
            </Appear>

            <Appear order={5}>
              <div
                className="flex min-h-[84px] max-w-[540px] flex-wrap items-center gap-x-5 gap-y-3 rounded-[18px] bg-vantage-pale px-6 py-4"
                aria-live="polite"
              >
                {mic.state === 'idle' ? (
                  <RoleplayButton tone="primary" onClick={mic.start}>
                    {l.check}
                  </RoleplayButton>
                ) : mic.state === 'blocked' ? (
                  <>
                    <div className="flex-[1_1_220px]">
                      <p className="text-[17px] font-semibold text-[#9A3412]">{l.blocked}</p>
                      <p className="text-[15px] text-vantage-stone">{l.blockedHelp}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Choice selected={false} onClick={mic.start}>
                        {l.retry}
                      </Choice>
                      {onTypeInstead && (
                        <Choice selected={false} disabled={!consent} onClick={onTypeInstead}>
                          {l.type}
                        </Choice>
                      )}
                    </div>
                  </>
                ) : (
                  <>
                    <VoiceBars level={mic.level} />
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.p
                        key={mic.state}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.22 }}
                        className="text-[17px] font-semibold text-vantage-forest"
                      >
                        {l[mic.state]}
                      </motion.p>
                    </AnimatePresence>
                  </>
                )}
              </div>
            </Appear>

            <label className="flex max-w-[33em] cursor-pointer items-start gap-3.5 text-[17px] leading-normal">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-px h-6 w-6 flex-none accent-vantage-forest"
              />
              <span>{t.consent}</span>
            </label>
          </div>

          <div className="flex flex-col gap-3">
            {error && (
              <p role="alert" className="text-base font-medium text-[#9A3412]">
                {error}
              </p>
            )}
            <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
              <RoleplayButton
                magnetic
                className="min-h-[58px] rounded-[16px] px-8 text-lg"
                disabled={!canStart}
                onClick={() => {
                  mic.stop()
                  onStart()
                }}
              >
                {starting ? l.starting : l.start}
              </RoleplayButton>
              <p className="max-w-[24em] text-[15px] leading-normal text-vantage-stone">{t.notice}</p>
            </div>
          </div>
        </div>
      </div>
    </Screen>
  )
}

function VoiceBars({ level, className }: { level: number; className?: string }) {
  return (
    <div aria-hidden className={cn('flex h-8 flex-none items-center gap-1 text-vantage-action', className)}>
      {[0.5, 0.8, 1, 0.75, 0.9, 0.6].map((weight, i) => (
        <span
          key={i}
          className="w-[5px] rounded-full bg-current transition-[height] duration-100"
          style={{ height: `${Math.round(16 + 84 * Math.min(1, level * weight))}%` }}
        />
      ))}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* 2. The live room                                                    */
/* ------------------------------------------------------------------ */

export function LiveRoom({
  state,
  character,
  roundLabel,
  elapsedSeconds,
  question,
  spokenWords,
  caption,
  level,
  micLevel,
  video,
  manner,
  endMessage,
  onForgot,
  onRepeat,
  onPauseToggle,
  onContinue,
}: {
  state: RoomState
  /** How the status line names them, such as "Officer". Comes from the scenario. */
  character: string
  roundLabel: string
  elapsedSeconds: number
  question: string
  /** How many words have been said so far. Leave out if word timings are not available: the whole line shows. */
  spokenWords?: number
  /** The learner's own words as they are recognised. */
  caption?: string
  /** The character's audio level, 0 to 1. */
  level?: number
  /** The learner's audio level, 0 to 1. */
  micLevel?: number
  /** Version 2: a video element. The sound bars move below the face. */
  video?: ReactNode
  /** How this character comes across. Changes how the sound bars move. */
  manner?: Pick<SoundBarsProps, 'pace' | 'warm' | 'firm'>
  endMessage: string
  onForgot: () => void
  onRepeat: () => void
  onPauseToggle: () => void
  onContinue: () => void
}) {
  const ended = state === 'ended'
  const paused = state === 'paused'
  const busy = state === 'connecting' || state === 'reconnecting'
  const words = question.split(' ')
  const said = state === 'speaking' && spokenWords !== undefined ? Math.min(spokenWords, words.length) : words.length
  const status: Record<RoomState, string> = {
    connecting: 'Opening the room',
    speaking: `${character} is speaking`,
    listening: 'Your turn. Take your time.',
    thinking: `${character} is thinking`,
    paused: 'Paused. Nothing is being recorded.',
    reconnecting: 'Reconnecting. Your answers are saved.',
    ended: 'Well done for finishing',
  }

  return (
    <Screen>
      <div className="flex min-h-[100dvh] flex-wrap bg-vantage-forest-deep text-vantage-cream">
        <div className="relative flex min-h-[260px] flex-[1_1_380px] items-center justify-center">
          <SoundBars
            {...manner}
            state={state}
            level={level}
            centerY={video ? 0.86 : 0.5}
            span={video ? 0.4 : 0.56}
            label={`Sound bars, ${state === 'speaking' ? `rising while ${character} talks` : 'quiet'}`}
            className="!absolute inset-0"
          />
          {video && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 1.2 }}
              className="relative aspect-square w-[min(65%,340px)] overflow-hidden rounded-full [&>video]:h-full [&>video]:w-full [&>video]:object-cover"
            >
              {video}
            </motion.div>
          )}
        </div>

        <div className="flex min-w-0 flex-[1.45_1_420px] flex-col justify-between gap-8 px-[clamp(22px,5vw,72px)] py-9">
          <div className="flex justify-between gap-4 text-[15px] text-[#CFE6D6]">
            <span>{roundLabel}</span>
            <span className="tabular-nums">{formatTime(elapsedSeconds)}</span>
          </div>

          <div className="flex flex-col gap-7">
            <div aria-live="polite" className="min-h-[26px] text-[17px] font-medium text-vantage-mint">
              <AnimatePresence mode="wait" initial={false}>
                <motion.p
                  key={state}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                >
                  {state === 'thinking' || busy ? <ShinyText text={status[state]} color="#86EFAC" shineColor="#F0FDF4" speed={3} /> : status[state]}
                </motion.p>
              </AnimatePresence>
            </div>
            {ended ? (
              <Headline
                text="That’s the end of this round."
                className="min-h-[2.2em] max-w-[15em] text-[clamp(34px,4.3vw,56px)] font-semibold leading-[1.1] tracking-[-0.03em]"
              />
            ) : (
              <h1 className="min-h-[2.2em] max-w-[15em] text-balance text-[clamp(34px,4.3vw,56px)] font-semibold leading-[1.1] tracking-[-0.03em]">
                <span className="sr-only">{question}</span>
                <motion.span aria-hidden key={question} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4 }}>
                  {words.map((word, i) => (
                    <motion.span key={i} initial={false} animate={{ color: i < said ? '#FAF7F0' : '#8FB49C' }} transition={{ duration: 0.35 }}>
                      {word}{' '}
                    </motion.span>
                  ))}
                </motion.span>
              </h1>
            )}
            <div className="flex min-h-[92px] items-start gap-[18px]">
              {state === 'listening' && <VoiceBars level={micLevel ?? 0.35} className="text-vantage-cream" />}
              <p className="max-w-[30em] text-xl leading-normal text-[#E3EFE6]">
                {ended
                  ? endMessage
                  : paused
                    ? 'Breathe. Start again when you’re ready.'
                    : (caption ?? '')
                        .split(' ')
                        .filter(Boolean)
                        .map((word, i) => (
                          <motion.span key={`${i}-${word}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.3 }}>
                            {word}{' '}
                          </motion.span>
                        ))}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            {ended ? (
              <Appear order={4}>
                <RoleplayButton magnetic tone="mint" onClick={onContinue}>
                  See how it went
                </RoleplayButton>
              </Appear>
            ) : (
              <>
                <RoleplayButton tone="cream" className="flex-[1_1_100%] sm:flex-none" disabled={busy || paused} onClick={onForgot}>
                  I don’t remember
                </RoleplayButton>
                <RoleplayButton tone="onDark" className="flex-1 sm:flex-none" disabled={busy || paused} onClick={onRepeat}>
                  Say that again
                </RoleplayButton>
                <RoleplayButton tone="onDark" className="flex-1 sm:flex-none" disabled={busy} onClick={onPauseToggle}>
                  {paused ? 'Carry on' : 'Pause'}
                </RoleplayButton>
              </>
            )}
          </div>
        </div>
      </div>
    </Screen>
  )
}

/* ------------------------------------------------------------------ */
/* 3. Debrief                                                          */
/* ------------------------------------------------------------------ */

export function Debrief({
  headline,
  summary,
  answers,
  focusId,
  playingId,
  nextSteps,
  onRetry,
  onPlay,
}: {
  headline: string
  summary: string
  answers: DebriefAnswer[]
  /** The one answer worth another go. It is selected when the page opens. */
  focusId: string | null
  playingId?: string | null
  nextSteps: string[]
  onRetry: (answerId: string) => void
  /** Called again with the same id to stop. */
  onPlay: (answerId: string) => void
}) {
  const [selectedId, setSelectedId] = useState(focusId ?? answers[0]?.id)
  const selected = answers.find((a) => a.id === selectedId) ?? answers[0]
  const longest = Math.max(1, ...answers.map((a) => a.seconds))

  return (
    <Screen>
      <div className="flex min-h-[100dvh] flex-col gap-11 bg-vantage-cream px-[clamp(20px,5vw,72px)] pb-12 pt-10 text-vantage-ink">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <Headline text={headline} className="max-w-[9em] text-[clamp(36px,4.6vw,60px)] font-semibold leading-[1.06] tracking-[-0.035em]" />
          <Appear order={3}>
            <p className="max-w-[21em] text-[17px] leading-relaxed text-[#44403C]">{summary}</p>
          </Appear>
        </div>

        {selected && (
          <>
            <div className="flex flex-col gap-3.5">
              <div className="flex h-[clamp(150px,28vh,250px)] items-end gap-[clamp(4px,0.9vw,12px)]">
                {answers.map((answer, i) => {
                  const on = answer.id === selected.id
                  return (
                    <button
                      key={answer.id}
                      type="button"
                      aria-pressed={on}
                      aria-label={`Answer ${i + 1}, ${answer.seconds} seconds. ${answer.question}`}
                      onClick={() => setSelectedId(answer.id)}
                      className="group flex h-full min-w-0 flex-1 items-end focus-visible:outline-none"
                    >
                      <motion.span
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{ duration: 0.7, ease: EASE, delay: 0.25 + i * 0.035 }}
                        className={cn(
                          'block w-full origin-bottom rounded-[clamp(4px,0.8vw,10px)] transition-colors group-focus-visible:ring-[3px] group-focus-visible:ring-vantage-action group-focus-visible:ring-offset-2',
                          answer.id === focusId ? 'bg-vantage-action' : on ? 'bg-[#4E9A69]' : 'bg-[#CFE3D3] group-hover:bg-[#B4D3BC]',
                          on && 'ring-[3px] ring-vantage-forest ring-offset-[3px] ring-offset-vantage-cream'
                        )}
                        style={{ height: `${Math.max(6, Math.round((answer.seconds / longest) * 100))}%` }}
                      />
                    </button>
                  )
                })}
              </div>
              <div className="flex justify-between gap-4 text-[15px] text-vantage-stone">
                <span>First question</span>
                <span className="text-center">Taller means a longer answer</span>
                <span>Last</span>
              </div>
            </div>

            <div className="flex flex-wrap items-stretch gap-6">
              <SpotlightCard
                role="region"
                aria-label="Coaching for this answer"
                spotlightColor="#86EFAC"
                spotlightSize={320}
                intensity={0.14}
                borderGlow={0.4}
                style={{ background: '#14532D', boxShadow: 'none' }}
                className="flex min-w-0 flex-[1.7_1_320px] flex-col justify-between gap-7 !rounded-2xl !p-[clamp(24px,3vw,32px)] text-vantage-cream"
              >
                <motion.div
                  key={selected.id}
                  aria-live="polite"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.4, ease: EASE }}
                  className="flex flex-col gap-3.5"
                >
                  <p className="text-base text-vantage-pale-border">
                    You spoke for <CountUp to={selected.seconds} duration={0.8} trigger="load" className="tabular-nums" /> seconds
                  </p>
                  <h2 className="text-balance text-[clamp(24px,2.6vw,30px)] font-semibold leading-tight tracking-[-0.02em]">{selected.question}</h2>
                  <p className="max-w-[32em] text-lg leading-relaxed text-[#E3EFE6]">{selected.coaching}</p>
                </motion.div>
                <div className="flex flex-wrap gap-3">
                  <RoleplayButton tone="mint" className="flex-1 sm:flex-none" onClick={() => onRetry(selected.id)}>
                    Try this one again
                  </RoleplayButton>
                  <RoleplayButton tone="onDark" className="flex-1 sm:flex-none" onClick={() => onPlay(selected.id)}>
                    {playingId === selected.id ? 'Stop' : 'Hear it back'}
                  </RoleplayButton>
                </div>
              </SpotlightCard>
              <section className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5 rounded-2xl bg-vantage-surface p-[clamp(24px,3vw,32px)]">
                <h2 className="text-[22px] font-semibold">What happens now</h2>
                {nextSteps.map((step) => (
                  <p key={step} className="text-[17px] leading-relaxed text-[#44403C]">
                    {step}
                  </p>
                ))}
              </section>
            </div>
          </>
        )}
      </div>
    </Screen>
  )
}

/* ------------------------------------------------------------------ */
/* Demo: made-up people, scripted conversation. Delete once wired up.  */
/* ------------------------------------------------------------------ */

const DEMO_SETTLE_COPY: Record<Language, SettleInCopy> = {
  en: {
    setUpBy: 'Set up for you',
    greeting: 'Hello, Maria. Take a breath.',
    intro:
      'You’re about to talk to a practice officer. They’ll ask about you and Daniel for around 15 minutes. You can pause whenever you like, and “I don’t remember” is a good answer.',
    consent: 'I agree to this practice round being recorded.',
    notice: 'This is practice. It isn’t USCIS, and it isn’t legal advice.',
  },
  es: {
    setUpBy: 'Preparado para usted',
    greeting: 'Hola, Maria. Respire hondo.',
    intro:
      'Va a hablar con un oficial de práctica. Le hará preguntas sobre usted y Daniel durante unos 15 minutos. Puede hacer una pausa cuando quiera, y “no recuerdo” es una buena respuesta.',
    consent: 'Acepto que se grabe esta sesión de práctica.',
    notice: 'Esto es una práctica. No es USCIS ni es asesoría legal.',
  },
}

const DEMO_LINES = [
  ['How did you and Daniel first meet?', 'At my cousin’s birthday, in June 2019. He asked me to dance and I said no.'],
  ['What made you change your mind?', 'He came back twenty minutes later with cake.'],
  ['When did you get married, and who was there?', 'June 14, 2021, at the courthouse. My mother came, and his two brothers.'],
] as const

const DEMO_ANSWERS: DebriefAnswer[] = (
  [
    ['Please state your full legal name.', 6],
    ['What is your spouse’s full legal name?', 5],
    ['How and when did you first meet your spouse?', 14],
    ['When did the relationship become romantic?', 11],
    ['Who proposed, and where?', 16],
    ['When and where did you get married?', 48],
    ['Where do you currently live together?', 9],
    ['Describe your home briefly.', 18],
    ['Who usually wakes up first, and who cooks?', 12],
    ['Where do you both work?', 10],
    ['Do you have joint accounts and file taxes together?', 7],
    ['What did you do together recently?', 15],
    ['Do you have children living with you?', 8],
    ['Have you traveled outside the United States since filing?', 9],
  ] as const
).map(([question, seconds], i) => ({
  id: `answer-${i + 1}`,
  question,
  seconds,
  coaching:
    seconds > 40
      ? 'You answered in the first few seconds, then kept going. Give the date and the place, then stop. The officer will ask if they want more.'
      : 'Clear and direct. You answered the question, then stopped.',
}))

/** Plays a fixed conversation through the same props a LiveKit session will drive. */
function useScriptedRound() {
  const [turn, setTurn] = useState({ line: 0, state: 'speaking' as RoomState, words: 0, forgot: false })
  const [paused, setPaused] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const ended = turn.state === 'ended'

  useEffect(() => {
    if (paused || ended) return
    const timer = window.setInterval(() => setElapsed((s) => s + 1), 1000)
    return () => window.clearInterval(timer)
  }, [paused, ended])

  useEffect(() => {
    if (paused || ended) return
    const delay = turn.state === 'speaking' ? 270 : turn.state === 'listening' ? 330 : 1300
    const timer = window.setTimeout(() => {
      setTurn((t) => {
        if (t.state === 'thinking') {
          return t.line + 1 < DEMO_LINES.length ? { line: t.line + 1, state: 'speaking', words: 0, forgot: false } : { ...t, state: 'ended' }
        }
        const text = t.state === 'speaking' ? DEMO_LINES[t.line][0] : t.forgot ? 'I don’t remember.' : DEMO_LINES[t.line][1]
        if (t.words < text.split(' ').length + 2) return { ...t, words: t.words + 1 }
        return t.state === 'speaking' ? { ...t, state: 'listening', words: 0 } : { ...t, state: 'thinking' }
      })
    }, delay)
    return () => window.clearTimeout(timer)
  }, [turn, paused, ended])

  const answer = turn.forgot ? 'I don’t remember.' : DEMO_LINES[turn.line][1]
  return {
    state: paused ? ('paused' as const) : turn.state,
    elapsedSeconds: elapsed,
    question: DEMO_LINES[turn.line][0],
    spokenWords: turn.words,
    caption: turn.state === 'speaking' ? '' : turn.state === 'listening' ? answer.split(' ').slice(0, turn.words).join(' ') : answer,
    onForgot: () => setTurn((t) => ({ ...t, state: 'listening', words: 0, forgot: true })),
    onRepeat: () => setTurn((t) => ({ ...t, state: 'speaking', words: 0, forgot: false })),
    onPauseToggle: () => setPaused((p) => !p),
  }
}

function DemoRoom({ onContinue }: { onContinue: () => void }) {
  const round = useScriptedRound()
  return (
    <LiveRoom
      {...round}
      character="Officer"
      roundLabel="Practice round 2"
      endMessage="Take a moment. Your results are ready when you are."
      onContinue={onContinue}
    />
  )
}

export function RoleplayClientDemo() {
  const [screen, setScreen] = useState<'settle' | 'room' | 'debrief'>('settle')
  const [language, setLanguage] = useState<Language>('en')
  const [playing, setPlaying] = useState<string | null>(null)

  if (screen === 'settle') {
    const start = () => setScreen('room')
    return <SettleIn copy={DEMO_SETTLE_COPY} language={language} onLanguageChange={setLanguage} onStart={start} onTypeInstead={start} />
  }
  if (screen === 'room') return <DemoRoom onContinue={() => setScreen('debrief')} />
  return (
    <Debrief
      headline="You were easy to follow, Maria."
      summary="14 questions answered. You paused when you needed to. There’s one answer worth another go."
      answers={DEMO_ANSWERS}
      focusId="answer-6"
      playingId={playing}
      nextSteps={[
        'Practise again whenever you’re ready. One better answer is enough for today.',
        'We only coach how you answer, never what to say. The true answer is always the right one.',
      ]}
      onRetry={() => setScreen('room')}
      onPlay={(id) => setPlaying((current) => (current === id ? null : id))}
    />
  )
}
