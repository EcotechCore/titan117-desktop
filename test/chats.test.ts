// Layout v3's Chats list panel (decisions §86.5): search, Needs you, the
// folder cards and each task's last line; and the engine's latest text.
import { describe, expect, it } from 'vitest'

import type { Approval, Task } from '../src/shared/protocol'
import { approvalsByTask, chatList, lastLine, needsReview } from '../src/renderer/src/chats-lib'
import { initialState, reducer } from '../src/renderer/src/state'
import { openDb } from '../src/engine/lib/db'
import { createStore } from '../src/engine/store'

function task(id: string, patch: Partial<Task> = {}): Task {
  return {
    id,
    title: id,
    agent: 'Titan',
    model: 'openrouter:anthropic/claude-haiku-5.5',
    status: 'done',
    note: null,
    steps: 0,
    costUsd: 0,
    mode: 'normal',
    parentId: null,
    createdAt: 0,
    updatedAt: 0,
    ...patch
  }
}

function approval(id: string, taskId: string, patch: Partial<Approval> = {}): Approval {
  return {
    id,
    taskId,
    callId: `call-${id}`,
    tool: 'write_file',
    risk: 'write',
    summary: `Write ${id}`,
    input: {},
    status: 'pending',
    canAlways: true,
    alwaysLabel: null,
    answeredBy: null,
    createdAt: 0,
    answeredAt: null,
    ...patch
  }
}

const FOLDERS = ['C:\\Users\\me\\Invoices', 'C:\\Users\\me\\Site']
const TASKS = [
  task('totals', { title: 'Total November', folder: 'C:\\Users\\me\\Invoices\\' }),
  task('late', { title: 'Late clients', agent: 'Bookkeeper', folder: 'c:/users/me/invoices' }),
  task('blog', { title: 'Draft the launch post', agent: 'Writer' }),
  task('part', { title: 'Check rates', parentId: 'totals', folder: 'C:\\Users\\me\\Invoices' }),
  task('gone', { title: 'Old folder', folder: 'D:\\Gone' })
]
const LAST = {
  totals: 'Done. **Total:** €4,210\n\nWant me to save it as `totals.csv`?',
  blog: 'Here is the draft.'
}

const list = (patch: Partial<Parameters<typeof chatList>[0]> = {}): ReturnType<typeof chatList> =>
  chatList({
    tasks: TASKS,
    approvals: [],
    folders: FOLDERS,
    lastTexts: LAST,
    query: '',
    tab: 'all',
    ...patch
  })

describe('the last line', () => {
  it('takes the last line with words, without Markdown marks', () => {
    expect(lastLine(LAST.totals)).toBe('Want me to save it as totals.csv?')
    expect(lastLine('# Plan\n1. Read the folder\n- **Total** the rows\n\n---')).toBe(
      'Total the rows'
    )
    expect(lastLine('See [the report](https://example.com/r) here')).toBe('See the report here')
    expect(lastLine('> quoted   and\tspaced')).toBe('quoted and spaced')
  })

  it('skips code blocks and cuts long lines', () => {
    expect(lastLine('Run this:\n```\nrm -rf x\n```')).toBe('Run this:')
    const long = lastLine('a'.repeat(300), 20)
    expect(long).toHaveLength(20)
    expect(long.endsWith('…')).toBe(true)
  })

  it('is empty without text', () => {
    expect(lastLine(undefined)).toBe('')
    expect(lastLine('')).toBe('')
    expect(lastLine('```\ncode only\n```')).toBe('')
  })
})

describe('grouping', () => {
  it('puts each allowed folder in its own card, then loose tasks, and never parts', () => {
    const { cards } = list()
    expect(cards.map((c) => [c.title, c.rows.map((r) => r.task.id)])).toEqual([
      ['Invoices', ['totals', 'late']],
      ['Site', []],
      ['Tasks', ['blog', 'gone']]
    ])
    expect(cards[0].folder).toBe(FOLDERS[0])
    expect(cards[2].folder).toBeNull()
  })

  it('gives each row its last line', () => {
    const rows = list().cards.flatMap((c) => c.rows)
    expect(rows.find((r) => r.task.id === 'totals')?.line).toBe('Want me to save it as totals.csv?')
    expect(rows.find((r) => r.task.id === 'late')?.line).toBe('')
  })

  it('leaves the loose card out when every task is in a folder', () => {
    const { cards } = list({ tasks: TASKS.slice(0, 2) })
    expect(cards.map((c) => c.title)).toEqual(['Invoices', 'Site'])
  })
})

describe('search', () => {
  it('matches every word in the title, agent, last line or folder', () => {
    const ids = (q: string): string[] =>
      list({ query: q }).cards.flatMap((c) => c.rows.map((r) => r.task.id))
    expect(ids('launch')).toEqual(['blog'])
    expect(ids('bookkeeper')).toEqual(['late'])
    expect(ids('totals.csv')).toEqual(['totals'])
    expect(ids('invoices')).toEqual(['totals', 'late'])
    expect(ids('LATE invoices')).toEqual(['late'])
    expect(ids('nothing like this')).toEqual([])
  })

  it('drops empty cards while searching and says when nothing matches', () => {
    expect(list({ query: 'launch' }).cards.map((c) => c.title)).toEqual(['Tasks'])
    expect(list({ query: 'zzz' }).nothingMatches).toBe(true)
    expect(list().nothingMatches).toBe(false)
  })
})

describe('needs you', () => {
  const approvals = [
    approval('a1', 'late'),
    approval('a2', 'late'),
    approval('a3', 'part'),
    approval('a4', 'blog', { status: 'approved' })
  ]

  it('counts a part’s approval for the task it belongs to, and only pending ones', () => {
    const by = approvalsByTask(TASKS, approvals)
    expect(by.get('late')?.map((a) => a.id)).toEqual(['a1', 'a2'])
    expect(by.get('totals')?.map((a) => a.id)).toEqual(['a3'])
    expect(by.has('part')).toBe(false)
    expect(by.has('blog')).toBe(false)
  })

  it('lists only tasks waiting for you, with the count whatever the tab', () => {
    const all = list({ approvals })
    expect(all.needsCount).toBe(2)
    expect(all.cards[0].rows.map((r) => r.approvals.length)).toEqual([1, 2])
    const needs = list({ approvals, tab: 'needs' })
    expect(needs.needsCount).toBe(2)
    expect(needs.cards.map((c) => [c.title, c.rows.map((r) => r.task.id)])).toEqual([
      ['Invoices', ['totals', 'late']]
    ])
    expect(list({ tab: 'needs' }).nothingMatches).toBe(true)
  })

  it('searches inside Needs you too', () => {
    const needs = list({ approvals, tab: 'needs', query: 'late' })
    expect(needs.cards.flatMap((c) => c.rows.map((r) => r.task.id))).toEqual(['late'])
    expect(needs.needsCount).toBe(2)
  })

  it('sends an approval with something to read to the task instead of approving here', () => {
    expect(needsReview(approval('x', 't'))).toBe(false)
    expect(needsReview(approval('x', 't', { input: { path: 'a.txt' } }))).toBe(false)
    expect(needsReview(approval('x', 't', { input: { content: 'hello' } }))).toBe(true)
    expect(needsReview(approval('x', 't', { input: { diff: '+a' } }))).toBe(true)
    expect(needsReview(approval('x', 't', { input: { plan: '  ' } }))).toBe(false)
  })
})

describe('the latest text', () => {
  it('comes from the engine for each task, skipping tool results and empty turns', () => {
    const store = createStore(openDb(':memory:'), () => undefined)
    const a = store.createTask({ title: 'A', agent: 'Titan', model: 'm' })
    const b = store.createTask({ title: 'B', agent: 'Titan', model: 'm' })
    store.addMessage(a.id, { role: 'user', text: 'Total the invoices' })
    store.addMessage(a.id, { role: 'assistant', text: 'The total is 12.' })
    store.addMessage(a.id, { role: 'assistant', text: '', toolCalls: [] })
    store.addMessage(a.id, { role: 'tool', callId: 'c', name: 'read_file', output: 'rows' })
    expect(store.lastTexts([a.id, b.id])).toEqual({ [a.id]: 'The total is 12.' })
    // A message that doesn't read (as after salvaging a damaged database) never breaks the list.
    const db = openDb(':memory:')
    const salvaged = createStore(db, () => undefined)
    const c = salvaged.createTask({ title: 'C', agent: 'Titan', model: 'm' })
    salvaged.addMessage(c.id, { role: 'user', text: 'Before' })
    db.prepare(
      "insert into messages (id, task_id, seq, message, created_at) values ('x', ?, 9, 'not json', 0)"
    ).run(c.id)
    expect(salvaged.lastTexts([c.id])).toEqual({ [c.id]: 'Before' })
  })

  it('stays current in the window as messages arrive', () => {
    let state = reducer(initialState, {
      type: 'loaded',
      engine: { tasks: [], approvals: [], lastTexts: { t: 'old' } } as never
    })
    expect(state.lastTexts).toEqual({ t: 'old' })
    const event = (text: string, role: 'user' | 'assistant' = 'assistant'): typeof state =>
      reducer(state, {
        type: 'event',
        event: {
          type: 'message',
          message: { id: text, taskId: 't', seq: 1, createdAt: 1, message: { role, text } }
        }
      })
    state = event('new answer')
    expect(state.lastTexts.t).toBe('new answer')
    state = event('   ')
    expect(state.lastTexts.t).toBe('new answer')
    state = event('my reply', 'user')
    expect(state.lastTexts.t).toBe('my reply')
  })
})
