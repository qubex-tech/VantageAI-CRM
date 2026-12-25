'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { 
  Home, 
  Calendar, 
  MessageSquare,
  Settings,
  Activity,
  CheckSquare,
  Menu, 
  X,
  ChevronLeft,
  LogOut
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { useEffect, useState } from 'react'

const navItems = [
  { href: '/portal', label: 'Home', icon: Home },
  { href: '/portal/appointments', label: 'Appointments', icon: Calendar },
  { href: '/portal/messages', label: 'Messages', icon: MessageSquare },
  { href: '/portal/tasks', label: 'Tasks', icon: CheckSquare },
  { href: '/portal/preferences', label: 'Profile and Preferences', icon: Settings },
  { href: '/portal/activity', label: 'Activity', icon: Activity },
]

export function PortalSidebar() {
  const pathname = usePathname()
  const [isOpen, setIsOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)

  // Close mobile menu when route changes
  useEffect(() => {
    setIsOpen(false)
  }, [pathname])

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

  const handleLogout = () => {
    // Clear session and redirect to auth
    document.cookie = 'portal_session=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT'
    window.location.href = '/portal/auth'
  }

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
          "fixed left-0 top-0 h-full bg-white border-r border-vantage-border z-40 transition-all duration-300 ease-in-out",
          // Mobile: slide in from left
          isOpen ? "translate-x-0" : "-translate-x-full",
          "md:translate-x-0", // Desktop: always visible
          // Collapsed state (desktop only)
          isCollapsed ? "md:w-16" : "md:w-64",
          "w-64" // Mobile width
        )}
      >
        <div className="flex flex-col h-full">
          {/* Logo/Header */}
          <div className="flex items-center justify-between h-14 px-4 border-b border-vantage-border">
            {!isCollapsed && (
              <Link 
                href="/portal" 
                className="text-lg font-semibold text-vantage-ink tracking-tight"
                onClick={() => setIsOpen(false)}
              >
                Patient Portal
              </Link>
            )}
            {isCollapsed && (
              <div className="w-full flex justify-center">
                <div className="w-8 h-8 rounded-md bg-vantage-forest flex items-center justify-center">
                  <span className="text-white text-xs font-semibold">P</span>
                </div>
              </div>
            )}
            {/* Collapse button (desktop only) */}
            <button
              onClick={() => setIsCollapsed(!isCollapsed)}
              className="hidden md:flex items-center justify-center w-8 h-8 rounded-md hover:bg-vantage-surface text-vantage-stone hover:text-vantage-ink transition-colors"
              aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              <ChevronLeft 
                className={cn(
                  "h-4 w-4 transition-transform",
                  isCollapsed && "rotate-180"
                )} 
              />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {navItems.map((item) => {
              const Icon = item.icon
              const isActive = pathname === item.href || pathname.startsWith(item.href + '/')
              
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setIsOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-3 py-2 rounded-[10px] text-sm font-medium transition-colors",
                    "hover:bg-vantage-surface",
                    isActive
                      ? "bg-vantage-pale text-vantage-forest"
                      : "text-vantage-stone hover:text-vantage-ink",
                    isCollapsed && "justify-center"
                  )}
                >
                  <Icon className={cn("h-5 w-5 flex-shrink-0", isActive ? "text-vantage-action" : "text-vantage-muted")} />
                  {!isCollapsed && <span>{item.label}</span>}
                  {isCollapsed && (
                    <span className="sr-only">{item.label}</span>
                  )}
                </Link>
              )
            })}
          </nav>

          {/* Logout button */}
          <div className="px-3 py-4 border-t border-vantage-border">
            <button
              onClick={handleLogout}
              className={cn(
                "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors w-full",
                "hover:bg-vantage-surface text-vantage-stone hover:text-vantage-ink",
                isCollapsed && "justify-center"
              )}
            >
              <LogOut className="h-5 w-5 flex-shrink-0" />
              {!isCollapsed && <span>Logout</span>}
              {isCollapsed && (
                <span className="sr-only">Logout</span>
              )}
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
