'use client'

import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'

export function AriaConsentDialog({
  open,
  patientName,
  detail,
  busy,
  onCancel,
  onConfirm,
}: {
  open: boolean
  patientName: string
  detail: string
  busy?: boolean
  onCancel: () => void
  onConfirm: () => void
}) {
  const [consented, setConsented] = useState(false)

  useEffect(() => {
    if (open) setConsented(false)
  }, [open])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="aria-consent-title"
        className="w-full max-w-md rounded-[14px] border border-vantage-border bg-white p-5 shadow-card"
      >
        <h2 id="aria-consent-title" className="text-base font-semibold text-vantage-ink">
          Start Aria for {patientName}
        </h2>
        <p className="mt-2 text-sm text-vantage-stone">{detail}</p>
        <label className="mt-4 flex items-start gap-2 text-sm text-vantage-ink">
          <input
            type="checkbox"
            className="mt-1"
            checked={consented}
            onChange={(event) => setConsented(event.target.checked)}
          />
          <span>The patient has been informed and consented to this recording.</span>
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button type="button" disabled={busy || !consented} onClick={onConfirm}>
            {busy ? 'Starting…' : 'Start'}
          </Button>
        </div>
      </div>
    </div>
  )
}
