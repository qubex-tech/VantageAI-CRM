import { ReactNode } from 'react'

/**
 * Isolated portal shell for firm-assigned immigration interview rehearsal.
 * Does not use the medical patient portal chrome.
 */
export default function RehearsalPortalLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-[linear-gradient(160deg,#f7f4ef_0%,#eef2f6_45%,#f5f7fa_100%)] text-slate-900">
      <header className="border-b border-slate-200/80 bg-white/70 backdrop-blur-sm">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-4">
          <div>
            <p className="text-xs uppercase tracking-[0.14em] text-slate-500">Law firm rehearsal</p>
            <p className="text-lg font-semibold tracking-tight">Interview practice</p>
          </div>
          <p className="max-w-[12rem] text-right text-[11px] leading-snug text-slate-500">
            Practice only · Not USCIS · Not legal advice
          </p>
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-4 py-8">{children}</main>
    </div>
  )
}
