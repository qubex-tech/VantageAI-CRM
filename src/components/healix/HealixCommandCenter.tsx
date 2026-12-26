'use client'

import { useEffect, useState } from 'react'
import { ArrowRight, Phone, PhoneForwarded, PhoneOff } from 'lucide-react'
import { Card } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  setHealixContextOverride,
  setHealixPendingPrompt,
  setHealixPanelOpen,
} from '@/components/healix/HealixButton'
import { HealixAvatar } from '@/components/healix/HealixAvatar'
import Magnet from '@/components/react-bits/Magnet'
import type { HealixContextPayload } from '@/hooks/useHealixContext'

export interface HealixFrontDeskStats {
  callsHandled: number
  transfersSuccessful: number
  transfersUnsuccessful: number
  transfersAttempted: number
  days: number
  periodLabel?: string
}

interface HealixCommandCenterProps {
  context: HealixContextPayload
  frontDeskStats?: HealixFrontDeskStats
}

const frontDeskPrompts = [
  {
    label: 'Inbound call summary',
    prompt: 'Summarize inbound call volume and outcomes for the selected date range.',
  },
  {
    label: 'Transfer performance',
    prompt: 'How are call transfers performing? Break down successful vs failed transfers.',
  },
  {
    label: 'Failed transfer patterns',
    prompt: 'Which failed transfers stand out, and what might be causing them?',
  },
]

export function HealixCommandCenter({ context, frontDeskStats }: HealixCommandCenterProps) {
  const [prompt, setPrompt] = useState('')

  useEffect(() => {
    setHealixContextOverride(context)
    return () => {
      setHealixContextOverride(null)
    }
  }, [context])

  const sendPrompt = (value: string) => {
    const trimmed = value.trim()
    if (!trimmed) return
    setHealixPendingPrompt(trimmed)
    setHealixPanelOpen(true)
    setPrompt('')
  }

  const handleSubmit = (event?: React.FormEvent) => {
    event?.preventDefault()
    sendPrompt(prompt)
  }

  return (
    <Card className="border border-vantage-border bg-white shadow-card overflow-hidden">
      <div className="p-4">
        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <div className="flex-1 flex items-center gap-2 rounded-[10px] border border-vantage-border bg-vantage-surface/70 focus-within:border-vantage-pale-border focus-within:bg-white transition-colors px-3">
            <HealixAvatar state="idle" size={22} className="flex-shrink-0" />
            <Input
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  handleSubmit()
                }
              }}
              placeholder="Ask Healix…"
              className="border-0 bg-transparent shadow-none focus-visible:ring-0 py-5 text-sm placeholder:text-vantage-stone min-w-0"
              aria-label="Message Healix"
            />
          </div>
          <Magnet padding={36} magnetStrength={3.2} maxOffset={6} tilt={8} scale={1.03}>
            <Button
              type="submit"
              size="sm"
              className="rounded-[10px] bg-vantage-forest hover:bg-vantage-forest-deep text-white flex-shrink-0 gap-1.5"
            >
              Ask
              <ArrowRight className="h-3.5 w-3.5 hidden sm:inline" />
            </Button>
          </Magnet>
        </form>

        {frontDeskStats && (
          <div className="mt-3 grid grid-cols-3 gap-2 sm:hidden">
            <div className="flex flex-col items-center gap-0.5 rounded-lg bg-vantage-pale py-2">
              <Phone className="h-3.5 w-3.5 text-vantage-action" />
              <span className="text-sm font-semibold text-vantage-forest">{frontDeskStats.callsHandled}</span>
              <span className="text-[10px] text-vantage-stone text-center leading-tight">
                Calls ({frontDeskStats.periodLabel ?? `${frontDeskStats.days}d`})
              </span>
            </div>
            <div className="flex flex-col items-center gap-0.5 rounded-lg bg-vantage-surface py-2">
              <PhoneForwarded className="h-3.5 w-3.5 text-orange-400" />
              <span className="text-sm font-semibold text-orange-400">{frontDeskStats.transfersSuccessful}</span>
              <span className="text-[10px] text-vantage-stone text-center leading-tight">Transferred</span>
            </div>
            <div className="flex flex-col items-center gap-0.5 rounded-lg bg-vantage-surface py-2">
              <PhoneOff className="h-3.5 w-3.5 text-red-600" />
              <span className="text-sm font-semibold text-red-600">{frontDeskStats.transfersUnsuccessful}</span>
              <span className="text-[10px] text-vantage-stone text-center leading-tight">Failed</span>
            </div>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          {frontDeskStats && (
            <span className="text-xs text-vantage-stone hidden sm:flex flex-wrap items-center gap-3">
              <span className="flex items-center gap-1">
                <Phone className="h-3.5 w-3.5 text-vantage-action" />
                <span>
                  <span className="font-medium text-vantage-forest">{frontDeskStats.callsHandled}</span>{' '}
                  inbound calls ({frontDeskStats.periodLabel ?? `${frontDeskStats.days}d`})
                </span>
              </span>
              <span className="text-vantage-border">·</span>
              <span className="flex items-center gap-1">
                <PhoneForwarded className="h-3.5 w-3.5 text-orange-400" />
                <span>
                  <span className="font-medium text-orange-400">{frontDeskStats.transfersSuccessful}</span>{' '}
                  transferred
                </span>
              </span>
              <span className="text-vantage-border">·</span>
              <span className="flex items-center gap-1">
                <PhoneOff className="h-3.5 w-3.5 text-red-600" />
                <span>
                  <span className="font-medium text-red-600">{frontDeskStats.transfersUnsuccessful}</span>{' '}
                  failed to transfer
                </span>
              </span>
            </span>
          )}
          <div className="flex flex-wrap gap-1.5">
            {frontDeskPrompts.map((item) => (
              <Magnet key={item.label} padding={24} magnetStrength={4.2} maxOffset={4}>
                <button
                  type="button"
                  className="text-xs text-vantage-stone hover:text-vantage-forest hover:bg-vantage-pale px-2 py-1 rounded-full transition-colors"
                  onClick={() => sendPrompt(item.prompt)}
                >
                  {item.label}
                </button>
              </Magnet>
            ))}
          </div>
        </div>
      </div>
    </Card>
  )
}
