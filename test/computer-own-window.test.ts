// The task's own window (decisions §92.2). On the first real run of "keep working in other
// apps" the owner was reading in Edge while the task also used Edge, and a click and some
// keys went to the owner's page. An app the user is using now gets a window the task opens
// itself; the user's windows of it are never touched for the rest of the task. An app with
// one window only is waited for instead.
import { describe, expect, it } from 'vitest'
import { appsInUse, IN_USE_MS, newWindowArgs } from '../src/engine/lib/computer/own-window'
import {
  OWN_WINDOW_LINE,
  WAITS_FOR_YOU_LINE,
  type ComputerAccess
} from '../src/engine/lib/computer/service'
import { PermissionError } from '../src/engine/lib/folders'
import { fakeComputer, type FakeComputer, type FakeWindow } from './fakes'

const EDGE = 1
const NOTEPAD = 2
const NOTES = 3
const MAIL = 4
const BANK = 5
const TITAN = 9
/** The first window the task opens itself, as the fake helper numbers them. */
const OWN = 1001

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'

function desk(): FakeWindow[] {
  return [
    {
      hwnd: EDGE,
      title: 'News - Microsoft Edge',
      path: EDGE_PATH,
      product: 'Microsoft Edge',
      rect: [0, 0, 800, 600],
      direct: true,
      controls: [
        { type: 'Edit', name: 'Address and search bar', rect: [100, 0, 500, 40] },
        { type: 'Hyperlink', name: 'Read more', rect: [0, 200, 200, 40] }
      ]
    },
    {
      hwnd: NOTEPAD,
      title: 'Untitled - Notepad',
      path: 'C:\\Windows\\notepad.exe',
      product: 'Notepad',
      rect: [0, 0, 800, 600],
      controls: [{ type: 'Document', name: 'Text editor', rect: [0, 40, 800, 560] }]
    },
    {
      hwnd: NOTES,
      title: 'Notes',
      path: 'C:\\Apps\\Notes\\notes.exe',
      product: 'Notes',
      rect: [800, 0, 800, 600],
      direct: true,
      controls: [{ type: 'Edit', name: 'Text', rect: [800, 100, 800, 400] }]
    },
    {
      hwnd: MAIL,
      title: 'Inbox - Mail',
      path: 'C:\\Apps\\Mail\\mail.exe',
      product: 'Mail',
      rect: [1600, 0, 800, 600],
      controls: [{ type: 'Button', name: 'Send', rect: [1600, 0, 100, 40] }]
    },
    {
      hwnd: BANK,
      title: 'My Bank',
      path: 'C:\\Apps\\MyBank\\client.exe',
      product: 'MyBank Online Banking',
      rect: [1600, 600, 800, 600],
      controls: []
    },
    {
      hwnd: TITAN,
      title: 'Titan117',
      path: 'C:\\Program Files\\Titan117\\Titan117.exe',
      product: 'Titan117',
      own: true,
      rect: [2500, 0, 200, 200],
      controls: []
    }
  ]
}

interface Bench {
  computer: FakeComputer
  access: ComputerAccess
  answers: (boolean | 'bar')[]
  asked: string[]
  kinds: (string | undefined)[]
  logged: string[]
}

function bench(
  usage: FakeComputer['usage'],
  said: string[] = ['Open example.com in Edge'],
  setup: (computer: FakeComputer) => void = () => undefined
): Bench {
  const computer = fakeComputer(desk())
  computer.background = true
  computer.ownWindows = true
  computer.usage = usage
  setup(computer)
  const answers: (boolean | 'bar')[] = []
  const asked: string[] = []
  const kinds: (string | undefined)[] = []
  const logged: string[] = []
  const access = computer.host.forTask(
    't1',
    async (summary, elsewhere, _picture, kind) => {
      asked.push(summary)
      kinds.push(kind)
      const answer = answers.shift() ?? false
      if (answer === 'bar') return elsewhere!
      return answer
    },
    { said: () => said, log: (line) => void logged.push(line) }
  )
  return { computer, access, answers, asked, kinds, logged }
}

/** The user reads in Edge, which is in front, and a task that uses Edge is approved. */
async function readingInEdge(): Promise<Bench> {
  const t = bench([{ hwnd: EDGE, front: true, ago: 2_000 }])
  t.answers.push(true)
  await t.access.plan('Open example.com in Edge', ['Edge'])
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

/** The windows Titan's own input went to. */
const reached = (computer: FakeComputer): number[] => [
  ...new Set(computer.landed.filter((l) => l.by === 'titan').map((l) => l.hwnd))
]

describe("an app the user is using gets a window of the task's own (decisions §92.2)", () => {
  it('opens a new browser window and says so on the plan card', async () => {
    const t = await readingInEdge()
    expect(t.asked[0]).toContain(OWN_WINDOW_LINE)
    expect(t.asked).toHaveLength(1)
    expect(t.computer.opened).toEqual([{ path: EDGE_PATH, args: ['--new-window'] }])
    // The user's window is theirs, the new one the task's.
    expect([...t.computer.theirs]).toEqual([EDGE])
    expect(t.computer.taskWindow).toBe(OWN)
    expect(t.logged.join('\n')).toMatch(
      /You are using Microsoft Edge, so Titan opened a window of its own/
    )
  })

  it('shares the app only after the yes: a refused plan opens nothing', async () => {
    const t = bench([{ hwnd: EDGE, front: true }])
    t.answers.push(false)
    await refused(t.access.plan('Open example.com in Edge', ['Edge']))
    expect(t.computer.opened).toEqual([])
    expect(t.computer.commands).not.toContain('own-window')
  })

  it("sends no input to the user's window, whatever the step", async () => {
    const t = await readingInEdge()
    // The user goes on reading in their own window, which lies over the task's.
    t.computer.user('click', EDGE)
    await t.access.look()
    await t.access.click({ x: 50, y: 110 })
    await t.access.click({ control: 2 })
    await t.access.type('example.com', { control: 1 })
    await t.access.type('hello')
    await t.access.key('enter')
    await t.access.scroll({ x: 100, y: 200 }, 'down', 3)
    await t.access.scroll({ front: true }, 'down', 3)
    await t.access.drag({ x: 10, y: 110 }, { x: 60, y: 120 })
    expect(t.computer.landed.filter((l) => l.by === 'titan').length).toBeGreaterThan(5)
    expect(reached(t.computer)).toEqual([OWN])
    // Their window stayed in front all along, and nothing was asked of them.
    expect(t.computer.front).toBe(EDGE)
    expect(t.asked).toHaveLength(1)
  })

  it("asks before the real keyboard is used while the user is in their own window, and then uses the task's", async () => {
    const t = await readingInEdge()
    t.computer.user('click', EDGE)
    // A shortcut is never sent as a message: it needs the real keyboard, and so the front.
    t.answers.push(true)
    const done = await t.access.key('ctrl+t')
    expect(t.asked[1]).toMatch(/Titan needs the mouse and keyboard.*you are using Microsoft Edge/)
    expect(done).toMatch(/Pressed ctrl\+t in Microsoft Edge/)
    expect(reached(t.computer)).toEqual([OWN])
    expect(t.computer.front).toBe(OWN)
  })

  it('stops when the user keeps the keyboard, and their window got nothing', async () => {
    const t = await readingInEdge()
    t.computer.user('click', EDGE)
    t.answers.push(false)
    expect(await refused(t.access.key('ctrl+t'))).toMatch(/chose not to hand over/)
    expect(reached(t.computer)).toEqual([])
    expect(t.computer.stopped).toEqual(['t1'])
  })

  it("never shows or reads the user's window", async () => {
    const t = await readingInEdge()
    const seen = await t.access.look()
    expect(seen.note).toContain('Window: New window - News - Microsoft Edge')
    // Asked for by name, the task's own window answers, not the user's.
    const list = await t.access.controls('Edge')
    expect(list).toContain('Window: New window - News - Microsoft Edge')
    const done = await t.access.open('Edge')
    expect(done).toMatch(/Microsoft Edge is ready/)
    expect(t.computer.taskWindow).toBe(OWN)
  })

  it("pauses only for the user's input into the task's own window, not into theirs", async () => {
    const t = await readingInEdge()
    t.computer.user('click', EDGE)
    t.computer.user('key', EDGE)
    await t.access.type('hello')
    expect(t.asked).toHaveLength(1)
    // Their click in the window the task opened is taking over (decisions §90.10).
    t.computer.user('click', OWN)
    t.answers.push(true)
    await t.access.type('again')
    expect(t.asked[1]).toMatch(/^Paused: you took over/)
  })

  it('opens another window of its own when the first was closed', async () => {
    const t = await readingInEdge()
    t.computer.windows.splice(
      t.computer.windows.findIndex((w) => w.hwnd === OWN),
      1
    )
    const done = await t.access.open('Edge')
    expect(done).toBe('Opened a new window of Microsoft Edge for this task')
    expect(t.computer.opened).toHaveLength(2)
    expect([...t.computer.theirs]).toEqual([EDGE])
    expect(t.computer.taskWindow).toBe(OWN + 1)
  })

  it("gives the user's windows back when the task ends", async () => {
    const t = await readingInEdge()
    await t.computer.host.release('t1')
    expect(t.computer.theirs.size).toBe(0)
    expect(t.computer.shared.size).toBe(0)
  })
})

describe('a window the task opened counts as on the plan (decisions §92.2)', () => {
  it('is used without another card', async () => {
    const t = await readingInEdge()
    await t.access.look()
    await t.access.click({ control: 2 })
    await t.access.type('example.com', { control: 1 })
    expect(t.asked).toHaveLength(1)
    expect(t.computer.actions).toContain('press Read more')
  })

  it('still asks for an app that is neither on the plan nor named, and then opens its own window there too', async () => {
    const t = bench([
      { hwnd: EDGE, front: true },
      { hwnd: NOTEPAD, ago: 5_000 }
    ])
    t.answers.push(true)
    await t.access.plan('Open example.com in Edge', ['Edge'])
    t.answers.push(true)
    await t.access.open('Notepad')
    expect(t.asked[1]).toMatch(
      /Let Titan also use Notepad in this task\? Notepad wasn't on the plan/
    )
    expect(t.computer.opened.map((o) => o.path)).toEqual([EDGE_PATH, 'C:\\Windows\\notepad.exe'])
    expect([...t.computer.theirs].sort()).toEqual([EDGE, NOTEPAD])
  })

  it('opens nothing for an unplanned app the user refuses', async () => {
    const t = bench([
      { hwnd: EDGE, front: true },
      { hwnd: NOTEPAD, ago: 5_000 }
    ])
    t.answers.push(true)
    await t.access.plan('Open example.com in Edge', ['Edge'])
    t.answers.push(false)
    expect(await refused(t.access.open('Notepad'))).toMatch(/You didn't allow Notepad/)
    expect(t.computer.opened).toHaveLength(1)
    expect(t.computer.policy.has('c:\\windows\\notepad.exe')).toBe(false)
  })

  it('keeps a Never app never, in use or not', async () => {
    const t = bench([{ hwnd: EDGE, front: true }], ['Use Edge'], (computer) => {
      computer.settings.never = [{ path: EDGE_PATH, signer: '', name: 'Microsoft Edge' }]
    })
    expect(await refused(t.access.plan('Open example.com in Edge', ['Edge']))).toMatch(
      /never used by Titan117/
    )
    expect(t.computer.opened).toEqual([])
  })
})

describe('an app with one window only (decisions §92.2)', () => {
  /** Notes can't open a second window, and the user is typing in it. */
  async function typingInNotes(answer: boolean): Promise<Bench> {
    const t = bench([{ hwnd: NOTES, front: true, ago: 500 }], ['Write a note in Notes'])
    t.answers.push(true, answer)
    return t
  }

  it('pauses with the card, and goes on in it when the user says so', async () => {
    const t = await typingInNotes(true)
    await t.access.plan('Write a note', ['Notes'])
    expect(t.asked[0]).toContain(WAITS_FOR_YOU_LINE)
    expect(t.asked[1]).toBe("I need Notes, which you're using. Go on when you're done.")
    expect(t.kinds[1]).toBe('wait')
    expect(t.computer.opened).toEqual([])
    // Done with it: it is used as an app nobody was using.
    expect(t.computer.theirs.size).toBe(0)
    await t.access.look()
    await t.access.type('hello', { control: 1 })
    expect(reached(t.computer)).toEqual([])
    expect(t.computer.actions).toContain('fill Text hello')
  })

  it("never takes the user's window while the card waits, and stops on Stop", async () => {
    const t = await typingInNotes(false)
    const why = await refused(t.access.plan('Write a note', ['Notes']))
    expect(why).toMatch(/chose to stop instead of handing it over/)
    expect(t.computer.stopped).toEqual(['t1'])
    // Their window was theirs the whole time the card was up, and still is.
    expect([...t.computer.theirs]).toEqual([NOTES])
    expect(await refused(t.access.type('hello'))).toMatch(/The user stopped this/)
    expect(reached(t.computer)).toEqual([])
  })

  it('is what an app becomes that opened no new window after all', async () => {
    const t = bench([{ hwnd: EDGE, front: true }], undefined, (computer) => {
      computer.noNewWindow = true
    })
    t.answers.push(true, true)
    await t.access.plan('Open example.com in Edge', ['Edge'])
    expect(t.computer.opened).toHaveLength(1)
    expect(t.asked[1]).toBe("I need Microsoft Edge, which you're using. Go on when you're done.")
    expect(t.computer.theirs.size).toBe(0)
  })
})

describe('which apps count as in use (decisions §92.2)', () => {
  it('counts the last 60 seconds, and not a second more', async () => {
    const within = bench([{ hwnd: EDGE, ago: IN_USE_MS - 1_000 }])
    within.answers.push(true)
    await within.access.plan('Open example.com in Edge', ['Edge'])
    expect(within.asked[0]).toContain(OWN_WINDOW_LINE)
    expect(within.computer.opened).toHaveLength(1)

    const after = bench([{ hwnd: EDGE, ago: IN_USE_MS + 1_000 }])
    after.answers.push(true)
    await after.access.plan('Open example.com in Edge', ['Edge'])
    expect(after.asked[0]).not.toContain(OWN_WINDOW_LINE)
    expect(after.computer.opened).toEqual([])
    expect(after.computer.commands).not.toContain('own-window')
  })

  it('uses an app nobody is using as before', async () => {
    const t = bench([{ hwnd: MAIL, front: true, ago: 100 }])
    t.answers.push(true)
    await t.access.plan('Open example.com in Edge', ['Edge'])
    expect(t.computer.opened).toEqual([])
    await t.access.open('Edge')
    await t.access.look()
    await t.access.click({ control: 2 })
    expect(t.computer.taskWindow).toBe(EDGE)
    expect(t.computer.actions).toContain('press Read more')
  })

  it('leaves a view-only app as it is: it is only looked at', async () => {
    const t = bench([{ hwnd: BANK, front: true }], ['Look at my bank'])
    t.answers.push(true)
    await t.access.plan('Read the balance', ['MyBank'])
    expect(t.asked[0]).not.toContain(OWN_WINDOW_LINE)
    expect(t.asked[0]).not.toContain(WAITS_FOR_YOU_LINE)
    expect(t.computer.commands).not.toContain('own-window')
  })

  it('is as before with a helper that cannot tell the windows apart', async () => {
    const t = bench([{ hwnd: EDGE, front: true }], undefined, (computer) => {
      computer.ownWindows = false
    })
    t.answers.push(true)
    await t.access.plan('Open example.com in Edge', ['Edge'])
    expect(t.computer.commands).not.toContain('in-use')
    expect(t.computer.opened).toEqual([])
  })

  it('reads the rule from what the helper saw', () => {
    const w = (more: object): { hwnd: number; path: string; front: boolean } =>
      ({ hwnd: 1, path: 'C:\\A\\a.exe', front: false, ...more }) as never
    expect([...appsInUse([w({ front: true })])]).toEqual(['c:\\a\\a.exe'])
    expect([...appsInUse([w({ ago: 0 })])]).toEqual(['c:\\a\\a.exe'])
    expect([...appsInUse([w({ ago: IN_USE_MS })])]).toEqual(['c:\\a\\a.exe'])
    expect([...appsInUse([w({ ago: IN_USE_MS + 1 })])]).toEqual([])
    expect([...appsInUse([w({})])]).toEqual([])
    expect([...appsInUse([w({ ago: -1 })])]).toEqual([])
    expect([...appsInUse([w({ path: '', front: true })])]).toEqual([])
  })

  it('knows how each kind of app is asked for a new window', () => {
    const facts = (path: string, original = ''): Parameters<typeof newWindowArgs>[0] => ({
      path,
      original,
      product: '',
      signer: ''
    })
    expect(newWindowArgs(facts(EDGE_PATH))).toEqual(['--new-window'])
    expect(newWindowArgs(facts('C:\\x\\chrome.exe'))).toEqual(['--new-window'])
    // By the name its maker built it under, whatever the file is called now.
    expect(newWindowArgs(facts('C:\\x\\renamed.exe', 'msedge.exe'))).toEqual(['--new-window'])
    expect(newWindowArgs(facts('C:\\x\\firefox.exe'))).toEqual(['--new-window', 'about:blank'])
    expect(newWindowArgs(facts('C:\\x\\WINWORD.EXE'))).toEqual(['/w'])
    expect(newWindowArgs(facts('C:\\x\\EXCEL.EXE'))).toEqual(['/x'])
    expect(newWindowArgs(facts('C:\\x\\POWERPNT.EXE'))).toEqual(['/B'])
    expect(newWindowArgs(facts('C:\\Windows\\notepad.exe'))).toEqual([])
    expect(newWindowArgs(facts('C:\\Windows\\explorer.exe'))).toEqual([])
    expect(newWindowArgs(facts('C:\\Apps\\Notes\\notes.exe'))).toBeNull()
  })
})
