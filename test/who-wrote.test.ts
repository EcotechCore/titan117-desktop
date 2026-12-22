// Who wrote each reply, what a step answered, and code blocks (decisions §108, stage A).
import { describe, expect, it } from 'vitest'

import type { ChatMessage, StoredMessage } from '../src/shared/protocol'
import { openDb } from '../src/engine/lib/db'
import { createStore } from '../src/engine/store'
import { canColour, colourCode, languageName, MAX_COLOURED } from '../src/renderer/src/highlight'
import { clipOutput, handOverLine, stretches, turns } from '../src/renderer/src/layout-lib'
import { parseMarkdown } from '../src/renderer/src/markdown-lib'

function newStore(): ReturnType<typeof createStore> {
  return createStore(openDb(':memory:'), () => undefined)
}

let seq = 0
function stored(message: ChatMessage, agent?: string): StoredMessage {
  seq++
  return {
    id: `m${seq}`,
    taskId: 't',
    seq,
    createdAt: seq * 1000,
    message,
    ...(agent ? { agent } : {})
  }
}

describe('every message keeps its agent (§108.1)', () => {
  it('saves the chat’s agent with each message, and a later switch changes nothing before it', () => {
    const store = newStore()
    const task = store.createTask({ title: 'A chat', agent: 'Titan', model: 'm' })
    store.addMessage(task.id, { role: 'user', text: 'Find the prices' })
    const first = store.addMessage(task.id, { role: 'assistant', text: 'I’ll hand this on.' })
    expect(first.agent).toBe('Titan')

    store.updateTask(task.id, { agent: 'Researcher' })
    const second = store.addMessage(task.id, { role: 'assistant', text: 'Here they are.' })
    expect(second.agent).toBe('Researcher')

    const read = store.listMessages(task.id)
    expect(read.map((m) => m.agent)).toEqual(['Titan', 'Titan', 'Researcher'])
  })

  it('reads a message from before agents were kept as having none', () => {
    const db = openDb(':memory:')
    const store = createStore(db, () => undefined)
    const task = store.createTask({ title: 'Old', agent: 'Titan', model: 'm' })
    db.prepare(
      'insert into messages (id, task_id, seq, message, created_at) values (?, ?, 1, ?, 0)'
    ).run('old', task.id, JSON.stringify({ role: 'assistant', text: 'Before' }))
    const [old] = store.listMessages(task.id)
    expect(old.agent).toBeUndefined()
    expect('agent' in old).toBe(false)
  })

  it('carries the agent to the user’s other laptop, as a name only', () => {
    const from = newStore()
    const task = from.createTask({ title: 'Synced', agent: 'Titan', model: 'm' })
    from.addMessage(task.id, { role: 'user', text: 'Hi' })
    from.updateTask(task.id, { agent: 'Researcher' })
    from.addMessage(task.id, { role: 'assistant', text: 'Hello' })
    from.updateTask(task.id, { status: 'done' })
    const [record] = from.syncedTasksSince(0)
    expect(record.messages.map((m) => m.agent)).toEqual(['Titan', 'Researcher'])

    const to = newStore()
    record.messages[1].agent = 'x'.repeat(200)
    ;(record.messages[0] as { agent?: unknown }).agent = { not: 'a name' }
    expect(to.importSyncedTask(record, 'Office laptop')).toBe(true)
    const got = to.listMessages(record.id)
    expect(got[0].agent).toBeUndefined()
    expect(got[1].agent).toHaveLength(80)
  })
})

describe('a turn split where the agent changes (§108.1, §108.3)', () => {
  const handOver = { id: 'c1', name: 'agent_hand_over', input: { to: 'Researcher' } }

  it('keeps one stretch for one agent, and a tool’s answer with its step', () => {
    const [turn] = turns([
      stored({ role: 'user', text: 'Go' }, 'Titan'),
      stored(
        { role: 'assistant', text: '', toolCalls: [{ id: 'a', name: 'read_file', input: {} }] },
        'Titan'
      ),
      stored({ role: 'tool', callId: 'a', name: 'read_file', output: 'ok' }, 'Titan'),
      stored({ role: 'assistant', text: 'Done' }, 'Titan')
    ])
    const split = stretches(turn, 'Titan')
    expect(split).toHaveLength(1)
    expect(split[0].replies).toHaveLength(3)
  })

  it('starts a new stretch at a hand-over; the hand-over’s answer stays with the one who gave', () => {
    const [turn] = turns([
      stored({ role: 'user', text: 'Go' }, 'Titan'),
      stored({ role: 'assistant', text: '', toolCalls: [handOver] }, 'Titan'),
      // Saved after the switch, so it carries the new agent's name: it still belongs above.
      stored(
        { role: 'tool', callId: 'c1', name: 'agent_hand_over', output: 'Handed over' },
        'Researcher'
      ),
      stored({ role: 'assistant', text: 'I have it now.' }, 'Researcher')
    ])
    const split = stretches(turn, 'Researcher')
    expect(split.map((s) => [s.agent, s.replies.length])).toEqual([
      ['Titan', 2],
      ['Researcher', 1]
    ])
    expect(handOverLine(split[0], 'Researcher')).toBe('Titan gave the chat to Researcher')
  })

  it('says the user switched when no hand-over ran, or when it was refused', () => {
    const plain = stretches(turns([stored({ role: 'assistant', text: 'Hi' }, 'Titan')])[0], 'Titan')
    expect(handOverLine(plain[0], 'Coder')).toBe('You switched this chat to Coder')
    const refused = stretches(
      turns([
        stored({ role: 'assistant', text: '', toolCalls: [handOver] }, 'Titan'),
        stored(
          { role: 'tool', callId: 'c1', name: 'agent_hand_over', output: 'No', isError: true },
          'Titan'
        )
      ])[0],
      'Titan'
    )
    expect(handOverLine(refused[0], 'Coder')).toBe('You switched this chat to Coder')
  })

  it('gives messages from before agents were kept to the chat’s agent now', () => {
    const [turn] = turns([
      stored({ role: 'assistant', text: 'Old' }),
      stored({ role: 'assistant', text: 'New' }, 'Coder')
    ])
    expect(stretches(turn, 'Coder').map((s) => s.agent)).toEqual(['Coder'])
    expect(stretches(turn, 'Titan').map((s) => s.agent)).toEqual(['Titan', 'Coder'])
  })
})

describe('what a step answered (§108.4)', () => {
  it('shows a short answer whole', () => {
    expect(clipOutput('  hello\n')).toBe('hello')
  })

  it('keeps the start and the end of a long one, and says how much is left out', () => {
    const long = `START${'x'.repeat(10_000)}END`
    const shown = clipOutput(long, 4000)
    expect(shown.startsWith('START')).toBe(true)
    expect(shown.endsWith('END')).toBe(true)
    expect(shown).toContain('6,008 characters left out')
    expect(shown.length).toBeLessThan(4100)
  })
})

describe('code blocks (§108.4)', () => {
  it('reads the language after the fence, and none when there is none', () => {
    const blocks = parseMarkdown('```TS title="x"\nconst a = 1\n```\n\n```\nplain\n```')
    expect(blocks[0]).toEqual({ kind: 'code', text: 'const a = 1', lang: 'ts' })
    expect(blocks[1]).toEqual({ kind: 'code', text: 'plain' })
    expect('lang' in blocks[1]).toBe(false)
  })

  it('names the language, and falls back to the fence’s own word', () => {
    expect(languageName('ts')).toBe('TypeScript')
    expect(languageName('sh')).toBe('Shell')
    expect(languageName('brainfuzz')).toBe('brainfuzz')
    expect(languageName(undefined)).toBe('Code')
  })

  it('colours a language we carry as pieces of text that add up to the code', async () => {
    const code = 'const answer: number = 42 // done\nexport default answer'
    const lines = await colourCode(code, 'ts', 'light')
    expect(lines).not.toBeNull()
    expect(lines!.map((line) => line.map((p) => p.text).join('')).join('\n')).toBe(code)
    const colours = new Set(lines!.flat().map((p) => p.color))
    expect(colours.size).toBeGreaterThan(2)
    for (const c of colours) expect(c).toMatch(/^#[0-9a-fA-F]{6,8}$/)
    const dark = await colourCode(code, 'ts', 'dark')
    expect(dark![0][0].color).not.toBe(lines![0][0].color)
  })

  it('leaves an unknown language and very long code plain', async () => {
    expect(canColour('brainfuzz', 'x')).toBe(false)
    expect(await colourCode('x', 'brainfuzz', 'light')).toBeNull()
    expect(await colourCode('x', undefined, 'light')).toBeNull()
    expect(canColour('ts', 'x'.repeat(MAX_COLOURED + 1))).toBe(false)
  })
})
