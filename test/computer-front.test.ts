// The window in front (decisions §91.6). On the first real run, Titan typed an address
// in Edge and its Enter was refused, because Titan117's own window was in front: the
// user had just answered a card there. A step is no longer refused for that. Titan117's
// windows step aside while a task has the desktop, and the task's window is brought back
// and looked at again before a key or a click. What is still a refusal is tested below.
import { afterEach, describe, expect, it } from 'vitest'
import type { ComputerAccess } from '../src/engine/lib/computer/service'
import { PermissionError } from '../src/engine/lib/folders'
import { fakeComputer, someWindows, type FakeComputer, type FakeWindow } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const TITAN = 'C:\\Program Files\\Titan117\\Titan117.exe'

const titan = (rect: [number, number, number, number] = [1600, 0, 900, 900]): FakeWindow => ({
  hwnd: 9,
  title: 'Titan117',
  path: TITAN,
  product: 'Titan117',
  own: true,
  rect,
  controls: []
})

/** Edge with an address bar and a Share button beside it, and Titan117's own window. */
function desk(): FakeWindow[] {
  return [
    {
      hwnd: 1,
      title: 'New tab - Microsoft Edge',
      path: EDGE,
      product: 'Microsoft Edge',
      signer: 'Microsoft Corporation',
      rect: [0, 0, 1600, 900],
      controls: [
        { type: 'Edit', name: 'Address and search bar', rect: [200, 40, 900, 30] },
        { type: 'Button', name: 'Share', rect: [1200, 40, 40, 30] },
        { type: 'Button', name: 'Delete history', rect: [200, 400, 100, 30] }
      ]
    },
    titan()
  ]
}

interface Bench {
  computer: FakeComputer
  access: ComputerAccess
  answers: boolean[]
  asked: string[]
}

/** A task whose cards are answered in Titan117's window, which that click brings to the front. */
function task(computer: FakeComputer, said: string[] = []): Bench {
  const answers: boolean[] = []
  const asked: string[] = []
  const access = computer.host.forTask(
    't1',
    async (summary) => {
      asked.push(summary)
      if (computer.windows.some((w) => w.hwnd === 9)) {
        computer.front = 9
        computer.usedByUser = 9
      }
      return answers.shift() ?? false
    },
    { said: () => said }
  )
  return { computer, access, answers, asked }
}

/** The owner's task, up to the address being typed in Edge. */
async function inEdge(computer = fakeComputer(desk())): Promise<Bench> {
  const t = task(computer, ['Open Edge browser and open facebook.com in a new tab'])
  t.answers.push(true)
  await t.access.plan('Open a new tab in Edge\nOpen facebook.com in it', ['Edge'])
  await t.access.open('Edge')
  computer.focused = computer.windows.find((w) => w.hwnd === 1)!.controls[0]
  await t.access.key('ctrl+t')
  await t.access.type('https://www.facebook.com')
  return t
}

/** Notes approved and in front, with whatever else is on the desk. */
async function inNotes(more: FakeWindow[] = []): Promise<Bench> {
  const computer = fakeComputer([...someWindows(), ...more])
  const t = task(computer)
  t.answers.push(true)
  await t.access.plan('Write a note', ['Notes'])
  await t.access.open('Notes')
  computer.focused = computer.windows.find((w) => w.hwnd === 1)!.controls[0]
  return t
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

describe('the first real run: Enter after the address was typed (decisions §91.1, §91.6)', () => {
  it("presses Enter although Titan117's own window came to the front", async () => {
    const t = await inEdge()
    // What happened on the owner's laptop: Titan117's window is in front now.
    t.computer.front = 9
    const done = await t.access.key('enter')
    expect(t.computer.actions.slice(-1)).toEqual(['key enter'])
    expect(t.computer.front).toBe(1)
    // The activity log says the window was brought back.
    expect(done).toBe(
      'Pressed enter in Microsoft Edge (Microsoft Edge was brought back to the front first)'
    )
    // Enter in a browser's address bar opens the address: the Share button beside it isn't asked about.
    expect(t.asked).toHaveLength(1)
  })

  it('goes on after a card was answered in Titan117: the next key and click are not refused', async () => {
    const t = await inEdge()
    // A step that deletes asks. The user answers in Titan117's window, which stays in front.
    t.computer.focused = null
    t.answers.push(true)
    await t.access.key('delete')
    expect(t.asked[1]).toMatch(/Press delete in Microsoft Edge\? This always asks/)
    expect(t.computer.actions.slice(-1)).toEqual(['key delete'])
    expect(t.computer.front).toBe(1)
    // Titan117 in front again, over part of Edge: typing and a click there still work.
    t.computer.front = 9
    await t.access.type('hello')
    expect(t.computer.front).toBe(1)
    expect(t.computer.actions.slice(-1)).toEqual(['type hello'])
  })

  it("uncovers a spot that Titan117's window lies over, and clicks the task's window there", async () => {
    const computer = fakeComputer([titan([0, 0, 700, 500]), ...desk().slice(0, 1)])
    const t = task(computer, ['Open Edge'])
    t.answers.push(true)
    await t.access.plan('Open facebook.com in Edge', ['Edge'])
    // The address bar at (650, 55) on the screen lies under Titan117's window.
    const done = await t.access.click({ x: 325, y: 27 })
    expect(done.text).toMatch(/^Clicked "Address and search bar" in Microsoft Edge/)
    expect(computer.actions).toEqual(['click 650,54'])
    expect(computer.front).toBe(1)
  })

  it("keeps Titan117's own windows out of the front while the task has the desktop", async () => {
    const t = await inEdge()
    // They stepped aside when the plan was approved, and come back when the task ends.
    expect(t.computer.asides).toEqual([true])
    await t.computer.host.release('t1')
    expect(t.computer.asides).toEqual([true, false])
  })

  it('comes forward for a card of the task and steps aside again after the answer', async () => {
    const t = await inEdge()
    const host = t.computer.host
    const watches = (): number => t.computer.commands.filter((c) => c === 'watch').length
    const before = watches()
    await host.asking!('t1', true)
    expect(t.computer.asides).toEqual([true, false])
    // The user's own mouse answers the card: that isn't taking over.
    expect(watches()).toBe(before + 1)
    await host.asking!('t1', false)
    expect(t.computer.asides).toEqual([true, false, true])
    expect(watches()).toBe(before + 2)
    // The pause can be answered on the bar: Titan117's window doesn't take the front for it.
    await host.asking!('t1', true, false)
    await host.asking!('t1', false)
    expect(t.computer.asides).toEqual([true, false, true])
    // Another task's card, or one before any plan, changes nothing.
    await host.asking!('t2', true)
    await host.asking!('t2', false)
    expect(t.computer.asides).toEqual([true, false, true])
  })
})

describe('what is still refused with another window in front (decisions §91.6)', () => {
  it('refuses when the task has no window left to bring back', async () => {
    const t = await inNotes([titan()])
    t.computer.windows.splice(
      t.computer.windows.findIndex((w) => w.hwnd === 1),
      1
    )
    t.computer.front = 9
    expect(await refused(t.access.key('enter'))).toMatch(/None of this task's windows is open/)
    expect(await refused(t.access.type('x'))).toMatch(/None of this task's windows is open/)
    expect(t.computer.actions).toEqual([])
  })

  it('refuses when a Never app is in front, and never pushes it aside', async () => {
    const t = await inNotes()
    // A terminal.
    t.computer.front = 5
    expect(await refused(t.access.key('enter'))).toMatch(
      /Windows PowerShell is in front, and Titan117 never uses it or pushes it aside/
    )
    expect(await refused(t.access.type('dir'))).toMatch(/never uses it or pushes it aside/)
    expect(t.computer.front).toBe(5)
    expect(t.computer.commands).not.toContain('bring-back')
    // An app the user put on their own Never list: the helper is told of it too.
    t.computer.settings = {
      ...t.computer.settings,
      never: [{ path: 'C:\\Apps\\Mail\\mail.exe', signer: '', name: 'Mail' }]
    }
    t.computer.front = 2
    expect(await refused(t.access.key('enter'))).toMatch(
      /Mail is in front, and Titan117 never uses it/
    )
    // A window that runs as administrator.
    t.computer.windows.push({
      hwnd: 7,
      title: 'Installer',
      path: 'C:\\Apps\\setup.exe',
      product: 'Setup',
      elevated: true,
      rect: [0, 0, 10, 10],
      controls: []
    })
    t.computer.front = 7
    expect(await refused(t.access.key('enter'))).toMatch(/runs as administrator/)
    expect(t.computer.actions).toEqual([])
  })

  it('refuses when the user is using an app that is not on the plan', async () => {
    const t = await inNotes()
    // The user's own last click went to Mail, which is in front: that is theirs.
    t.computer.front = 2
    t.computer.usedByUser = 2
    expect(await refused(t.access.key('enter'))).toMatch(
      /You are using "Inbox - Mail", which isn't one of this task's apps/
    )
    expect(t.computer.front).toBe(2)
    expect(t.computer.actions).toEqual([])
  })

  it("brings the task's window back over a pop-up of another app and over a notification", async () => {
    const t = await inNotes([
      {
        hwnd: 8,
        title: 'New notification',
        path: 'C:\\Windows\\SystemApps\\ShellExperienceHost.exe',
        product: 'Windows Shell Experience Host',
        tool: true,
        rect: [2000, 1300, 400, 200],
        controls: []
      }
    ])
    // Mail popped up on its own: nobody is working in it.
    t.computer.front = 2
    await t.access.key('enter')
    expect(t.computer.front).toBe(1)
    t.computer.front = 8
    await t.access.type('hello')
    expect(t.computer.front).toBe(1)
    expect(t.computer.actions).toEqual(['key enter', 'type hello'])
  })

  it('refuses when Windows does not bring the window back: it is looked at again', async () => {
    const t = await inNotes([titan()])
    t.computer.front = 9
    t.computer.stuckFront = true
    expect(await refused(t.access.key('enter'))).toMatch(/couldn't bring "Notes" back to the front/)
    expect(t.computer.actions).toEqual([])
  })

  it('refuses as before with a helper that cannot bring a window back', async () => {
    const t = await inNotes([titan()])
    t.computer.noBringBack = true
    t.computer.front = 9
    expect(await refused(t.access.key('enter'))).toMatch(/isn't one of this task's apps/)
    expect(t.computer.actions).toEqual([])
  })

  it("never clicks in Titan117's own window, a Never app or an unplanned app by bringing it back", async () => {
    const t = await inNotes()
    // A click at a point in a terminal, and one in an app that isn't on the plan (answered no).
    expect(await refused(t.access.click({ x: 500, y: 400 }))).toMatch(/never used/)
    expect(await refused(t.access.click({ x: 450, y: 60 }))).toMatch(/didn't allow Mail/)
    expect(t.computer.actions).toEqual([])
    // Titan117's own window where no window of the task lies behind it.
    const alone = fakeComputer([...someWindows(), titan([2500, 0, 200, 200])])
    const u = task(alone)
    u.answers.push(true)
    await u.access.plan('Write a note', ['Notes'])
    expect(await refused(u.access.click({ x: 1300, y: 50 }))).toMatch(/Titan117's own window/)
    expect(alone.actions).toEqual([])
  })

  it("still pauses when the user's own mouse or keyboard takes over", async () => {
    const t = await inNotes([titan()])
    t.computer.emit({ event: 'took-over', why: 'mouse' })
    // The pause card is answered no: the task stops, whatever is in front.
    expect(await refused(t.access.key('enter'))).toMatch(/chose not to continue/)
    expect(t.asked[1]).toMatch(/Paused: you took over/)
    expect(t.computer.actions).toEqual([])
  })
})

describe('in a running task (decisions §91.6)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  it("steps aside for the task, comes forward for its card, and the step after the card isn't refused", async () => {
    const computer = fakeComputer([...someWindows(), titan([2500, 0, 200, 200])])
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Tidy the note', apps: ['Notes'] } }] },
      { toolCalls: [{ name: 'computer_open_app', input: { app: 'Notes' } }] },
      // "Delete note" asks; the user answers in Titan117's window, which stays in front.
      { toolCalls: [{ name: 'computer_click', input: { x: 75, y: 10 } }] },
      { toolCalls: [{ name: 'computer_key', input: { keys: 'ctrl+s' } }] },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Tidy my note', model: MODEL })
    const taskId = body.task.id as string
    const pending = (): ReturnType<TestEngine['parts']['store']['listApprovals']>[number] =>
      engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
    const plan = await until(pending, 10_000)
    expect(computer.asides).toEqual([])
    await call(engine, 'POST', `/v1/approvals/${plan.id}`, { answer: 'approve' })
    const card = await until(() => (pending()?.id !== plan.id ? pending() : undefined), 10_000)
    expect(card.summary).toMatch(/Click "Delete note" in Notes\?/)
    // Aside for the task, forward for the card.
    expect(computer.asides).toEqual([true, false])
    computer.front = 9
    computer.usedByUser = 9
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    // Aside again after the answer, and back when the task ended.
    expect(computer.asides).toEqual([true, false, true, false])
    expect(computer.actions).toEqual(['click 150,20', 'key ctrl+s'])
    const keys = engine.parts.store
      .listMessages(taskId)
      .map((m) => m.message)
      .find((m) => m.role === 'tool' && m.name === 'computer_key')
    expect((keys as { output: string }).output).toMatch(/Notes was brought back to the front first/)
  })
})
