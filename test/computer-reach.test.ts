// Computer use: speed and reach (decisions §100.9–§100.14). The timing log, pointer
// tolerance, what a held key or button does on every kind of stop, finding a control by
// its name, three refused turns, and keys typed before a card opened.
import { afterEach, describe, expect, it } from 'vitest'
import { createCardKeyGate, CARD_KEY_GRACE_MS } from '../src/renderer/src/card-keys-lib'
import { timingTable, timingWords } from '../src/renderer/src/computer-panel-lib'
import { matchControls } from '../src/engine/lib/computer/service'
import { PointerWatch } from '../src/engine/lib/computer/pointer'
import {
  commandName,
  createTimingLog,
  TIMING_KEEP_DAYS,
  TurnClock,
  type ActionTiming
} from '../src/engine/lib/computer/timing'
import { openDb } from '../src/engine/lib/db'
import { PermissionError } from '../src/engine/lib/folders'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

let engine: TestEngine | null = null
afterEach(async () => {
  await engine?.close()
  engine = null
})

const DAY = 24 * 60 * 60 * 1000

/** A task's access where every card is answered from a queue; an empty queue says no. */
function task(
  computer: FakeComputer,
  id = 't1'
): { access: ReturnType<FakeComputer['host']['forTask']>; answers: boolean[]; asked: string[] } {
  const answers: boolean[] = []
  const asked: string[] = []
  const access = computer.host.forTask(id, async (summary) => {
    asked.push(summary)
    return answers.shift() ?? false
  })
  return { access, answers, asked }
}

const refused = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work
  } catch (error) {
    expect(error).toBeInstanceOf(PermissionError)
    return (error as Error).message
  }
  throw new Error('It was not refused.')
}

function row(taskId: string, at: number, command = 'click'): ActionTiming {
  return {
    taskId,
    at,
    turn: 1,
    n: 1,
    command,
    ms: { picture: 1, sending: 2, firstWord: 3, running: 4, app: 5, nextPicture: 6 }
  }
}

describe('the timing log (decisions §100.9)', () => {
  it('reads the six clocks of each action from the marks of a turn', () => {
    // The picture was taken at 900; the request went out at 1000.
    const clock = new TurnClock(1, 900, 1_000)
    clock.headers(1_200)
    clock.textIn('click #3', 1_300)
    clock.textDone('click #3', 1_300)
    clock.textIn('\nkey ctrl+s', 1_350)
    // The first line was complete when the second began.
    clock.line(1, 'computer_click', 1_350)
    clock.textDone('\nkey ctrl+s', 1_350)
    clock.ran(1, 1_400)
    clock.textIn('\n', 1_500)
    clock.line(2, 'computer_key', 1_500)
    clock.ran(2, 1_520)
    const rows = clock.finish('t1', 2_000, [1_000, 1_450, 1_600])
    expect(rows.map((r) => [r.command, r.ms])).toEqual([
      [
        'click',
        { picture: 100, sending: 200, firstWord: 100, running: 50, app: 50, nextPicture: 550 }
      ],
      [
        'key',
        { picture: 100, sending: 200, firstWord: 150, running: 20, app: 80, nextPicture: 400 }
      ]
    ])
  })

  it('leaves a clock it couldn’t read empty, and the last turn has no next picture', () => {
    const clock = new TurnClock(2, null, 1_000)
    clock.call(1, 'computer_type', 1_500)
    clock.ran(1, 1_600)
    // A tool that isn't the computer's isn't timed.
    clock.call(2, 'read_file', 1_500)
    clock.ran(2, 1_700)
    const [only, ...rest] = clock.finish('t1', null, [])
    expect(rest).toEqual([])
    expect(only.command).toBe('type')
    expect(only.ms).toEqual({
      picture: null,
      sending: null,
      firstWord: 500,
      running: 100,
      app: null,
      nextPicture: null
    })
  })

  it('keeps no picture, typed text or window title: only times and the command’s name', () => {
    expect(commandName('computer_type')).toBe('type')
    expect(commandName('computer_open_app')).toBe('open_app')
    expect(commandName('read_file')).toBeNull()
    expect(commandName('computer_type "my password"')).toBeNull()
    const db = openDb(':memory:')
    db.prepare(
      `insert into tasks (id, title, agent, model, status, created_at, updated_at) values ('t1', 'x', 'titan', 'm', 'done', 0, 0)`
    ).run()
    const log = createTimingLog(db, () => 10 * DAY)
    log.add([
      row('t1', 10 * DAY),
      // A name with anything else in it is never written.
      { ...row('t1', 10 * DAY), command: 'type Dear Ana, my PIN is 1234' }
    ])
    const columns = (db.prepare('pragma table_info(computer_timings)').all() as { name: string }[])
      .map((c) => c.name)
      .sort()
    expect(columns).toEqual(
      [
        'app_ms',
        'at',
        'command',
        'first_word_ms',
        'id',
        'n',
        'next_picture_ms',
        'picture_ms',
        'running_ms',
        'sending_ms',
        'task_id',
        'turn'
      ].sort()
    )
    const rows = log.all()
    expect(rows.map((r) => r.command)).toEqual(['click'])
  })

  it('keeps 14 days, and goes with its task', () => {
    const db = openDb(':memory:')
    for (const id of ['t1', 't2'])
      db.prepare(
        `insert into tasks (id, title, agent, model, status, created_at, updated_at) values (?, 'x', 'titan', 'm', 'done', 0, 0)`
      ).run(id)
    const now = 100 * DAY
    let clock = now - 20 * DAY
    const log = createTimingLog(db, () => clock)
    log.add([row('t1', now - 20 * DAY)])
    clock = now
    log.add([row('t2', now - TIMING_KEEP_DAYS * DAY + 1), row('t2', now)])
    expect(log.all().map((r) => r.taskId)).toEqual(['t2', 't2'])
    expect(log.latest()?.taskId).toBe('t2')
    db.prepare(`delete from tasks where id = 't2'`).run()
    expect(log.all()).toEqual([])
    expect(log.latest()).toBeNull()
  })

  it('is a table of times in the panel, with each clock’s middle value', () => {
    expect(timingWords(null)).toBe('—')
    expect(timingWords(412.4)).toBe('412 ms')
    expect(timingWords(12_345)).toBe('12.3 s')
    const table = timingTable([row('t1', 1), { ...row('t1', 2), n: 2, command: 'key' }])!
    expect(table.rows.map((r) => r.command)).toEqual(['1.1 click', '1.2 key'])
    expect(table.middle).toEqual(['1 ms', '2 ms', '3 ms', '4 ms', '5 ms', '6 ms'])
    expect(timingTable([])).toBeNull()
  })

  it('times a real run of a computer-use task, with no words of it', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Write a note', apps: ['Notes'] } }] },
      { toolCalls: [{ name: 'computer_look', input: {} }] },
      { toolCalls: [{ name: 'computer_click', input: { x: 25, y: 10 } }] },
      { toolCalls: [{ name: 'computer_type', input: { text: 'Secret words 1234' } }] },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Write', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    const { body: timings } = await call(engine, 'GET', '/v1/computer-timings')
    expect(timings.latest.taskId).toBe(taskId)
    const commands = (timings.latest.rows as ActionTiming[]).map((r) => r.command)
    // The plan card's turn is the user's time, not the computer's: it isn't timed.
    expect(commands).toEqual(['look', 'click', 'type'])
    const all = JSON.stringify(timings)
    for (const word of ['Secret', '1234', 'Notes', 'Write a note', 'Write'])
      expect(all).not.toContain(word)
    // The click's turn was timed from its request to the next one.
    const click = (timings.latest.rows as ActionTiming[])[1]
    expect(click.ms.running).not.toBeNull()
    expect(click.ms.firstWord).not.toBeNull()
  })
})

describe('pointer tolerance (decisions §100.12)', () => {
  it('Standard pauses for a real move, not a bump', () => {
    const watch = new PointerWatch('standard')
    expect(watch.see({ kind: 'move', x: 0, y: 0, at: 0 })).toBe(false)
    expect(watch.see({ kind: 'move', x: 10, y: 10, at: 100 })).toBe(false)
    expect(watch.see({ kind: 'move', x: 20, y: 20, at: 200 })).toBe(true)
  })

  it('Assistive: drift under the limit never pauses; a deliberate move does', () => {
    const watch = new PointerWatch('assistive')
    // A head pointer's drift: many small moves, never far in a straight line.
    let at = 0
    for (let i = 0; i < 40; i++) {
      at += 40
      expect(watch.see({ kind: 'move', x: 100 + (i % 2) * 30, y: 100 + (i % 3) * 20, at })).toBe(
        false
      )
    }
    // Far, but in fewer than three moves: not yet.
    const two = new PointerWatch('assistive')
    expect(two.see({ kind: 'move', x: 0, y: 0, at: 0 })).toBe(false)
    expect(two.see({ kind: 'move', x: 200, y: 0, at: 50 })).toBe(false)
    // Slow: the moves are more than half a second apart, so each starts again.
    const slow = new PointerWatch('assistive')
    for (let i = 0; i < 5; i++)
      expect(slow.see({ kind: 'move', x: i * 60, y: 0, at: i * 600 })).toBe(false)
    // Three moves within half a second that travel 72 pixels: a deliberate move.
    const real = new PointerWatch('assistive')
    expect(real.see({ kind: 'move', x: 0, y: 0, at: 0 })).toBe(false)
    expect(real.see({ kind: 'move', x: 40, y: 0, at: 100 })).toBe(false)
    expect(real.see({ kind: 'move', x: 80, y: 0, at: 200 })).toBe(true)
  })

  it('a click or a key takes over in both', () => {
    for (const tolerance of ['standard', 'assistive'] as const) {
      const watch = new PointerWatch(tolerance)
      expect(watch.see({ kind: 'click', at: 0 })).toBe(true)
      expect(watch.see({ kind: 'key', at: 0 })).toBe(true)
      expect(watch.see({ kind: 'wheel', at: 0 })).toBe(true)
    }
  })

  it('the helper is told which one the user chose', async () => {
    const computer = fakeComputer(someWindows())
    computer.settings.pointer = 'assistive'
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Write a note', ['Notes'])
    expect(computer.tolerance).toBe('assistive')
    const other = fakeComputer(someWindows())
    const u = task(other)
    u.answers.push(true)
    await u.access.plan('Write a note', ['Notes'])
    expect(other.tolerance).toBe('standard')
  })
})

describe('a held key or button (decisions §100.11)', () => {
  async function holding(): Promise<{ computer: FakeComputer; t: ReturnType<typeof task> }> {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Write a note', ['Notes'])
    await t.access.hold({ key: 'shift' })
    expect([...computer.holding]).toEqual(['shift'])
    return { computer, t }
  }

  it('is let go when the turn ends', async () => {
    const { computer } = await holding()
    await computer.host.letGo?.('t1')
    expect(computer.holding.size).toBe(0)
    expect(computer.actions).toContain('release-all')
  })

  it('is let go when the user takes over (a pause), and on Esc twice', async () => {
    const { computer } = await holding()
    computer.emit({ event: 'took-over', why: 'mouse' })
    expect(computer.holding.size).toBe(0)
    const other = await holding()
    other.computer.emit({ event: 'stop', why: 'esc' })
    expect(other.computer.holding.size).toBe(0)
  })

  it('is let go before a card opens, and when a step is refused or fails', async () => {
    const { computer, t } = await holding()
    // Delete note asks: the card opens with nothing held.
    expect(await refused(t.access.click({ x: 75, y: 10 }))).toMatch(/Delete note/)
    expect(computer.holding.size).toBe(0)
    const other = await holding()
    expect(await refused(other.t.access.type('x', 99))).toBeTruthy()
    expect(other.computer.holding.size).toBe(0)
  })

  it('is let go when the task ends', async () => {
    const { computer } = await holding()
    await computer.host.release('t1', 'done')
    await until(() => computer.holding.size === 0, 5_000)
  })

  it('is let go when the model’s reply ends, in a real run', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Select', apps: ['Notes'] } }] },
      { toolCalls: [{ name: 'computer_hold', input: { key: 'shift' } }] },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Select', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(computer.actions).toEqual(['hold shift', 'release-all'])
    expect(computer.holding.size).toBe(0)
  })

  it('nothing is sent to let go when nothing is held', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Write a note', ['Notes'])
    await computer.host.letGo?.('t1')
    expect(computer.commands).not.toContain('release-all')
  })
})

describe('finding a control by its name (decisions §100.13)', () => {
  const controls = [
    { type: 'Button', name: 'Save', enabled: true },
    { type: 'Button', name: 'Save as…', enabled: true },
    { type: 'MenuItem', name: 'Autosave settings', enabled: true },
    { type: 'Edit', name: 'File name', enabled: true },
    { type: 'Button', name: '', enabled: true }
  ] as Parameters<typeof matchControls>[0]

  it('puts the exact name first, then names that begin with it, then the rest', () => {
    expect(matchControls(controls, 'save')).toEqual([1, 2, 3])
    expect(matchControls(controls, 'save as')).toEqual([2])
    expect(matchControls(controls, 'name file')).toEqual([4])
    expect(matchControls(controls, 'print')).toEqual([])
  })
})

describe('three refused turns (freefall #1226, decisions §100.14)', () => {
  it('a run whose every step is refused stops after three turns', async () => {
    const computer = fakeComputer(someWindows())
    const terminal = { name: 'computer_open_app', input: { app: 'PowerShell' } }
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Write a note', apps: ['Notes'] } }] },
      { toolCalls: [terminal] },
      { toolCalls: [terminal] },
      { toolCalls: [terminal] },
      { toolCalls: [terminal] },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Write', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    const task = engine.parts.store.getTask(taskId)!
    expect(task.status).toBe('stopped')
    // The plan, then three refused turns: the fourth was never asked for.
    const chats = model.requests.filter((r) => !r.url.endsWith('/models')).length
    expect(chats).toBe(4)
  })

  it('a done step in between starts the count again', async () => {
    const computer = fakeComputer(someWindows())
    const terminal = { name: 'computer_open_app', input: { app: 'PowerShell' } }
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Write a note', apps: ['Notes'] } }] },
      { toolCalls: [terminal] },
      { toolCalls: [terminal] },
      { toolCalls: [{ name: 'computer_click', input: { x: 25, y: 10 } }] },
      { toolCalls: [terminal] },
      { toolCalls: [terminal] },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Write', model: MODEL })
    const taskId = body.task.id as string
    const card = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(engine.parts.store.getTask(taskId)!.status).toBe('done')
  })
})

describe('keys typed before a card opened (decisions §100.14)', () => {
  it('are thrown away; a key pressed after it opened answers it', () => {
    const gate = createCardKeyGate(1_000)
    // Enter went down while the user was typing elsewhere, and is let go after it opened.
    expect(gate.down({ key: 'Enter', timeStamp: 990 })).toBe(false)
    expect(gate.up({ key: 'Enter', timeStamp: 1_100 })).toBe(false)
    // A key still held when it opened repeats: thrown away too.
    expect(gate.down({ key: ' ', timeStamp: 1_300, repeat: true })).toBe(false)
    expect(gate.up({ key: ' ', timeStamp: 1_310 })).toBe(false)
    // Too soon after it opened for anyone to have read it.
    expect(gate.down({ key: 'Enter', timeStamp: 1_000 + CARD_KEY_GRACE_MS - 1 })).toBe(false)
    // Pressed after: it answers.
    expect(gate.down({ key: 'Enter', timeStamp: 1_000 + CARD_KEY_GRACE_MS + 10 })).toBe(true)
    expect(
      gate.down({ key: 'Enter', timeStamp: 1_000 + CARD_KEY_GRACE_MS + 40, repeat: true })
    ).toBe(true)
    expect(gate.up({ key: 'Enter', timeStamp: 1_000 + CARD_KEY_GRACE_MS + 50 })).toBe(true)
  })
})
