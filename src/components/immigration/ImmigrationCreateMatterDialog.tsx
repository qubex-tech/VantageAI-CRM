'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  onCreated?: (matterId: string) => void
}

export function ImmigrationCreateMatterDialog({ open, onOpenChange, onCreated }: Props) {
  const router = useRouter()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [applicantName, setApplicantName] = useState('')
  const [spouseName, setSpouseName] = useState('')
  const [applicantEmail, setApplicantEmail] = useState('')
  const [spouseEmail, setSpouseEmail] = useState('')
  const [applicantPhone, setApplicantPhone] = useState('')
  const [spousePhone, setSpousePhone] = useState('')
  const [crmQuery, setCrmQuery] = useState('')
  const [crmHits, setCrmHits] = useState<
    Array<{ id: string; fullName: string; email: string | null; phone: string | null }>
  >([])
  const [howMet, setHowMet] = useState('')
  const [weddingDate, setWeddingDate] = useState('')
  const [weddingLocation, setWeddingLocation] = useState('')
  const [currentAddress, setCurrentAddress] = useState('')
  const [officerStyle, setOfficerStyle] = useState<'standard' | 'probing'>('standard')

  const reset = () => {
    setTitle('')
    setApplicantName('')
    setSpouseName('')
    setApplicantEmail('')
    setSpouseEmail('')
    setApplicantPhone('')
    setSpousePhone('')
    setCrmQuery('')
    setCrmHits([])
    setHowMet('')
    setWeddingDate('')
    setWeddingLocation('')
    setCurrentAddress('')
    setOfficerStyle('standard')
    setError('')
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const parties: Array<{
        role: 'applicant' | 'spouse' | 'petitioner'
        fullName: string
        email: string | null
        phone: string | null
      }> = [
        {
          role: 'applicant',
          fullName: applicantName.trim(),
          email: applicantEmail.trim() || null,
          phone: applicantPhone.trim() || null,
        },
      ]
      if (spouseName.trim()) {
        parties.push({
          role: 'spouse',
          fullName: spouseName.trim(),
          email: spouseEmail.trim() || null,
          phone: spousePhone.trim() || null,
        })
      }

      const res = await fetch('/api/immigration/matters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim() || `${applicantName.trim()} — marriage adjustment`,
          caseType: 'marriage_adjustment',
          officerStyle,
          parties,
          confirmFactSheet: true,
          factSheet: {
            applicantFullName: applicantName.trim(),
            spouseFullName: spouseName.trim() || null,
            howMet: howMet.trim() || null,
            weddingDate: weddingDate.trim() || null,
            weddingLocation: weddingLocation.trim() || null,
            currentAddress: currentAddress.trim() || null,
            priorAddresses: [],
            eligibilityAnswers: {},
          },
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Failed to create matter')
      const id = data.matter?.id as string
      reset()
      onOpenChange(false)
      onCreated?.(id)
      if (id) router.push(`/immigration/${id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create matter')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) reset()
        onOpenChange(v)
      }}
    >
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New immigration matter</DialogTitle>
          <DialogDescription>
            Staff-confirmed fact sheet grounds every rehearsal. Clients are firm-assigned only — no
            self-serve pro se flow.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="imm-crm-search">Fill from CRM patient</Label>
            <Input
              id="imm-crm-search"
              value={crmQuery}
              onChange={(e) => {
                const value = e.target.value
                setCrmQuery(value)
                if (value.trim().length < 2) {
                  setCrmHits([])
                  return
                }
                void fetch(`/api/immigration/crm-contacts?search=${encodeURIComponent(value.trim())}`)
                  .then((res) => res.json())
                  .then((data) => setCrmHits(data.contacts || []))
                  .catch(() => setCrmHits([]))
              }}
              placeholder="Search CRM by name, email, or phone"
            />
            {crmHits.length ? (
              <ul className="max-h-32 overflow-y-auto rounded-md border border-vantage-border text-sm">
                {crmHits.map((hit) => (
                  <li key={hit.id}>
                    <button
                      type="button"
                      className="w-full px-3 py-2 text-left hover:bg-vantage-surface"
                      onClick={() => {
                        setApplicantName(hit.fullName)
                        setApplicantEmail(hit.email || '')
                        setApplicantPhone(hit.phone || '')
                        setCrmHits([])
                        setCrmQuery(hit.fullName)
                      }}
                    >
                      {hit.fullName}
                      {hit.email ? ` · ${hit.email}` : ''}
                      {hit.phone ? ` · ${hit.phone}` : ''}
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
          <div className="space-y-2">
            <Label htmlFor="imm-title">Matter title</Label>
            <Input
              id="imm-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Chen / Martinez — I-485"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="imm-applicant">Applicant full name *</Label>
              <Input
                id="imm-applicant"
                required
                value={applicantName}
                onChange={(e) => setApplicantName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="imm-applicant-email">Applicant email</Label>
              <Input
                id="imm-applicant-email"
                type="email"
                value={applicantEmail}
                onChange={(e) => setApplicantEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="imm-applicant-phone">Applicant phone</Label>
              <Input
                id="imm-applicant-phone"
                value={applicantPhone}
                onChange={(e) => setApplicantPhone(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="imm-spouse">Spouse full name</Label>
              <Input
                id="imm-spouse"
                value={spouseName}
                onChange={(e) => setSpouseName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="imm-spouse-email">Spouse email</Label>
              <Input
                id="imm-spouse-email"
                type="email"
                value={spouseEmail}
                onChange={(e) => setSpouseEmail(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="imm-spouse-phone">Spouse phone</Label>
              <Input
                id="imm-spouse-phone"
                value={spousePhone}
                onChange={(e) => setSpousePhone(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="imm-how-met">How / when they met</Label>
            <Input id="imm-how-met" value={howMet} onChange={(e) => setHowMet(e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="imm-wedding-date">Wedding date</Label>
              <Input
                id="imm-wedding-date"
                value={weddingDate}
                onChange={(e) => setWeddingDate(e.target.value)}
                placeholder="2022-06-15"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="imm-wedding-loc">Wedding location</Label>
              <Input
                id="imm-wedding-loc"
                value={weddingLocation}
                onChange={(e) => setWeddingLocation(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="imm-address">Current shared address</Label>
            <Input
              id="imm-address"
              value={currentAddress}
              onChange={(e) => setCurrentAddress(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="imm-officer">Officer style</Label>
            <select
              id="imm-officer"
              className="w-full rounded-md border border-vantage-border bg-white px-3 py-2 text-sm"
              value={officerStyle}
              onChange={(e) => setOfficerStyle(e.target.value as 'standard' | 'probing')}
            >
              <option value="standard">Standard</option>
              <option value="probing">Probing follow-up</option>
            </select>
          </div>
          {error ? <p className="text-sm text-red-600">{error}</p> : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !applicantName.trim()}>
              {saving ? 'Creating…' : 'Create & confirm fact sheet'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
