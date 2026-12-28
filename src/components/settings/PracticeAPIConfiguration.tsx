'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Loader2 } from 'lucide-react'
import { CalSettings } from './CalSettings'
import { RetellSettings } from './RetellSettings'
import { ResendSettings } from './SendgridSettings'
import { TwilioSettings } from './TwilioSettings'
import { TelnyxSettings } from './TelnyxSettings'
import { ApidazeSettings } from './ApidazeSettings'
import { CommunicationsSettings } from './CommunicationsSettings'
import { SmsFromNumberSettings } from './SmsFromNumberSettings'
import { ClinicalIntegrationsSettings } from './ClinicalIntegrationsSettings'
import { OutboundCustomerNotificationsSettings } from './OutboundCustomerNotificationsSettings'
import { OutboundAgentsSettings } from './OutboundAgentsSettings'
import { AvailitySettings } from './AvailitySettings'
import { EligibilityDisplayFieldsSettings } from './EligibilityDisplayFieldsSettings'
import { StediSettings } from './StediSettings'
import { PreChartTemplateSettings } from './PreChartTemplateSettings'
import { AriaScribeSettings } from './AriaScribeSettings'
import { ImmigrationRehearsalSettings } from './ImmigrationRehearsalSettings'
import { PebbleIndexSettings } from './PebbleIndexSettings'

interface Practice {
  id: string
  name: string
  createdAt?: string
  _count?: {
    patients: number
    appointments: number
  }
}

function formatPracticeLabel(practice: Practice): string {
  const patientCount = practice._count?.patients ?? 0
  const idSuffix = practice.id.slice(-8)
  return `${practice.name} (${patientCount} patient${patientCount === 1 ? '' : 's'}, …${idSuffix})`
}

function findDuplicateNamePractices(practices: Practice[], practiceId: string): Practice[] {
  const selected = practices.find((p) => p.id === practiceId)
  if (!selected) return []
  return practices.filter((p) => p.id !== practiceId && p.name === selected.name)
}

export function PracticeAPIConfiguration() {
  const [practices, setPractices] = useState<Practice[]>([])
  const [selectedPracticeId, setSelectedPracticeId] = useState<string>('')
  const [loadingPractices, setLoadingPractices] = useState(true)
  const [loadingIntegrations, setLoadingIntegrations] = useState(false)
  const [calIntegration, setCalIntegration] = useState<any>(null)
  const [retellIntegration, setRetellIntegration] = useState<any>(null)
  const [availityIntegration, setAvailityIntegration] = useState<any>(null)
  const [stediIntegration, setStediIntegration] = useState<any>(null)
  const [resendIntegration, setResendIntegration] = useState<any>(null)
  const [twilioIntegration, setTwilioIntegration] = useState<any>(null)
  const [telnyxIntegration, setTelnyxIntegration] = useState<any>(null)
  const [apidazeIntegration, setApidazeIntegration] = useState<any>(null)
  const [eventTypeMappings, setEventTypeMappings] = useState<any[]>([])

  // Fetch all practices
  useEffect(() => {
    const fetchPractices = async () => {
      try {
        const response = await fetch('/api/practices')
        if (!response.ok) {
          throw new Error('Failed to fetch practices')
        }
        const data = await response.json()
        setPractices(data.practices || [])
      } catch (error) {
        console.error('Error fetching practices:', error)
      } finally {
        setLoadingPractices(false)
      }
    }

    fetchPractices()
  }, [])

  // Fetch integrations when practice is selected
  useEffect(() => {
    if (!selectedPracticeId) {
      setCalIntegration(null)
      setRetellIntegration(null)
      setAvailityIntegration(null)
      setStediIntegration(null)
      setResendIntegration(null)
      setTwilioIntegration(null)
      setTelnyxIntegration(null)
      setApidazeIntegration(null)
      setEventTypeMappings([])
      return
    }

    const fetchIntegrations = async () => {
      setLoadingIntegrations(true)
      try {
        // Fetch Cal.com integration
        const calResponse = await fetch(`/api/settings/cal?practiceId=${selectedPracticeId}`)
        if (calResponse.ok) {
          const calData = await calResponse.json()
          setCalIntegration(calData.integration)
          
          // Fetch event type mappings
          const mappingsResponse = await fetch(`/api/settings/cal/event-types?practiceId=${selectedPracticeId}`)
          if (mappingsResponse.ok) {
            const mappingsData = await mappingsResponse.json()
            setEventTypeMappings(mappingsData.mappings || [])
          }
        }

        // Fetch RetellAI integration
        const retellResponse = await fetch(`/api/settings/retell?practiceId=${selectedPracticeId}`)
        if (retellResponse.ok) {
          const retellData = await retellResponse.json()
          setRetellIntegration(retellData.integration)
        }

        const availityResponse = await fetch(`/api/settings/availity?practiceId=${selectedPracticeId}`)
        if (availityResponse.ok) {
          const availityData = await availityResponse.json()
          setAvailityIntegration(availityData.integration)
        }

        const stediResponse = await fetch(`/api/settings/stedi?practiceId=${selectedPracticeId}`)
        if (stediResponse.ok) {
          const stediData = await stediResponse.json()
          setStediIntegration(stediData.integration)
        }

        // Fetch Resend integration
        const resendResponse = await fetch(`/api/settings/resend?practiceId=${selectedPracticeId}`)
        if (resendResponse.ok) {
          const resendData = await resendResponse.json()
          setResendIntegration(resendData.integration)
        }

        // Fetch Twilio integration
        const twilioResponse = await fetch(`/api/settings/twilio?practiceId=${selectedPracticeId}`)
        if (twilioResponse.ok) {
          const twilioData = await twilioResponse.json()
          setTwilioIntegration(twilioData.integration)
        }

        const telnyxResponse = await fetch(`/api/settings/telnyx?practiceId=${selectedPracticeId}`)
        if (telnyxResponse.ok) {
          const telnyxData = await telnyxResponse.json()
          setTelnyxIntegration(telnyxData.integration)
        }

        const apidazeResponse = await fetch(`/api/settings/apidaze?practiceId=${selectedPracticeId}`)
        if (apidazeResponse.ok) {
          const apidazeData = await apidazeResponse.json()
          setApidazeIntegration(apidazeData.integration)
        }
      } catch (error) {
        console.error('Error fetching integrations:', error)
      } finally {
        setLoadingIntegrations(false)
      }
    }

    fetchIntegrations()
  }, [selectedPracticeId])

  const selectedPractice = practices.find(p => p.id === selectedPracticeId)
  const duplicateNamePractices = selectedPracticeId
    ? findDuplicateNamePractices(practices, selectedPracticeId)
    : []

  return (
    <div className="space-y-6">
      <Card className="border border-gray-200">
        <CardHeader>
          <CardTitle className="text-lg font-semibold text-gray-900">Practice Configuration</CardTitle>
          <CardDescription className="text-sm text-gray-500">
            Configure practice settings, API keys, integrations, and AI for each practice
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="space-y-2">
              <label htmlFor="practice-select" className="text-sm font-medium text-gray-700">
                Select Practice
              </label>
              {loadingPractices ? (
                <div className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Loading practices...
                </div>
              ) : (
                <Select value={selectedPracticeId} onValueChange={setSelectedPracticeId}>
                  <SelectTrigger id="practice-select" className="w-full">
                    <SelectValue placeholder="Select a practice to configure" />
                  </SelectTrigger>
                  <SelectContent>
                    {practices.length === 0 ? (
                      <SelectItem value="" disabled>
                        No practices available
                      </SelectItem>
                    ) : (
                      practices.map((practice) => (
                        <SelectItem key={practice.id} value={practice.id}>
                          {formatPracticeLabel(practice)}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              )}
            </div>

            {selectedPracticeId && selectedPractice && (
              <div className="pt-4 border-t space-y-3">
                <p className="text-sm text-gray-600">
                  Configuring:{' '}
                  <span className="font-semibold">{formatPracticeLabel(selectedPractice)}</span>
                </p>
                {duplicateNamePractices.length > 0 && (
                  <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                    <p className="font-medium">Multiple practices share this name</p>
                    <p className="mt-1 text-amber-800">
                      SMS and other integrations apply only to the practice you select here. When
                      sending to a patient, the app uses that patient&apos;s practice — pick the
                      entry whose patient count matches where your patients live.
                    </p>
                    <ul className="mt-2 list-disc pl-5 text-amber-800">
                      {duplicateNamePractices.map((practice) => (
                        <li key={practice.id}>{formatPracticeLabel(practice)}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {selectedPracticeId && (
        <Tabs defaultValue="configuration" className="w-full">
          <TabsList>
            <TabsTrigger value="configuration">Configuration</TabsTrigger>
            <TabsTrigger value="ai-configuration">AI Configuration</TabsTrigger>
          </TabsList>

          {loadingIntegrations ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : (
            <>
              <TabsContent value="configuration" className="mt-6 space-y-6">
                <ClinicalIntegrationsSettings practiceId={selectedPracticeId} />
                <SmsFromNumberSettings practiceId={selectedPracticeId} />
                <CalSettingsWithPracticeId
                  practiceId={selectedPracticeId}
                  initialIntegration={calIntegration}
                  initialMappings={eventTypeMappings}
                />
                <RetellSettingsWithPracticeId
                  practiceId={selectedPracticeId}
                  initialIntegration={retellIntegration}
                />
                <AvailitySettingsWithPracticeId
                  practiceId={selectedPracticeId}
                  initialIntegration={availityIntegration}
                />
                <StediSettingsWithPracticeId
                  practiceId={selectedPracticeId}
                  initialIntegration={stediIntegration}
                />
                <EligibilityDisplayFieldsSettings practiceId={selectedPracticeId} />
                <ResendSettingsWithPracticeId
                  practiceId={selectedPracticeId}
                  initialIntegration={resendIntegration}
                />
                <OutboundCustomerNotificationsSettings
                  practiceId={selectedPracticeId}
                  resendConfigured={Boolean(
                    resendIntegration?.apiKey &&
                      resendIntegration?.fromEmail &&
                      resendIntegration?.isActive !== false
                  )}
                />
                <div className="space-y-4">
                  <Card className="border border-gray-200">
                    <CardHeader>
                      <CardTitle className="text-base font-semibold text-gray-900">
                        Communications
                      </CardTitle>
                      <CardDescription className="text-sm text-gray-500">
                        This section controls outbound communication vendors and provider-specific configurations.
                      </CardDescription>
                    </CardHeader>
                  </Card>
                  <div className="text-sm font-medium text-gray-700">1. Communication Integration Platform</div>
                  <CommunicationsSettings
                    practiceId={selectedPracticeId}
                    initialRetellIntegration={retellIntegration}
                  />
                  <div className="text-sm font-medium text-gray-700">2. Apidaze Configuration</div>
                  <ApidazeSettings
                    practiceId={selectedPracticeId}
                    initialIntegration={apidazeIntegration}
                  />
                  <div className="text-sm font-medium text-gray-700">3. Telnyx Configuration</div>
                  <TelnyxSettingsWithPracticeId
                    practiceId={selectedPracticeId}
                    initialIntegration={telnyxIntegration}
                  />
                  <div className="text-sm font-medium text-gray-700">4. Twilio Configuration</div>
                  <TwilioSettingsWithPracticeId
                    practiceId={selectedPracticeId}
                    initialIntegration={twilioIntegration}
                  />
                </div>
              </TabsContent>

              <TabsContent value="ai-configuration" className="mt-6 space-y-6">
                <OutboundAgentsSettings practiceId={selectedPracticeId} />
                <AriaScribeSettings practiceId={selectedPracticeId} />
                <ImmigrationRehearsalSettings practiceId={selectedPracticeId} />
                <PebbleIndexSettings practiceId={selectedPracticeId} />
                <PreChartTemplateSettings practiceId={selectedPracticeId} />
              </TabsContent>
            </>
          )}
        </Tabs>
      )}

      {!selectedPracticeId && (
        <Card className="border border-gray-200">
          <CardContent className="py-12 text-center">
            <p className="text-sm text-gray-500">
              Select a practice above to configure its settings
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// Wrapper components that use the existing settings components but include practiceId in API calls
function CalSettingsWithPracticeId({ 
  practiceId, 
  initialIntegration, 
  initialMappings 
}: { 
  practiceId: string
  initialIntegration: any
  initialMappings?: any[]
}) {
  return <CalSettings initialIntegration={initialIntegration} initialMappings={initialMappings} practiceId={practiceId} />
}

function RetellSettingsWithPracticeId({ 
  practiceId, 
  initialIntegration 
}: { 
  practiceId: string
  initialIntegration: any
}) {
  return <RetellSettings initialIntegration={initialIntegration} practiceId={practiceId} />
}

function AvailitySettingsWithPracticeId({
  practiceId,
  initialIntegration,
}: {
  practiceId: string
  initialIntegration: any
}) {
  return <AvailitySettings initialIntegration={initialIntegration} practiceId={practiceId} />
}

function StediSettingsWithPracticeId({
  practiceId,
  initialIntegration,
}: {
  practiceId: string
  initialIntegration: any
}) {
  return <StediSettings initialIntegration={initialIntegration} practiceId={practiceId} />
}

function ResendSettingsWithPracticeId({ 
  practiceId, 
  initialIntegration 
}: { 
  practiceId: string
  initialIntegration: any
}) {
  return <ResendSettings initialIntegration={initialIntegration} practiceId={practiceId} />
}

function TwilioSettingsWithPracticeId({
  practiceId,
  initialIntegration,
}: {
  practiceId: string
  initialIntegration: any
}) {
  return <TwilioSettings initialIntegration={initialIntegration} practiceId={practiceId} />
}

function TelnyxSettingsWithPracticeId({
  practiceId,
  initialIntegration,
}: {
  practiceId: string
  initialIntegration: any
}) {
  return <TelnyxSettings initialIntegration={initialIntegration} practiceId={practiceId} />
}
