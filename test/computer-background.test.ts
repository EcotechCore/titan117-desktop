// The user keeps working in other apps while a computer-use task runs (decisions §90.14,
// §90.10's missing half). The task is shown pictures of its own windows instead of the
// screen, the other windows aren't hidden, and clicks, drags and keys go to the task's
// window where the app takes them. Only the user's own click or key in a window the task
// is using pauses it. A step that needs the real mouse or keyboard while the user is using
// another app asks them first, so nothing they type ever lands in the task's window.
import { afterEach, describe, expect, it } from 'vitest'
import {
  PLAN_STOPS,
  PLAN_WORKS_BESIDE,
  type ComputerAccess
} from '../src/engine/lib/computer/service'
import { PermissionError } from '../src/engine/lib/folders'
import { fakeComputer, someWindows, type FakeComputer, type FakeWindow } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

const NOTES = 1
const MAIL = 2
const CHROME = 3
const TERMINAL = 5
const TITAN = 9

const titan = (rect: [number, number, number, number] = [2500, 0, 200, 200]): FakeWindow => ({
  hwnd: TITAN,
  title: 'Titan117',
  path: 'C:\\Program Files\\Titan117\\Titan117.exe',
  product: 'Titan117',
  own: true,
  rect,
  controls: []
})

/** The usual desk, with a Notes app that takes input sent to its window, and Titan117's own window. */
function desk(notes: Partial<FakeWindow> = { direct: true }): FakeWindow[] {
  return [...someWindows().map((w) => (w.hwnd === NOTES ? { ...w, ...notes } : w)), titan()]
}

interface Bench {
  computer: FakeComputer
  access: ComputerAccess
  answers: (boolean | 'bar')[]
  asked: string[]
}

/** A task whose cards are answered as `answers` says; `'bar'`: on the bar, not in Titan117. */
function task(computer: FakeComputer, said: string[] = []): Bench {
  const answers: (boolean | 'bar')[] = []
  const asked: string[] = []
  const access = computer.host.forTask(
    't1',
    async (summary, elsewhere) => {
      asked.push(summary)
      const answer = answers.shift() ?? false
      if (answer === 'bar') return elsewhere!
      return answer
    },
    { said: () => said }
  )
  return { computer, access, answers, asked }
}

/** Notes approved by a helper that lets the user keep working, with the user in Mail. */
async function beside(windows = desk(), said: string[] = []): Promise<Bench> {
  const computer = fakeComputer(windows)
  computer.background = true
  const t = task(computer, said)
  t.answers.push(true)
  await t.access.plan('Write a note', ['Notes'])
  await t.access.open('Notes')
  // The user goes on with their own work, in Mail.
  computer.user('click', MAIL)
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

/** Where Titan's own input went, as window numbers. */
const reached = (computer: FakeComputer): number[] => [
  ...new Set(computer.landed.filter((l) => l.by === 'titan').map((l) => l.hwnd))
]

describe('the desktop while a task runs (decisions §90.14)', () => {
  it("hides nothing, leaves Titan117's own windows alone and says so on the plan card", async () => {
    const t = await beside()
    expect(t.asked[0]).toContain(PLAN_WORKS_BESIDE)
    expect(t.asked[0]).not.toContain(PLAN_STOPS)
    expect(t.computer.commands).toContain('background')
    expect(t.computer.commands).not.toContain('hide')
    // Titan117's windows neither step aside nor leave the user's own screenshots.
    expect(t.computer.asides).toEqual([])
    expect(t.computer.using).toEqual([])
    expect(t.computer.backgroundOn).toBe(true)
    await t.computer.host.release('t1')
    expect(t.computer.backgroundOn).toBe(false)
  })

  it('is as before with a helper that cannot do it: the windows hide and the mouse stops it', async () => {
    const computer = fakeComputer(desk())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Write a note', ['Notes'])
    expect(t.asked[0]).toContain(PLAN_STOPS)
    expect(computer.commands).toContain('hide')
    expect(computer.commands).not.toContain('background')
    expect(computer.asides).toEqual([true])
  })

  it('keeps a recording replayed with AI as before: its windows hide', async () => {
    const computer = fakeComputer(desk())
    computer.background = true
    const asked: string[] = []
    const access = computer.host.forTask(
      't1',
      async (summary) => {
        asked.push(summary)
        return true
      },
      { recording: () => true }
    )
    await access.plan('Replay the note', ['Notes'])
    expect(computer.commands).toContain('hide')
    expect(computer.backgroundOn ?? false).toBe(false)
  })

  it("opens one of the task's apps without bringing it to the front", async () => {
    const t = await beside()
    t.computer.user('click', MAIL)
    const done = await t.access.open('Notes')
    expect(done).toMatch(/Notes is ready\. It wasn't brought to the front/)
    expect(t.computer.front).toBe(MAIL)
    expect(t.computer.taskWindow).toBe(NOTES)
  })
})

describe("pictures of the task's own windows (decisions §90.14)", () => {
  it("shows the task's windows, not the screen, and maps points back to the screen", async () => {
    // Notes at (400, 300) on the screen, Mail lying over its left half.
    const windows = desk({ direct: true, rect: [400, 300, 800, 600] }).map((w) =>
      w.hwnd === NOTES
        ? {
            ...w,
            controls: [
              {
                type: 'Edit',
                name: 'Text',
                rect: [400, 400, 800, 400] as [number, number, number, number]
              },
              {
                type: 'Button',
                name: 'Save',
                rect: [400, 300, 100, 40] as [number, number, number, number]
              }
            ]
          }
        : w
    )
    // Mail first: it lies over Notes where they meet.
    windows.sort((a, b) => (a.hwnd === MAIL ? -1 : b.hwnd === MAIL ? 1 : 0))
    windows.find((w) => w.hwnd === MAIL)!.rect = [300, 250, 500, 500]
    const t = await beside(windows)
    const shot = await t.access.screenshot()
    expect(shot.note).toMatch(/^This task's windows, 400×300\. Nothing else is in the picture/)
    expect(shot.picture.width).toBe(400)
    // (25, 10) in the picture is (450, 320) on the screen: Save, under Mail's window.
    const done = await t.access.click({ x: 25, y: 10 })
    expect(done.text).toBe('Clicked "Save" in Notes')
    expect(t.computer.actions).toEqual(['click-direct 450,320'])
    // The numbered controls carry points in the same picture.
    expect(await t.access.controls()).toContain('#2 Button "Save" at (25, 10)')
    expect(reached(t.computer)).toEqual([NOTES])
  })

  it('refuses a point that none of the task windows is at, and asks about no app there', async () => {
    const t = await beside()
    // Notes is 800×600 at the top left; with one window the picture is that window. A
    // point past its edge is no window of the task's.
    expect(await refused(t.access.click({ x: 900, y: 50 }))).toMatch(
      /None of this task's windows is at that point/
    )
    expect(t.asked).toHaveLength(1)
    expect(t.computer.actions).toEqual([])
    expect(t.computer.landed.filter((l) => l.by === 'titan')).toEqual([])
  })
})

describe("the user's own input (decisions §90.14)", () => {
  it('in another app neither pauses the task nor reaches the task window', async () => {
    const t = await beside()
    t.computer.focused = t.computer.windows.find((w) => w.hwnd === NOTES)!.controls[0]
    // The user clicks and types in Mail, moves on to the browser, and back.
    t.computer.user('click', MAIL)
    t.computer.user('key', MAIL)
    t.computer.user('click', CHROME)
    t.computer.user('key', CHROME)
    t.computer.user('click', MAIL)
    // The task goes on meanwhile, in its own window, with no card.
    await t.access.click({ x: 100, y: 100 })
    await t.access.type('hello')
    await t.access.key('enter')
    await t.access.scroll({ x: 100, y: 100 }, 'down', 3)
    t.computer.user('key', MAIL)
    await t.access.drag({ x: 100, y: 100 }, { x: 150, y: 150 })
    expect(t.asked).toHaveLength(1)
    expect(t.computer.actions).toEqual([
      'click-direct 200,200',
      'type-direct hello',
      'key-direct enter',
      'scroll-direct 200,200',
      'drag-direct 200,200 300,300'
    ])
    // Mail stayed in front all along, and nothing was brought anywhere.
    expect(t.computer.front).toBe(MAIL)
    expect(t.computer.commands).not.toContain('bring-back')
    // What the user typed went to the apps they were in, never to Notes.
    const theirs = t.computer.landed.filter((l) => l.by === 'user')
    expect(theirs.length).toBe(7)
    expect(theirs.every((l) => l.hwnd === MAIL || l.hwnd === CHROME)).toBe(true)
    // And Titan's input went to Notes only.
    expect(reached(t.computer)).toEqual([NOTES])
  })

  it("in the task's window pauses it: a click", async () => {
    const t = await beside()
    t.computer.user('click', NOTES)
    t.answers.push(true)
    await t.access.click({ x: 100, y: 100 })
    expect(t.asked[1]).toMatch(/Paused: you took over/)
    // Continue: the step goes on.
    expect(t.computer.actions).toEqual(['click-direct 200,200'])
  })

  it("in the task's window pauses it: a key, and a no stops the task", async () => {
    const t = await beside()
    t.computer.user('click', NOTES)
    t.answers.push(true)
    await t.access.click({ x: 100, y: 100 })
    t.computer.user('key', NOTES)
    expect(await refused(t.access.type('hello'))).toMatch(/chose not to continue/)
    expect(t.asked[2]).toMatch(/Paused: you took over/)
    expect(t.computer.stopped).toEqual(['t1'])
    expect(t.computer.actions).toEqual(['click-direct 200,200'])
  })

  it("isn't taking over when it answers a card in Titan117's own window", async () => {
    const t = await beside()
    // "Delete note" asks. The user answers in Titan117's window, then goes back to Mail.
    t.computer.user('click', TITAN)
    t.answers.push(true)
    const done = await t.access.click({ x: 75, y: 10 })
    expect(t.asked[1]).toMatch(/Click "Delete note" in Notes\?/)
    expect(done.text).toBe('Clicked "Delete note" in Notes')
    t.computer.user('click', MAIL)
    await t.access.click({ x: 100, y: 100 })
    expect(t.asked).toHaveLength(2)
    expect(t.computer.front).toBe(MAIL)
  })
})

describe('a step that needs the real mouse or keyboard (decisions §90.14, §91.6)', () => {
  it('asks before it takes them from the app the user is using, and takes them after a yes', async () => {
    const t = await beside()
    // A shortcut can't be sent to a window: it needs the keyboard, and so the front.
    t.answers.push(true)
    const pressing = t.access.key('ctrl+s')
    // Asked first: until the answer, the user's typing still goes to Mail.
    await until(() => (t.asked.length > 1 ? true : undefined), 2000)
    expect(t.asked[1]).toMatch(
      /Titan needs the mouse and keyboard for its next step, and you are using Mail\. Let Titan take them now\?/
    )
    expect(t.computer.needs).toEqual(['Titan needs your mouse and keyboard'])
    const done = await pressing
    expect(done).toBe('Pressed ctrl+s in Notes (Notes was brought back to the front first)')
    expect(t.computer.front).toBe(NOTES)
    expect(t.computer.actions).toEqual(['key ctrl+s'])
    expect(reached(t.computer)).toEqual([NOTES])
  })

  it('presses nothing and leaves their app in front after a no', async () => {
    const t = await beside()
    t.answers.push(false)
    expect(await refused(t.access.key('ctrl+s'))).toMatch(
      /chose not to hand over the mouse and keyboard/
    )
    expect(t.computer.front).toBe(MAIL)
    expect(t.computer.actions).toEqual([])
    expect(t.computer.stopped).toEqual(['t1'])
    // What they type next is still theirs.
    t.computer.user('key', MAIL)
    expect(t.computer.landed.every((l) => l.hwnd === MAIL || l.by === 'user')).toBe(true)
    expect(reached(t.computer)).toEqual([])
  })

  it('can be answered on the bar: Continue lets it, Stop ends the task', async () => {
    const t = await beside()
    t.answers.push('bar')
    const pressing = t.access.key('ctrl+s')
    await until(() => (t.computer.needs.length ? true : undefined), 2000)
    expect(t.computer.front).toBe(MAIL)
    t.computer.emit({ event: 'continue', why: 'button' })
    expect(await pressing).toMatch(/^Pressed ctrl\+s in Notes/)
    expect(t.computer.front).toBe(NOTES)
    // Again, with Stop.
    t.computer.user('click', MAIL)
    t.answers.push('bar')
    const again = refused(t.access.key('ctrl+s'))
    await until(() => (t.computer.needs.length > 1 ? true : undefined), 2000)
    t.computer.emit({ event: 'stop', why: 'button' })
    expect(await again).toMatch(/chose not to hand over/)
    expect(t.computer.actions).toEqual(['key ctrl+s'])
  })

  it("takes the front without asking when nobody is using what is there: Titan117's own window, a pop-up", async () => {
    const t = await beside()
    // Titan117's window in front (the user reads the task there).
    t.computer.user('click', TITAN)
    expect(await t.access.key('ctrl+s')).toMatch(/Notes was brought back to the front first/)
    // Mail came to the front by itself: nobody is working in it.
    t.computer.front = MAIL
    t.computer.usedByUser = undefined
    await t.access.key('ctrl+a')
    expect(t.asked).toHaveLength(1)
    expect(t.computer.actions).toEqual(['key ctrl+s', 'key ctrl+a'])
    expect(reached(t.computer)).toEqual([NOTES])
  })

  it("uses the real keys without any of that when the task's window is in front already", async () => {
    const t = await beside()
    t.computer.focused = t.computer.windows.find((w) => w.hwnd === NOTES)!.controls[0]
    t.computer.user('click', TITAN)
    await t.access.key('ctrl+s')
    // Notes is in front now: a single key is the real one too, and nothing is brought back.
    const before = t.computer.commands.filter((c) => c === 'bring-back').length
    await t.access.key('enter')
    expect(t.computer.actions).toEqual(['key ctrl+s', 'key enter'])
    expect(t.computer.commands.filter((c) => c === 'bring-back').length).toBe(before)
  })

  it('works in the app it opened last, not in another of its apps that is in front', async () => {
    const computer = fakeComputer(desk())
    computer.background = true
    const t = task(computer, ['Write a note, then open a new tab in Google Chrome'])
    t.answers.push(true)
    await t.access.plan('Write a note, open a new tab', ['Notes', 'Google Chrome'])
    await t.access.open('Notes')
    computer.user('click', TITAN)
    await t.access.key('ctrl+s')
    expect(computer.front).toBe(NOTES)
    // Chrome is opened where it is: Notes stays in front.
    await t.access.open('Google Chrome')
    expect(computer.front).toBe(NOTES)
    // The shortcut is for Chrome, so Chrome comes forward: it never lands in Notes.
    expect(await t.access.key('ctrl+t')).toMatch(/^Pressed ctrl\+t in Google Chrome/)
    expect(computer.front).toBe(CHROME)
    expect(await t.access.type('example.com')).toMatch(/in Google Chrome/)
    expect(computer.landed.filter((l) => l.by === 'titan').map((l) => l.hwnd)).toEqual([
      NOTES,
      CHROME,
      CHROME
    ])
    expect(t.asked).toHaveLength(1)
  })

  it("clicks a control of the app it means, also under another of the task's apps", async () => {
    // Chrome lies over Notes on the screen, and both are the task's.
    const windows = desk()
      .map((w) =>
        w.hwnd === CHROME
          ? { ...w, rect: [0, 0, 800, 600] as [number, number, number, number], direct: true }
          : w.hwnd === NOTES
            ? {
                ...w,
                controls: w.controls.map((c) => (c.name === 'Text' ? { ...c, noPattern: true } : c))
              }
            : w
      )
      .sort((a, b) => (a.hwnd === CHROME ? -1 : b.hwnd === CHROME ? 1 : 0))
    const computer = fakeComputer(windows)
    computer.background = true
    const t = task(computer, ['Write a note and look at Google Chrome'])
    t.answers.push(true)
    await t.access.plan('Write a note', ['Notes', 'Google Chrome'])
    await t.access.open('Google Chrome')
    computer.user('click', MAIL)
    const list = await t.access.controls('Notes')
    const n = Number(/#(\d+) Edit "Text"/.exec(list)![1])
    expect((await t.access.click({ control: n })).text).toMatch(/in Notes/)
    // The click went to Notes, not to Chrome that lies over it.
    expect(reached(computer)).toEqual([NOTES])
    // And the picture's points are Notes's there from now on: it is the app the task works in.
    await t.access.screenshot()
    await t.access.click({ x: 25, y: 150 })
    expect(reached(computer)).toEqual([NOTES])
    expect(computer.front).toBe(MAIL)
  })

  it('uses the real mouse from then on in an app whose first posted click showed nothing, and never clicks twice', async () => {
    // A Notes that ignores messages posted to its window.
    const t = await beside(desk({}))
    const first = await t.access.click({ x: 25, y: 10 })
    // Sent once, nothing seen: it is not clicked again; the model is told to look.
    expect(first.text).toBe(
      'Clicked "Save" in Notes. Nothing was seen to change on the screen: look before the next step.'
    )
    expect(t.computer.actions).toEqual(['click-direct 50,20 (ignored)'])
    // The model looks and clicks again: now the real mouse, after asking for it.
    t.answers.push(true)
    const second = await t.access.click({ x: 25, y: 10 })
    expect(t.asked[1]).toMatch(/Titan needs the mouse and keyboard/)
    expect(second.text).toBe('Clicked "Save" in Notes (Notes was brought back to the front first)')
    expect(t.computer.actions).toEqual(['click-direct 50,20 (ignored)', 'click 50,20'])
    expect(reached(t.computer)).toEqual([NOTES])
  })

  it('goes on posting to an app that took one before, and still never clicks twice', async () => {
    const windows = desk()
    const notes = windows.find((w) => w.hwnd === NOTES)!
    notes.controls.push({ type: 'Button', name: 'Refresh', rect: [400, 0, 100, 40], unseen: true })
    const t = await beside(windows)
    await t.access.click({ x: 25, y: 10 })
    const quiet = await t.access.click({ x: 225, y: 10 })
    expect(quiet.text).toMatch(/Clicked "Refresh" in Notes\. Nothing was seen to change/)
    await t.access.click({ x: 25, y: 10 })
    expect(t.computer.actions).toEqual([
      'click-direct 50,20',
      'click-direct 450,20',
      'click-direct 50,20'
    ])
    expect(t.computer.front).toBe(MAIL)
  })
})

describe('what never gets input (decisions §90.14, §89.4)', () => {
  it("clicks the task's window under a window that isn't approved, never that window", async () => {
    // Mail lies over the whole of Notes.
    const windows = desk()
    windows.sort((a, b) => (a.hwnd === MAIL ? -1 : b.hwnd === MAIL ? 1 : 0))
    windows.find((w) => w.hwnd === MAIL)!.rect = [0, 0, 800, 600]
    const t = await beside(windows)
    await t.access.click({ x: 25, y: 10 })
    await t.access.scroll({ x: 100, y: 100 }, 'down', 3)
    expect(t.computer.actions).toEqual(['click-direct 50,20', 'scroll-direct 200,200'])
    expect(reached(t.computer)).toEqual([NOTES])
    // No card about Mail: it was never the task's to ask about.
    expect(t.asked).toHaveLength(1)
  })

  it('never reaches a terminal: not under a point, not in front, not after a yes', async () => {
    // A terminal lies over part of Notes, and the user is typing in it.
    const windows = desk({})
    windows.sort((a, b) => (a.hwnd === TERMINAL ? -1 : b.hwnd === TERMINAL ? 1 : 0))
    windows.find((w) => w.hwnd === TERMINAL)!.rect = [0, 0, 400, 300]
    const t = await beside(windows)
    t.computer.user('click', TERMINAL)
    t.computer.user('key', TERMINAL)
    // Posted to Notes underneath; this Notes ignores it.
    await t.access.click({ x: 25, y: 10 })
    // The real mouse now: the user is asked, and says yes. Notes comes over the terminal.
    t.answers.push(true)
    await t.access.click({ x: 25, y: 10 })
    expect(t.asked[1]).toMatch(/you are using Windows PowerShell/)
    t.answers.push(true)
    t.computer.user('click', TERMINAL)
    await t.access.type('dir')
    expect(t.computer.actions).toEqual(['click-direct 50,20 (ignored)', 'click 50,20', 'type dir'])
    expect(reached(t.computer)).toEqual([NOTES])
    expect(t.computer.landed.filter((l) => l.by === 'titan' && l.hwnd === TERMINAL)).toEqual([])
  })

  it("doesn't push aside a terminal that came to the front by itself, or a window running as administrator", async () => {
    const t = await beside()
    t.computer.front = TERMINAL
    t.computer.usedByUser = undefined
    expect(await refused(t.access.key('ctrl+s'))).toMatch(
      /Windows PowerShell" is in front, and Titan117 never uses it or pushes it aside/
    )
    t.computer.windows.push({
      hwnd: 7,
      title: 'Installer',
      path: 'C:\\Apps\\setup.exe',
      product: 'Setup',
      elevated: true,
      rect: [3000, 0, 10, 10],
      controls: []
    })
    t.computer.user('click', 7)
    expect(await refused(t.access.key('ctrl+s'))).toMatch(/runs as administrator/)
    expect(t.computer.actions).toEqual([])
    expect(t.asked).toHaveLength(1)
  })

  it('keeps the levels: a view-only app is looked at, never clicked, and a terminal is never approved', async () => {
    const computer = fakeComputer(desk())
    computer.background = true
    const t = task(computer)
    expect(await refused(t.access.plan('Run a command', ['PowerShell']))).toMatch(/never used/)
    t.answers.push(true)
    await t.access.plan('Read the page', ['Chrome'])
    computer.user('click', MAIL)
    expect(await refused(t.access.click({ x: 10, y: 10 }))).toMatch(/Google Chrome is view only/)
    expect(await refused(t.access.type('hello'))).toMatch(/view only/)
    expect(computer.landed.filter((l) => l.by === 'titan')).toEqual([])
  })

  it('never types into a password field behind another window', async () => {
    const t = await beside()
    const notes = t.computer.windows.find((w) => w.hwnd === NOTES)!
    t.computer.focused = notes.controls.find((c) => c.password)!
    expect(await refused(t.access.type('hunter2'))).toMatch(/password field/)
    expect(t.computer.actions).toEqual([])
  })
})

describe('the rules that ask are the same behind another window (decisions §91.3)', () => {
  it('asks before a control that deletes, and posts nothing after a no', async () => {
    const t = await beside()
    t.answers.push(false)
    expect(await refused(t.access.click({ x: 75, y: 10 }))).toMatch(/didn't approve "Delete note"/)
    expect(t.computer.actions).toEqual([])
  })

  it('judges a key as if a button could have the focus when it cannot tell what does', async () => {
    const t = await beside()
    // Nothing is known of the focus in a window that isn't in front: Delete asks, as it
    // does outside a text field, and Enter asks because a button here deletes.
    t.computer.focused = null
    t.answers.push(false)
    expect(await refused(t.access.key('delete'))).toMatch(/didn't approve that key/)
    expect(t.asked[1]).toMatch(/Press delete in Notes\? This always asks/)
    t.answers.push(false)
    expect(await refused(t.access.key('enter'))).toMatch(/didn't approve that key/)
    expect(t.asked[2]).toMatch(/It may press "Delete note"/)
    expect(t.computer.actions).toEqual([])
  })
})

describe('in a running task (decisions §90.14)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  it("works in the task's window while the user works in another, with the plan card as the one approval", async () => {
    const computer = fakeComputer(desk())
    computer.background = true
    const model = scripted([
      {
        toolCalls: [{ name: 'computer_plan', input: { plan: 'Write the note', apps: ['Notes'] } }]
      },
      { toolCalls: [{ name: 'computer_open_app', input: { app: 'Notes' } }] },
      { toolCalls: [{ name: 'computer_click', input: { x: 100, y: 100 } }] },
      { toolCalls: [{ name: 'computer_type', input: { text: 'hello' } }] },
      { toolCalls: [{ name: 'computer_key', input: { keys: 'enter' } }] },
      { text: 'Done.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Write my note',
      model: MODEL
    })
    const taskId = body.task.id as string
    const pending = (): ReturnType<TestEngine['parts']['store']['listApprovals']>[number] =>
      engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
    const plan = await until(pending, 10_000)
    expect(plan.summary).toContain(PLAN_WORKS_BESIDE)
    // The user says yes and goes on with their own work in Mail; the task runs meanwhile.
    computer.user('click', MAIL)
    computer.focused = computer.windows.find((w) => w.hwnd === NOTES)!.controls[0]
    await call(engine, 'POST', `/v1/approvals/${plan.id}`, { answer: 'approve' })
    computer.user('key', MAIL)
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(computer.actions).toEqual([
      'click-direct 200,200',
      'type-direct hello',
      'key-direct enter'
    ])
    expect(computer.front).toBe(MAIL)
    expect(computer.asides).toEqual([])
    expect(reached(computer)).toEqual([NOTES])
    expect(engine.parts.store.listApprovals({ taskId, status: 'pending' })).toEqual([])
  })
})
