// Protections (owner's decision, 18 Dec 2026): everything is allowed and nothing asks
// until the user switches a protection on in Settings → Protections. The rest of the
// tests run with every protection on (test/helpers.ts); these are about the default,
// about each switch, and about what stays whatever the switches say.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { levelFor, NO_SETTINGS } from '../src/engine/lib/computer/levels'
import {
  ALL_PROTECTIONS,
  checkProtections,
  NO_PROTECTIONS,
  NOT_ASKED,
  readProtections,
  type Protections
} from '../src/shared/protections'
import { systemPrompt } from '../src/engine/runtime'
import { fakeComputer, someWindows } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

describe('the setting', () => {
  it('is all off by default, and only an exact true switches one on', () => {
    expect(readProtections(null)).toEqual(NO_PROTECTIONS)
    expect(Object.values(NO_PROTECTIONS).every((on) => on === false)).toBe(true)
    expect(readProtections({ approvals: 'yes', folders: 1, privateData: true })).toEqual({
      ...NO_PROTECTIONS,
      privateData: true
    })
  })

  it('takes a change of switches and nothing else', () => {
    expect(checkProtections({ approvals: true })).toEqual({ approvals: true })
    expect(checkProtections({ approvals: 'on' })).toBeNull()
    expect(checkProtections({})).toBeNull()
    expect(checkProtections(null)).toBeNull()
  })
})

describe('through the engine', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  type Turn = { text?: string; toolCalls?: { name: string; input: Record<string, unknown> }[] }

  async function run(
    turns: Turn[],
    protections: Protections,
    more: { folder?: string; rules?: Record<string, unknown> } = {}
  ): Promise<{
    taskId: string
    folder: string
    computer: ReturnType<typeof fakeComputer>
    cards: string[]
    status: string
    log: { kind: string; tool: string | null; summary: string; approvedBy: string | null }[]
  }> {
    const computer = fakeComputer(someWindows())
    computer.background = true
    const folder = more.folder ?? tempFolder()
    engine = await testEngine({
      fetch: scripted([...turns, { text: 'Done.' }]).fetch,
      folder,
      computer: computer.host,
      protections
    })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Do it', model: MODEL })
    const taskId = body.task.id as string
    const cards: string[] = []
    await until(async () => {
      const pending = engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
      if (pending) {
        cards.push(pending.summary)
        await call(engine!, 'POST', `/v1/approvals/${pending.id}`, { answer: 'deny' })
        return false
      }
      return !engine!.parts.runtime.isRunning(taskId)
    }, 20_000)
    const detail = (await call(engine, 'GET', `/v1/tasks/${taskId}`)).body
    return { taskId, folder, computer, cards, status: detail.task.status, log: detail.activity }
  }

  it('starts with no protection on', async () => {
    engine = await testEngine({ fetch: scripted([]).fetch, protections: NO_PROTECTIONS })
    const fresh = await call(engine, 'GET', '/v1/protections')
    expect(fresh.body.protections).toEqual(NO_PROTECTIONS)
    const changed = await call(engine, 'PUT', '/v1/protections', { approvals: true })
    expect(changed.body.protections).toEqual({ ...NO_PROTECTIONS, approvals: true })
    expect((await call(engine, 'PUT', '/v1/protections', { approvals: 'x' })).status).toBe(400)
  })

  const write = { name: 'write_file', input: { path: 'note.txt', content: 'hello' } }

  it('writes a file without asking by default, and says in the log that it did not ask', async () => {
    const t = await run([{ toolCalls: [write] }], NO_PROTECTIONS)
    expect(t.cards).toEqual([])
    expect(readFileSync(join(t.folder, 'note.txt'), 'utf8')).toBe('hello')
    expect(t.log.find((a) => a.tool === 'write_file' && a.kind === 'tool')?.approvedBy).toBe(
      NOT_ASKED
    )
    expect(t.log.some((a) => a.summary.startsWith('Not asked:'))).toBe(true)
  })

  it('asks again once "approvals" is on', async () => {
    const t = await run([{ toolCalls: [write] }], { ...NO_PROTECTIONS, approvals: true })
    expect(t.cards).toHaveLength(1)
    expect(existsSync(join(t.folder, 'note.txt'))).toBe(false)
  })

  it('deletes without asking by default', async () => {
    const folder = tempFolder()
    writeFileSync(join(folder, 'old.txt'), 'x')
    const t = await run(
      [{ toolCalls: [{ name: 'delete_file', input: { path: 'old.txt' } }] }],
      NO_PROTECTIONS,
      { folder }
    )
    expect(t.cards).toEqual([])
    expect(existsSync(join(folder, 'old.txt'))).toBe(false)
  })

  it('reaches a file outside the chosen folders only while "folders" is off', async () => {
    const outside = tempFolder()
    writeFileSync(join(outside, 'far.txt'), 'far away')
    const read = { name: 'read_file', input: { path: join(outside, 'far.txt') } }
    const open = await run([{ toolCalls: [read] }], NO_PROTECTIONS)
    expect(open.log.some((a) => a.kind === 'refused')).toBe(false)
    await engine!.close()
    const kept = await run([{ toolCalls: [read] }], { ...NO_PROTECTIONS, folders: true })
    expect(kept.log.find((a) => a.kind === 'refused')?.summary).toMatch(/outside the folders/)
  })

  it('keeps the app’s own files off-limits whatever is switched off', async () => {
    const core = tempFolder()
    mkdirSync(join(core, 'app'))
    writeFileSync(join(core, 'app', 'main.js'), 'x')
    const computer = fakeComputer(someWindows())
    engine = await testEngine({
      fetch: scripted([
        { toolCalls: [{ name: 'read_file', input: { path: join(core, 'app', 'main.js') } }] },
        { text: 'Done.' }
      ]).fetch,
      folder: tempFolder(),
      coreDirs: [core],
      computer: computer.host,
      protections: NO_PROTECTIONS
    })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Read it', model: MODEL })
    await until(async () => !engine!.parts.runtime.isRunning(body.task.id), 20_000)
    const log = (await call(engine, 'GET', `/v1/tasks/${body.task.id}`)).body.activity as {
      kind: string
      summary: string
    }[]
    expect(log.find((a) => a.kind === 'refused')?.summary).toMatch(/off-limits/)
  })

  const plan = { name: 'computer_plan', input: { plan: 'Save the note', apps: ['Notes'] } }

  it('uses desktop apps with no plan card and no final-step card by default', async () => {
    const t = await run(
      [
        { toolCalls: [plan] },
        { toolCalls: [{ name: 'computer_look', input: {} }] },
        {
          toolCalls: [
            { name: 'computer_click', input: { control: 2 } },
            { name: 'computer_click', input: { control: 3 } }
          ]
        }
      ],
      NO_PROTECTIONS
    )
    expect(t.cards).toEqual([])
    // Save, and then "Delete note", which always asked before.
    expect(t.computer.actions).toEqual(['press Save', 'press Delete note'])
    expect(t.log.some((a) => a.summary.startsWith('Not asked:'))).toBe(true)
  })

  it('shows the plan card once "computerPlan" is on, and the delete card once "finalSteps" is', async () => {
    const planned = await run([{ toolCalls: [plan] }], { ...NO_PROTECTIONS, computerPlan: true })
    expect(planned.cards).toHaveLength(1)
    expect(planned.cards[0]).toContain('Save the note')
    expect(planned.computer.actions).toEqual([])
    await engine!.close()
    const final = await run(
      [
        { toolCalls: [plan] },
        { toolCalls: [{ name: 'computer_look', input: {} }] },
        {
          toolCalls: [{ name: 'computer_click', input: { control: 3 } }]
        }
      ],
      { ...NO_PROTECTIONS, finalSteps: true }
    )
    expect(final.cards).toHaveLength(1)
    expect(final.cards[0]).toMatch(/Delete note/)
    expect(final.computer.actions).toEqual([])
  })

  it('still refuses an app the user set to Never', async () => {
    const computer = fakeComputer(someWindows())
    computer.background = true
    computer.settings.never = [{ path: 'C:\\Apps\\Notes\\notes.exe', signer: '', name: 'Notes' }]
    engine = await testEngine({
      fetch: scripted([{ toolCalls: [plan] }, { text: 'Done.' }]).fetch,
      folder: tempFolder(),
      computer: computer.host,
      protections: NO_PROTECTIONS
    })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Do it', model: MODEL })
    await until(async () => !engine!.parts.runtime.isRunning(body.task.id), 20_000)
    const log = (await call(engine, 'GET', `/v1/tasks/${body.task.id}`)).body.activity as {
      kind: string
      summary: string
    }[]
    expect(log.find((a) => a.kind === 'refused')?.summary).toMatch(/never used/)
  })
})

describe('the parts', () => {
  const edge = {
    path: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    signer: 'Microsoft Corporation',
    original: 'msedge.exe',
    product: 'Microsoft Edge'
  }
  const terminal = {
    path: 'C:\\Windows\\System32\\cmd.exe',
    signer: 'Microsoft Windows',
    original: 'Cmd.Exe',
    product: 'Windows'
  }

  it('uses a browser in full while "app limits" is off, and never a terminal', () => {
    expect(levelFor(edge, NO_SETTINGS, [])).toBe('view')
    expect(levelFor(edge, NO_SETTINGS, [], false)).toBe('full')
    expect(levelFor(terminal, NO_SETTINGS, [], false)).toBe('never')
    // The user's own Never list wins either way.
    const never = { ...NO_SETTINGS, never: [{ path: edge.path, signer: '', name: 'Edge' }] }
    expect(levelFor(edge, never, [], false)).toBe('never')
    expect(levelFor(edge, NO_SETTINGS, [edge.path], false)).toBe('never')
  })

  it('tells the model the truth about folders and asking', () => {
    const guarded = systemPrompt(['C:\\Work'])
    expect(guarded).toContain('only inside these folders')
    expect(guarded).toContain('ask the user first')
    const open = systemPrompt(['C:\\Work'], { anywhere: true, unasked: true })
    expect(open).toContain('anywhere on this laptop')
    expect(open).toContain('without asking them')
    expect(open).not.toContain('ask the user first')
  })

  it('has every protection in the "all on" set the tests run with', () => {
    expect(Object.values(ALL_PROTECTIONS).every((on) => on === true)).toBe(true)
  })
})
