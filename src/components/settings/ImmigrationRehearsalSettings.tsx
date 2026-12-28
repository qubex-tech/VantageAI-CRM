'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'

interface Props {
  practiceId?: string
}

function buildApiUrl(practiceId?: string) {
  const base = '/api/immigration/settings'
  if (!practiceId) return base
  return `${base}?practiceId=${encodeURIComponent(practiceId)}`
}

export function ImmigrationRehearsalSettings({ practiceId }: Props) {
  const [enabled, setEnabled] = useState(false)
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const apiUrl = useMemo(() => buildApiUrl(practiceId), [practiceId])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(apiUrl)
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Failed to load settings')
      setEnabled(Boolean(data.enabled))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load settings')
    } finally {
      setLoading(false)
    }
  }, [apiUrl])

  useEffect(() => {
    void load()
  }, [load])

  const save = async (next: boolean) => {
    setSaving(true)
    setError('')
    setSuccess('')
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Failed to save')
      setEnabled(Boolean(data.enabled))
      setSuccess(
        next
          ? 'Immigration Interview Rehearsal is enabled.'
          : 'Immigration Interview Rehearsal is disabled.'
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save')
      setEnabled(!next)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Card className="border border-vantage-border">
      <CardHeader>
        <CardTitle>Immigration Interview Rehearsal</CardTitle>
        <CardDescription>
          Firm-supervised marriage adjustment and Stokes practice for represented clients. Isolated
          from medical CRM workflows. When enabled, Rehearsal appears in the staff sidebar.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center justify-between gap-4 rounded-[12px] border border-vantage-border bg-vantage-surface px-4 py-3">
          <div className="space-y-1">
            <Label htmlFor="imm-enabled" className="text-sm font-medium text-vantage-ink">
              Enable Immigration Rehearsal
            </Label>
            <p className="text-xs text-vantage-stone">
              Off by default. Practice mode coaches process only; never legal advice.
            </p>
          </div>
          <Switch
            id="imm-enabled"
            checked={enabled}
            disabled={loading || saving || !practiceId}
            onCheckedChange={(checked) => {
              setEnabled(checked)
              void save(checked)
            }}
          />
        </div>
        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {success ? <p className="text-sm text-green-700">{success}</p> : null}
        <div className="flex justify-end">
          <Button type="button" variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            Refresh
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
