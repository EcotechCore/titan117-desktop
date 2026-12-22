import { describe, expect, it } from 'vitest'

import { measureContext } from '../src/engine/runtime'
import {
  canCompact,
  contextView,
  lastCompaction,
  tokenCount
} from '../src/renderer/src/context-lib'
import { compactedBefore, turns } from '../src/renderer/src/layout-lib'
import type { Compaction } from '../src/shared/protocol'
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

  // Decisions §107.2: after a compaction a model reads the summary, not the older messages.
  const made = (upToSeq: number, createdAt = 1): Compaction => ({
    id: `c${upToSeq}-${createdAt}`,
    taskId: 't',
    upToSeq,
    summary: 's'.repeat(400),
    model: 'm',
    auto: true,
    costUsd: 0,
    createdAt
  })

  it('counts only the summary and the messages after it once a chat is compacted', () => {
    const long = [
      at({ role: 'user', text: 'u'.repeat(4000) }, 1),
      at({ role: 'assistant', text: 'a'.repeat(40_000) }, 2),
      at({ role: 'user', text: 'next' }, 3),
      at({ role: 'assistant', text: 'b'.repeat(400) }, 4)
    ]
    const before = contextView(long, null, 100_000)
    const after = contextView(long, null, 100_000, made(2))
    expect(before.parts.find((p) => p.id === 'summary')!.tokens).toBe(0)
    expect(before.used).toBe(11_101)
    // The notes, the user's own words (shortened) and a few lines around them.
    expect(after.parts.find((p) => p.id === 'summary')!.tokens).toBe((400 + 1200 + 600) / 4)
    expect(after.parts.find((p) => p.id === 'messages')!.tokens).toBe(101)
    expect(after.used).toBe(651)
    expect(after.percent).toBe(1)
  })

  it('reads from the compaction that covers the most', () => {
    expect(lastCompaction(undefined)).toBeNull()
    expect(lastCompaction([])).toBeNull()
    expect(lastCompaction([made(6), made(2)])!.upToSeq).toBe(6)
    expect(lastCompaction([made(4, 1), made(4, 9)])!.createdAt).toBe(9)
  })

  it('offers Compact once there is more than one exchange since the last one', () => {
    expect(canCompact(chat.slice(0, 2), null)).toBe(false)
    expect(canCompact(chat, null)).toBe(chat.length >= 3)
    expect(canCompact(chat, made(chat.at(-1)!.seq))).toBe(false)
  })

  it('puts the line above the first turn the model still reads word for word', () => {
    const all = turns([
      at({ role: 'user', text: 'one' }, 1),
      at({ role: 'assistant', text: '1' }, 2),
      at({ role: 'user', text: 'two' }, 3),
      at({ role: 'assistant', text: '2' }, 4)
    ])
    expect(compactedBefore(all, 2)).toBe(1)
    // A cut inside a turn: the line goes above that turn.
    expect(compactedBefore(all, 3)).toBe(1)
    expect(compactedBefore(all, 4)).toBe(2)
    expect(compactedBefore(all, 0)).toBe(0)
  })

  it('writes token counts short', () => {
    expect(tokenCount(850)).toBe('850')
    expect(tokenCount(12_400)).toBe('12.4k')
    expect(tokenCount(200_000)).toBe('200k')
    expect(tokenCount(1_000_000)).toBe('1.0M')
  })
})
