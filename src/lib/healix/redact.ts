const SENSITIVE_KEYS = new Set([
  'password',
  'token',
  'secret',
  'apiKey',
  'memberId',
  'member_id',
  'ssn',
  'message',
  'body',
  'content',
  'email',
  'phone',
  'primaryPhone',
])

export function redactToolArgs(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactToolArgs)
  if (!value || typeof value !== 'object') return value
  const next: Record<string, unknown> = {}
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (SENSITIVE_KEYS.has(key)) {
      next[key] = '[redacted]'
      continue
    }
    next[key] = redactToolArgs(nested)
  }
  return next
}

export function summarizeToolOutput(toolName: string, output: unknown): string {
  if (!output || typeof output !== 'object') return `${toolName} completed`
  const record = output as Record<string, unknown>
  if (typeof record.message === 'string' && record.message.trim()) return record.message
  if (Array.isArray(record.patients)) return `Found ${record.patients.length} patient(s)`
  if (Array.isArray(record.slots)) return `Found ${record.slots.length} slot(s)`
  if (Array.isArray(record.threads)) return `Found ${record.threads.length} thread(s)`
  if (Array.isArray(record.tasks)) return `Found ${record.tasks.length} task(s)`
  return `${toolName} completed`
}
