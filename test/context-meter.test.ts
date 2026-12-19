import { describe, expect, it } from 'vitest'

import { measureContext } from '../src/engine/runtime'
import { compactBrief, contextView, tokenCount } from '../src/renderer/src/context-lib'
import type { ChatMessage, StoredMessage } from '../src/shared/protocol'

const at = (message: ChatMessage, seq: number): StoredMessage => ({
  id: `m${seq}`,
  taskId: 't1',
  seq,
  createdAt: seq,
  message
})

const chat: StoredMessage[] = [
  at({ role: 'user', text: 'x'.repeat(400) }, 1),
  at(
    {
      role: 'assistant',
      text: 'y'.repeat(200),
      toolCalls: [{ id: 'c1', name: 'read_file', input: { path: 'a.txt' } }]
    },
    2
  ),
  at({ role: 'tool', callId: 'c1', name: 'read_file', output: 'z'.repeat(800) }, 3),
  at({ role: 'assistant', text: 'Done: the total is 42.' }, 4)
]

describe('the context meter (decisions §98)', () => {
  it('splits messages from tool calls and results', () => {
    const view = contextView(chat, null, null)
    const part = (id: string): number => view.parts.find((p) => p.id === id)!.tokens
    expect(part('messages')).toBe(Math.ceil((400 + 200 + 22) / 4))
    expect(part('calls')).toBeGreaterThanOrEqual(200)
    expect(part('system')).toBe(0)
    expect(view.measured).toBe(false)
    expect(view.percent).toBeNull()
    expect(view.level).toBe('ok')
  })

  it('adds what the runtime measured and works out how full it is', () => {
    const view = contextView(
      chat,
      { system: 4000, memory: 400, skills: 400, tools: 8000, at: 1 },
      4000
    )
    expect(view.measured).toBe(true)
    expect(view.used).toBe(view.parts.reduce((n, p) => n + p.tokens, 0))
    expect(view.percent).toBe(Math.round((view.used / 4000) * 100))
    expect(view.level).toBe('full')
  })

  it("leaves out a free action's answer, which no model sees", () => {
    const free = [at({ role: 'assistant', text: 'q'.repeat(4000), free: true }, 1)]
    expect(contextView(free, null, null).used).toBe(0)
  })

  it('measures memory, skills and tools apart from the rules', () => {
    const memories = ['The company is Acme.', 'Invoices go to finance@acme.test.']
    const parts = measureContext(
      'rules '.repeat(100) + memories.join('\n'),
      [{ name: 'read_file', description: 'Read a file.' }],
      { memories, skills: [{ name: 'invoices', description: 'Total the invoices.' }] }
    )
    expect(parts.memory).toBeGreaterThan(0)
    expect(parts.skills).toBeGreaterThan(0)
    expect(parts.tools).toBeGreaterThan(20)
    expect(parts.system + parts.memory + parts.skills).toBe(
      'rules '.repeat(100).length + memories.join('\n').length
    )
  })

  it('compacts without a model: the request and the latest answer, for the user to send', () => {
    const brief = compactBrief('Invoices', chat)
    expect(brief).toContain('“Invoices”')
    expect(brief).toContain('Done: the total is 42.')
    expect(brief.endsWith('Next: ')).toBe(true)
    expect(
      compactBrief('Long', [at({ role: 'user', text: 'a'.repeat(9000) }, 1)]).length
    ).toBeLessThan(1200)
  })

  it('writes token counts short', () => {
    expect(tokenCount(850)).toBe('850')
    expect(tokenCount(12_400)).toBe('12.4k')
    expect(tokenCount(200_000)).toBe('200k')
    expect(tokenCount(1_000_000)).toBe('1.0M')
  })
})
