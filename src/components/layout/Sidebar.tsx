'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { 
  Home, 
  Users, 
  Calendar, 
  Settings, 
  Menu, 
  X,
  ChevronLeft,
  LogOut,
  Phone,
  Workflow,
  Zap,
  Sparkles,
  Megaphone,
  FileText,
  CheckSquare,
  BarChart3,
  Inbox,
  BookOpen,
  List,
  Mic,
  Scale
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useEffect, useRef, useState } from 'react'
import { LogoutButton } from './LogoutButton'
import { useSidebar } from './SidebarProvider'
import { useAppUser } from './AppUserProvider'
import Image from 'next/image'

const navItems = [
  { href: '/dashboard', label: 'Dashboard', icon: Home },
  { href: '/aria', label: 'Aria', icon: Mic },
  { href: '/immigration', label: 'Rehearsal', icon: Scale },
  { href: '/roleplay', label: 'Scenarios', icon: Scale },
  { href: '/analytics', label: 'Analytics', icon: BarChart3 },
  { href: '/patients', label: 'Patients', icon: Users },
  { href: '/lists', label: 'Lists', icon: List },
  { href: '/appointments', label: 'Appointments', icon: Calendar },
  { href: '/appointment-optimization', label: 'Slot Fill', icon: Sparkles },
  { href: '/tasks', label: 'Tasks', icon: CheckSquare },
  { href: '/communications', label: 'Inbox', icon: Inbox },
  { href: '/knowledge-base', label: 'Knowledge Base', icon: BookOpen },
  { href: '/forms', label: 'Forms', icon: FileText },
  { href: '/marketing', label: 'Marketing', icon: Megaphone },
  { href: '/calls', label: 'Calls', icon: Phone },
  { href: '/workflows/automations', label: 'Workflow Automations', icon: Zap },
  { href: '/settings', label: 'Settings', icon: Settings },
]

export function Sidebar() {
  const pathname = usePathname()
  const { isOpen, setIsOpen, isCollapsed, setIsCollapsed, isPreVisitFocus } = useSidebar()
  const { practiceName, ariaScribeEnabled, immigrationRehearsalEnabled } = useAppUser()
  const [inboxUnread, setInboxUnread] = useState(0)
  const lastUnreadRef = useRef(0)

  // Close mobile menu when route changes
  useEffect(() => {
    setIsOpen(false)
  }, [pathname])

  // Auto-collapse on Inbox for more space
  useEffect(() => {
    if (pathname.startsWith('/communications')) {
      setIsCollapsed(true)
    } else if (!isPreVisitFocus) {
      setIsCollapsed(false)
    }
  }, [pathname, setIsCollapsed, isPreVisitFocus])

  const effectiveCollapsed = isCollapsed || isPreVisitFocus

  // Prevent body scroll when mobile menu is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = 'unset'
    }
    return () => {
      document.body.style.overflow = 'unset'
    }
  }, [isOpen])

  useEffect(() => {
    const readUnread = () => {
      if (typeof window === 'undefined') return
      const raw = window.localStorage.getItem('inboxUnreadCount')
      const nextValue = raw ? Number(raw) : 0
      setInboxUnread(Number.isFinite(nextValue) ? nextValue : 0)
    }

    readUnread()
    const handleUpdate = () => readUnread()
    window.addEventListener('storage', handleUpdate)
    window.addEventListener('inbox-unread-updated', handleUpdate)
    return () => {
      window.removeEventListener('storage', handleUpdate)
      window.removeEventListener('inbox-unread-updated', handleUpdate)
    }
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !('EventSource' in window)) {
      return
    }

    const source = new EventSource('/api/notifications/inbox')

    const handleUnread = (event: MessageEvent) => {
      try {
        const payload = JSON.parse(event.data ?? '{}') as {
          unreadCount?: number
          latest?: { patientName?: string; lastMessageSnippet?: string }
        }
        const nextValue = Number(payload.unreadCount ?? 0)
        if (!Number.isFinite(nextValue)) return
        setInboxUnread(nextValue)
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('inboxUnreadCount', String(nextValue))
          window.dispatchEvent(
            new CustomEvent('inbox-unread-updated', { detail: { source: 'sse' } })
          )
        }
        if (
          nextValue > lastUnreadRef.current &&
          typeof window !== 'undefined' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          new Notification(
            payload.latest?.patientName
              ? `New message from ${payload.latest.patientName}`
              : 'New message received',
            {
              body: payload.latest?.lastMessageSnippet || 'New message received',
            }
          )
        }
        lastUnreadRef.current = nextValue
      } catch {
        // Ignore malformed payloads.
      }
    }

    source.addEventListener('unread', handleUnread)

    return () => {
      source.removeEventListener('unread', handleUnread)
      source.close()
    }
  }, [])

  return (
    <>
      {/* Mobile menu button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="fixed top-4 left-4 z-50 md:hidden p-2 rounded-md bg-white border border-vantage-border shadow-sm hover:bg-vantage-surface transition-colors"
        aria-label="Toggle menu"
      >
        {isOpen ? (
          <X className="h-5 w-5 text-vantage-ink" />
        ) : (
          <Menu className="h-5 w-5 text-vantage-ink" />
        )}
      </button>


      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/50 z-40 md:hidden"
          onClick={() => setIsOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "fixed left-0 top-0 bg-white border-r border-vantage-border transition-all duration-300 ease-in-out",
          // On mobile: slide in/out, sit above overlay (z-45 equivalent via z-[45])
          // Stop at BottomNav height so logout is always visible
          "h-[calc(100dvh-4rem)] md:h-full",
          "z-[45] md:z-40",
          isOpen ? "translate-x-0" : "-translate-x-full",
          "md:translate-x-0",
          effectiveCollapsed ? "md:w-16" : "md:w-64",
          "w-72" // slightly wider on mobile for comfort
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo/Header */}
          <div className={cn(
            "flex items-center justify-between gap-3 border-b border-vantage-border",
            // On mobile: indent enough to clear the fixed hamburger/X button (left-4 + p-2 + icon = ~52px)
            "pl-14 pr-4 md:px-4",
            !effectiveCollapsed && practiceName ? "h-auto min-h-14 py-3" : "h-14"
          )}>
            {!effectiveCollapsed && (
              <Link
                href="/dashboard"
                className="flex flex-col gap-1 min-w-0 flex-1 py-1 -mx-1 rounded-md hover:bg-vantage-surface transition-colors focus:outline-none focus:ring-2 focus:ring-vantage-pale-border focus:ring-inset"
                onClick={() => setIsOpen(false)}
              >
                <Image
                  src="/logo.png"
                  alt="Vantage AI"
                  width={132}
                  height={24}
                  className="h-6 w-auto object-contain object-left"
                  style={{ width: 'auto', height: '1.5rem' }}
                  priority
                />
                {practiceName && (
                  <span className="text-xs font-medium text-vantage-stone truncate max-w-[180px]">
                    {practiceName}
                  </span>
                )}
              </Link>
            )}
            {effectiveCollapsed && (
              <div className="w-full flex justify-center flex-1">
                <div className="w-8 h-8 rounded-lg bg-vantage-forest flex items-center justify-center flex-shrink-0">
                  <span className="text-white text-xs font-semibold">V</span>
                </div>
              </div>
            )}
            {/* Collapse button (desktop only) */}
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="hidden md:flex items-center justify-center h-8 w-8 rounded-md border border-vantage-border hover:bg-vantage-surface text-vantage-stone hover:text-vantage-ink transition-colors flex-shrink-0"
              aria-label={effectiveCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              disabled={isPreVisitFocus}
            >
              <ChevronLeft 
                className={cn(
                  "h-4 w-4 transition-transform",
                  effectiveCollapsed && "rotate-180"
                )} 
              />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-4 py-4 space-y-1 overflow-y-auto">
            {navItems
              .filter((item) => {
                if (item.href === '/aria') return ariaScribeEnabled
                if (item.href === '/immigration' || item.href === '/roleplay') return immigrationRehearsalEnabled
                return true
              })
              .map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
              
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsOpen(false)}
                  className={cn(
                    "relative flex items-center gap-3 px-3 py-2.5 md:py-2 rounded-[10px] text-sm font-medium transition-colors",
                    "hover:bg-vantage-surface",
                    isActive
                      ? "bg-vantage-pale text-vantage-forest font-semibold"
                      : "text-vantage-stone hover:text-vantage-ink",
                    effectiveCollapsed && "justify-center"
                  )}
                >
                  <Icon className={cn("h-5 w-5 flex-shrink-0", isActive ? "text-vantage-action" : "text-vantage-muted")} />
                  {!effectiveCollapsed && <span>{item.label}</span>}
                  {effectiveCollapsed && (
                    <span className="sr-only">{item.label}</span>
                  )}
                  {item.href === '/communications' && inboxUnread > 0 && (
                    <span
                      className={cn(
                        "ml-auto inline-flex min-w-[20px] items-center justify-center rounded-full bg-vantage-forest px-2 py-0.5 text-[11px] font-semibold text-white",
                        effectiveCollapsed &&
                          "absolute -top-1 -right-1 ml-0 min-w-0 px-1.5 py-1 text-[10px] shadow"
                      )}
                    >
                      {inboxUnread > 99 ? '99+' : inboxUnread}
                    </span>
                  )}
                </Link>
              )
            })}
          </nav>

          {/* Logout button — always visible above BottomNav */}
          <div className="px-4 py-4 border-t border-vantage-border">
            <div className={cn(
              "flex items-center",
              effectiveCollapsed && "justify-center"
            )}>
              {effectiveCollapsed ? (
                <LogoutButton variant="icon" />
              ) : (
                <LogoutButton />
              )}
            </div>
          </div>
        </div>
      </aside>

      {/* Spacer for desktop sidebar - removed, sidebar is fixed */}
    </>
  )
}

