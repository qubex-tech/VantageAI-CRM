"use client"

import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'
import { formatPatientPhone } from '@/lib/patient-search'

interface PatientOption {
  id: string
  name: string
  email?: string | null
  primaryPhone?: string | null
  phone?: string | null
}

const channels = [
  { id: 'sms', label: 'SMS' },
  { id: 'email', label: 'Email' },
  { id: 'secure', label: 'Secure' },
]

export function NewMessagePanel({
  onStart,
  loading,
}: {
  onStart: (payload: { patientId: string; channel: string; body: string; subject?: string }) => Promise<void>
  loading: boolean
}) {
  const [query, setQuery] = useState('')
  const [patients, setPatients] = useState<PatientOption[]>([])
  const [selectedPatient, setSelectedPatient] = useState<PatientOption | null>(null)
  const [channel, setChannel] = useState('sms')
  const [subject, setSubject] = useState('')
  const [body, setBody] = useState('')
  const [searching, setSearching] = useState(false)

  useEffect(() => {
    if (!query) {
      setPatients([])
      return
    }

    const timeout = setTimeout(async () => {
      setSearching(true)
      try {
        const res = await fetch(`/api/patients?search=${encodeURIComponent(query)}&limit=5`)
        const data = await res.json()
        setPatients(data.patients || [])
      } catch {
        setPatients([])
      } finally {
        setSearching(false)
      }
    }, 300)

    return () => clearTimeout(timeout)
  }, [query])

  const canSend = Boolean(selectedPatient && body.trim())

  const patientLabel = useMemo(() => {
    if (!selectedPatient) return ''
    return selectedPatient.name || selectedPatient.email || selectedPatient.phone || 'Patient'
  }, [selectedPatient])

  return (
    <div className="w-full min-w-0 max-w-sm rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="space-y-4">
      <div>
        <div className="text-base font-semibold text-slate-900">New message</div>
        <p className="text-sm text-slate-500">
          Start a new thread with any patient.
        </p>
      </div>

      <div className="space-y-2">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search patients..."
          className="h-9"
          type="search"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="search"
        />
        {searching && (
          <div className="text-xs text-slate-400">Searching…</div>
        )}
        {patients.length > 0 && (
          <div className="min-w-0 overflow-hidden rounded-md border border-slate-200 bg-white">
            {patients.map((patient) => {
              const contact = patient.email || formatPatientPhone(patient.primaryPhone || patient.phone)
              return (
                <button
                  key={patient.id}
                  type="button"
                  onClick={() => {
                    setSelectedPatient(patient)
                    setQuery('')
                    setPatients([])
                  }}
                  className="flex w-full min-w-0 items-center gap-3 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                >
                  <span className="min-w-0 flex-1 truncate font-medium">{patient.name}</span>
                  {contact ? <span className="max-w-[45%] shrink-0 truncate text-xs text-slate-400">{contact}</span> : null}
                </button>
              )
            })}
          </div>
        )}
      </div>

      {selectedPatient && (
        <div className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Sending to <span className="font-medium text-slate-900">{patientLabel}</span>
        </div>
      )}

      <div className="flex items-center gap-2">
        {channels.map((item) => (
          <button
            key={item.id}
            onClick={() => setChannel(item.id)}
            className={cn(
              'rounded-full border border-slate-200 px-3 py-1 text-xs text-slate-600',
              channel === item.id && 'border-slate-300 text-slate-900'
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {channel === 'email' && (
        <Input
          value={subject}
          onChange={(event) => setSubject(event.target.value)}
          placeholder="Subject"
          className="h-9 text-sm"
        />
      )}

      <Textarea
        value={body}
        onChange={(event) => setBody(event.target.value)}
        placeholder="Type a reply…"
        className="min-h-[120px] resize-none border-slate-200 text-sm"
      />

      <Button
        onClick={async () => {
          if (!selectedPatient) return
          await onStart({
            patientId: selectedPatient.id,
            channel,
            body: body.trim(),
            subject: channel === 'email' ? subject.trim() : undefined,
          })
          setBody('')
          setSubject('')
        }}
        disabled={!canSend || loading}
        size="sm"
        className="w-full"
      >
        Start conversation
      </Button>
      </div>
    </div>
  )
}
