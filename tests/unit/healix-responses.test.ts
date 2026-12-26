import { describe, expect, it, vi } from 'vitest'
import { historyToResponseInput } from '@/lib/healix/responses'

vi.mock('@/lib/db', () => ({ prisma: {} }))
vi.mock('@/lib/mcp/db', () => ({ prisma: {} }))

describe('Healix Responses history', () => {
  it('replays stored Responses items and closes completed tool calls', () => {
    const input = historyToResponseInput(
      [
        { id: 'u1', role: 'user', content: { text: 'Look up Jane Doe' } },
        {
          id: 'a1',
          role: 'assistant',
          content: {
            text: '',
            responseItems: [
              {
                type: 'function_call',
                call_id: 'call_1',
                name: 'search_patients',
                arguments: '{"query":"Jane Doe"}',
              },
            ],
          },
        },
        {
          id: 't1',
          role: 'tool',
          content: {
            tool: 'search_patients',
            toolCallId: 'call_1',
            result: { success: true, patients: [] },
          },
        },
      ],
      'Look up Jane Doe',
      'Patient: none'
    )

    expect(input[0]).toEqual({ role: 'developer', content: 'Current page context:\nPatient: none' })
    expect(input).toContainEqual({
      type: 'function_call',
      call_id: 'call_1',
      name: 'search_patients',
      arguments: '{"query":"Jane Doe"}',
    })
    expect(input).toContainEqual({
      type: 'function_call_output',
      call_id: 'call_1',
      output: JSON.stringify({ success: true, patients: [] }),
    })
  })

  it('converts legacy Chat Completions tool calls and skips stale pending approvals', () => {
    const input = historyToResponseInput(
      [
        { id: 'u1', role: 'user', content: { text: 'Book Jane' } },
        {
          id: 'a1',
          role: 'assistant',
          content: {
            text: '',
            tool_calls: [
              {
                id: 'call_book',
                type: 'function',
                function: { name: 'book_appointment', arguments: '{"patient_id":"p1"}' },
              },
            ],
          },
        },
        {
          id: 't-pending',
          role: 'tool',
          content: {
            tool: 'book_appointment',
            toolCallId: 'call_book',
            status: 'pending_approval',
            result: { success: false, message: 'Waiting for staff approval' },
          },
        },
        {
          id: 't-done',
          role: 'tool',
          content: {
            tool: 'book_appointment',
            toolCallId: 'call_book',
            result: { success: true },
          },
        },
        { id: 's1', role: 'system', content: { text: 'The staff approved book_appointment.' } },
      ],
      'The staff approved book_appointment.'
    )

    const outputs = input.filter((item) => 'type' in item && item.type === 'function_call_output')
    expect(outputs).toHaveLength(1)
    expect(outputs[0]).toMatchObject({ call_id: 'call_book' })
  })
})
