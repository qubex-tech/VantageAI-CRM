'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Calendar, Home, Users, Inbox, MoreHorizontal, CheckSquare } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useState, useEffect, useRef } from 'react'
import { setHealixPanelOpen, useHealixPanelOpen } from '@/components/healix/HealixButton'
import { HealixAvatar } from '@/components/healix/HealixAvatar'
import { useAppUser } from '@/components/layout/AppUserProvider'

const primaryNavItems = [
  { href: '/dashboard', label: 'Home', icon: Home },
  { href: '/patients', label: 'Patients', icon: Users },
  { href: '/appointments', label: 'Appts', icon: Calendar },
  { href: '/communications', label: 'Inbox', icon: Inbox },
]

const moreNavItems = [
  { href: '/aria', label: 'Aria' },
  { href: '/immigration', label: 'Rehearsal' },
  { href: '/roleplay', label: 'Scenarios' },
  { href: '/lists', label: 'Lists' },
  { href: '/tasks', label: 'Tasks', icon: CheckSquare },
  { href: '/forms', label: 'Forms' },
  { href: '/marketing', label: 'Marketing' },
  { href: '/calls', label: 'Calls' },
  { href: '/analytics', label: 'Analytics' },
  { href: '/workflows/automations', label: 'Workflows' },
  { href: '/settings', label: 'Settings' },
]

export function BottomNav() {
  const pathname = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)
  const healixOpen = useHealixPanelOpen()
  const { ariaScribeEnabled, immigrationRehearsalEnabled } = useAppUser()

  useEffect(() => {
    setMoreOpen(false)
  }, [pathname])

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMoreOpen(false)
      }
    }
    if (moreOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [moreOpen])

  const isMoreActive = moreNavItems.some(item => pathname.startsWith(item.href))

  return (
    <>
      {moreOpen && (
        <div 
          className="fixed inset-0 bg-black/20 z-40 md:hidden"
          onClick={() => setMoreOpen(false)}
        />
      )}
      
      <nav className="fixed bottom-0 left-0 right-0 z-50 border-t border-vantage-border bg-white/95 backdrop-blur-sm md:hidden safe-area-pb">
        {moreOpen && (
          <div 
            ref={menuRef}
            className="absolute bottom-full left-0 right-0 bg-white border-t border-vantage-border shadow-lg rounded-t-2xl px-4 py-3 animate-in slide-in-from-bottom-2 duration-200"
          >
            <div className="grid grid-cols-3 gap-2">
              {moreNavItems
                .filter((item) => {
                  if (item.href === '/aria') return ariaScribeEnabled
                  if (item.href === '/immigration' || item.href === '/roleplay') return immigrationRehearsalEnabled
                  return true
                })
                .map((item) => {
                const isActive = pathname.startsWith(item.href)
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1.5 px-3 py-3 text-xs rounded-xl transition-colors",
                      isActive
                        ? "bg-vantage-pale text-vantage-forest font-semibold"
                        : "text-vantage-stone hover:bg-vantage-surface active:bg-vantage-pale"
                    )}
                  >
                    <span className={cn("font-medium", isActive && "font-semibold")}>{item.label}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        )}

        <div className="flex h-16 items-center justify-around px-2">
          {primaryNavItems.map((item) => {
            const Icon = item.icon
            const isActive = pathname.startsWith(item.href)
            
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 min-w-[56px] text-[11px] transition-colors rounded-lg active:bg-vantage-pale",
                  isActive
                    ? "text-vantage-forest"
                    : "text-vantage-stone"
                )}
              >
                <Icon className={cn("h-6 w-6", isActive ? "text-vantage-action" : "text-vantage-stone")} />
                <span className={cn("font-medium", isActive && "font-semibold")}>{item.label}</span>
              </Link>
            )
          })}
          
          <button
            onClick={() => setHealixPanelOpen(!healixOpen)}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 min-w-[56px] text-[11px] transition-colors rounded-lg active:bg-vantage-pale",
              healixOpen ? "text-vantage-forest" : "text-vantage-stone"
            )}
            aria-label="Open Healix"
          >
            <HealixAvatar state="idle" size={26} />
            <span className={cn("font-medium", healixOpen && "font-semibold")}>Healix</span>
          </button>

          <button
            onClick={() => setMoreOpen(!moreOpen)}
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 px-3 py-1.5 min-w-[56px] text-[11px] transition-colors rounded-lg active:bg-vantage-pale",
              isMoreActive || moreOpen
                ? "text-vantage-forest"
                : "text-vantage-stone"
            )}
          >
            <MoreHorizontal className={cn("h-6 w-6", (isMoreActive || moreOpen) ? "text-vantage-action" : "text-vantage-stone")} />
            <span className={cn("font-medium", (isMoreActive || moreOpen) && "font-semibold")}>More</span>
          </button>
        </div>
      </nav>
    </>
  )
}

