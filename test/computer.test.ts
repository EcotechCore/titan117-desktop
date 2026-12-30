// Computer use on the desktop (features 8.8, 8.9; decisions §89): app levels,
// the plan card, what asks and what never happens, taking over, and how a
// screenshot reaches each kind of model.
import { afterEach, describe, expect, it } from 'vitest'
import type { ChatMessage, PictureRef } from '../src/shared/protocol'
import { toAnthropic } from '../src/engine/lib/anthropic'
import {
  builtInLevel,
  canRaise,
  levelFor,
  NO_SETTINGS,
  readSettings,
  type AppChoice,
  type AppFacts
} from '../src/engine/lib/computer/levels'
import {
  checkChange,
  ComputerSettingsError,
  createComputerSettings
} from '../src/engine/lib/computer/settings'
import { normalKeys, type ComputerAccess } from '../src/engine/lib/computer/service'
import { startProblem } from '../src/engine/lib/computer/helper'
import { PermissionError } from '../src/engine/lib/folders'
import { toHistory } from '../src/engine/lib/llama'
import { toWire } from '../src/engine/lib/openrouter'
import { latestPictures } from '../src/engine/lib/pictures'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

const app = (path: string, product = '', original = ''): AppFacts => ({
  path,
  product,
  original,
  signer: ''
})

describe('app levels', () => {
  it('gives each kind of app its level', () => {
    expect(builtInLevel(app('C:\\Office\\EXCEL.EXE', 'Microsoft Excel'))).toBe('full')
    expect(builtInLevel(app('C:\\x\\chrome.exe'))).toBe('view')
    expect(builtInLevel(app('C:\\x\\msedge.exe'))).toBe('view')
    expect(builtInLevel(app('C:\\x\\client.exe', 'MyBank Online Banking'))).toBe('view')
    expect(builtInLevel(app('C:\\x\\terminal64.exe', 'MetaTrader 5'))).toBe('view')
    expect(builtInLevel(app('C:\\x\\Code.exe'))).toBe('click')
    expect(builtInLevel(app('C:\\Windows\\System32\\cmd.exe'))).toBe('never')
    expect(builtInLevel(app('C:\\x\\WindowsTerminal.exe'))).toBe('never')
    expect(builtInLevel(app('C:\\Windows\\regedit.exe'))).toBe('never')
    expect(builtInLevel(app('C:\\x\\1Password.exe'))).toBe('never')
    expect(builtInLevel(app(''))).toBe('never')
  })

  it('knows a renamed terminal by the name it was built under', () => {
    expect(builtInLevel(app('C:\\Temp\\notes.exe', '', 'PowerShell.EXE'))).toBe('never')
    expect(builtInLevel(app('C:\\Temp\\notes.exe', '', 'Cmd.Exe.MUI'))).toBe('never')
  })

  it('lets the user raise a view-only app and add to never, and nothing else', () => {
    const chrome = app('C:\\x\\chrome.exe')
    const cmd = app('C:\\Windows\\System32\\cmd.exe')
    const code = app('C:\\x\\Code.exe')
    const excel = app('C:\\Office\\EXCEL.EXE')
    const choice = (path: string): AppChoice => ({ path, signer: '', name: '' })
    const raised = {
      raised: [choice(chrome.path.toUpperCase()), choice(cmd.path), choice(code.path)],
      never: [choice(excel.path)],
      taskLimitUsd: 1,
      model: null
    }
    expect(levelFor(chrome, NO_SETTINGS)).toBe('view')
    expect(levelFor(chrome, raised)).toBe('full')
    // A never-app can't be raised; a click-only app stays click only.
    expect(levelFor(cmd, raised)).toBe('never')
    expect(levelFor(code, raised)).toBe('click')
    expect(levelFor(excel, raised)).toBe('never')
    expect(canRaise(chrome)).toBe(true)
    expect(canRaise(cmd)).toBe(false)
    expect(canRaise(excel)).toBe(false)
    // Titan117's own programs are never used, whatever the settings say.
    expect(levelFor(excel, NO_SETTINGS, [excel.path.toLowerCase()])).toBe('never')
  })

  it('knows a password manager and a trading app by who signed them', () => {
    const signed = (path: string, signer: string): AppFacts => ({ ...app(path), signer })
    // Renamed, with no version information left: the signature still says what it is.
    expect(builtInLevel(signed('C:\\Temp\\notes.exe', 'AgileBits Inc.'))).toBe('never')
    expect(builtInLevel(signed('C:\\Temp\\tool.exe', 'Bitwarden Inc.'))).toBe('never')
    expect(builtInLevel(signed('C:\\Temp\\app.exe', 'MetaQuotes Ltd'))).toBe('view')
    expect(builtInLevel(signed('C:\\Temp\\app.exe', 'Microsoft Corporation'))).toBe('full')
  })

  it('keeps a raise only while the same publisher signs the program', () => {
    const chrome: AppFacts = { ...app('C:\\x\\chrome.exe'), signer: 'Google LLC' }
    const settings = {
      ...NO_SETTINGS,
      raised: [{ path: chrome.path, signer: 'Google LLC', name: 'Google Chrome' }]
    }
    expect(levelFor(chrome, settings)).toBe('full')
    // Another program put in its place, unsigned or signed by someone else, is view only again.
    expect(levelFor({ ...chrome, signer: '' }, settings)).toBe('view')
    expect(levelFor({ ...chrome, signer: 'Someone Else Ltd' }, settings)).toBe('view')
  })

  it('reads settings an older build saved', () => {
    expect(readSettings(null)).toEqual(NO_SETTINGS)
    expect(readSettings({ raised: ['C:\\x\\chrome.exe'], never: [7, { path: '' }] })).toEqual({
      raised: [{ path: 'C:\\x\\chrome.exe', signer: '', name: '' }],
      never: [],
      taskLimitUsd: 1,
      model: null,
      lines: 'auto',
      goOn: false,
      overlay: 'tasks',
      pointer: 'standard',
      checks: 'auto'
    })
    expect(readSettings({ taskLimitUsd: -3 }).taskLimitUsd).toBe(1)
    expect(readSettings({ taskLimitUsd: 2.5 }).taskLimitUsd).toBe(2.5)
  })

  it('reads shortcuts the same however they are written', () => {
    expect(normalKeys('Ctrl + Enter')).toBe('ctrl+enter')
    expect(normalKeys('shift+control+S')).toBe('ctrl+shift+s')
    expect(normalKeys('Return')).toBe('enter')
    // The names Claude's computer toolset writes.
    expect(normalKeys('Page_Down')).toBe('pagedown')
    expect(normalKeys('ctrl+BackSpace')).toBe('ctrl+backspace')
    expect(normalKeys('KP_Enter')).toBe('enter')
  })
})

/** A task's access where every card is answered from a queue; an empty queue says no. */
function task(
  computer: FakeComputer,
  id = 't1'
): { access: ComputerAccess; answers: boolean[]; asked: string[] } {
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

describe('a computer-use task', () => {
  it('shows the plan with each app and its level, then hides the rest and shows the bar', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    const approved = await t.access.plan('Copy the note into a mail', ['Notes', 'Chrome'])
    expect(approved).toHaveLength(2)
    expect(t.asked[0]).toContain('Copy the note into a mail')
    expect(t.asked[0]).toContain('Notes: full')
    expect(t.asked[0]).toContain('Google Chrome: view only')
    expect(computer.commands.slice(-5)).toEqual(['policy', 'hide', 'bar', 'watch', 'frames'])
  })

  it('does nothing before a plan, and nothing when the plan is refused', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    expect(await refused(t.access.click({ x: 25, y: 10 }))).toMatch(/computer_plan/)
    expect(await refused(t.access.plan('Anything', ['Notes']))).toMatch(/didn't approve/)
    expect(await refused(t.access.screenshot())).toMatch(/computer_plan/)
    expect(computer.actions).toEqual([])
    expect(computer.commands).not.toContain('hide')
  })

  it('refuses a plan with a terminal, a password manager, an elevated or an unopened app', async () => {
    const windows = someWindows()
    windows.push({
      hwnd: 7,
      title: 'Installer',
      path: 'C:\\Apps\\setup.exe',
      product: 'Setup',
      elevated: true,
      rect: [0, 0, 10, 10],
      controls: []
    })
    const computer = fakeComputer(windows)
    const t = task(computer)
    expect(await refused(t.access.plan('x', ['PowerShell']))).toMatch(/never used/)
    expect(await refused(t.access.plan('x', ['Setup']))).toMatch(/isn't open/)
    expect(await refused(t.access.plan('x', ['Excel']))).toMatch(/isn't open/)
    expect(t.asked).toEqual([])
    expect((await t.access.apps()).map((a) => a.name)).not.toContain('Setup')
  })

  it('lets one task use the desktop at a time, and frees it when the task ends', async () => {
    const computer = fakeComputer(someWindows())
    const first = task(computer, 't1')
    const second = task(computer, 't2')
    first.answers.push(true)
    await first.access.plan('First', ['Notes'])
    expect(await refused(second.access.plan('Second', ['Notes']))).toMatch(/Another task/)
    expect(await refused(second.access.click({ x: 25, y: 10 }))).toMatch(/Another task/)
    await computer.host.release('t1')
    expect(computer.commands.slice(-4)).toEqual(['watch', 'bar', 'restore', 'policy'])
    second.answers.push(true)
    await second.access.plan('Second', ['Notes'])
    // The first task's approval ended with its run.
    expect(await refused(first.access.click({ x: 25, y: 10 }))).toMatch(/Another task/)
  })

  it('asks before using an app that was not on the plan, then keeps it for the task', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Write a note\nSend it to Ana by mail', ['Notes'])
    // The To field in Mail: the app asks first; yes, and the click goes through.
    t.answers.push(true)
    await t.access.click({ x: 450, y: 60 })
    expect(t.asked[1]).toMatch(/also use Mail/)
    expect(computer.actions).toEqual(['click 900,120'])
    // Now Mail is one of the task's apps. Its Send is covered by the plan's yes, since the
    // plan says to send (decisions §91.4); a button that deletes still asks.
    await t.access.click({ x: 425, y: 10 })
    expect(computer.actions).toEqual(['click 900,120', 'click 850,20'])
    expect(await refused(t.access.click({ x: 75, y: 10 }))).toMatch(/didn't approve "Delete note"/)
    expect(t.asked[2]).toMatch(/final step/)
    expect(computer.actions).toHaveLength(2)
  })

  it('asks every time for a final step: one yes is not the next', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true, true)
    await t.access.plan('Tidy up', ['Notes'])
    await t.access.click({ control: 0 }).catch(() => undefined)
    await t.access.controls('Notes')
    await t.access.click({ control: 3 })
    expect(computer.actions).toHaveLength(1)
    expect(await refused(t.access.click({ control: 3 }))).toMatch(/Delete note/)
    expect(computer.actions).toHaveLength(1)
  })

  it('pauses when the user takes over, and stops for good on Esc twice', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Write a note', ['Notes'])
    computer.emit({ event: 'took-over', why: 'mouse' })
    // "You took over. Continue?": no means stop.
    t.answers.push(true)
    await t.access.click({ x: 25, y: 10 })
    expect(t.asked[1]).toMatch(/took over/)
    // The watch is off while the card waits for the user's own click, then on again.
    expect(computer.commands.filter((c) => c === 'watch').length).toBeGreaterThanOrEqual(3)
    computer.emit({ event: 'took-over', why: 'keyboard' })
    expect(await refused(t.access.type('hello'))).toMatch(/chose not to continue/)
    expect(await refused(t.access.click({ x: 25, y: 10 }))).toMatch(/stopped/)

    const other = fakeComputer(someWindows())
    const u = task(other)
    u.answers.push(true)
    await u.access.plan('Write a note', ['Notes'])
    other.emit({ event: 'stop', why: 'esc' })
    expect(other.stopped).toEqual(['t1'])
    expect(await refused(u.access.click({ x: 25, y: 10 }))).toMatch(/stopped/)
    expect(other.actions).toEqual([])
  })

  it('goes on when the user presses Continue on the paused bar, with no card', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Write a note', ['Notes'])
    computer.emit({ event: 'took-over', why: 'mouse' })
    computer.emit({ event: 'continue', why: 'button' })
    await t.access.click({ x: 25, y: 10 })
    expect(t.asked).toHaveLength(1)
    expect(computer.actions).toEqual(['click 50,20'])
  })

  it('lets the paused bar answer the card that is waiting in the window', async () => {
    const computer = fakeComputer(someWindows())
    const asked: string[] = []
    // A card nobody answers in the window: only the bar can settle it.
    const access = computer.host.forTask('t1', (summary, elsewhere) => {
      asked.push(summary)
      return asked.length === 1
        ? Promise.resolve(true)
        : (elsewhere ?? new Promise(() => undefined))
    })
    await access.plan('Write a note', ['Notes'])
    computer.emit({ event: 'took-over', why: 'mouse' })
    const click = access.click({ x: 25, y: 10 })
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(computer.actions).toEqual([])
    computer.emit({ event: 'continue', why: 'button' })
    await click
    expect(computer.actions).toEqual(['click 50,20'])

    // Stop on the bar, or Esc twice, while the card waits: the task ends and nothing is clicked.
    computer.emit({ event: 'took-over', why: 'keyboard' })
    const next = access.click({ x: 25, y: 10 })
    await new Promise((resolve) => setTimeout(resolve, 10))
    computer.emit({ event: 'stop', why: 'esc' })
    expect(await refused(next)).toMatch(/chose not to continue|stopped/)
    expect(computer.stopped).toContain('t1')
    expect(computer.actions).toEqual(['click 50,20'])
  })

  it('types in a full app only, one line at a time', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Write a note', ['Notes'])
    computer.focused = computer.windows[0].controls[0]
    await t.access.type('Dear Ana,')
    await t.access.key('enter')
    expect(computer.actions).toEqual(['type Dear Ana,', 'key enter'])
    expect(await refused(t.access.type('one\ntwo'))).toMatch(/one line/)
    // Delete outside a text field asks: deleting always does (decisions §91.3). Printing
    // is neither paying, ordering nor deleting, so it goes through after the plan's yes.
    computer.focused = null
    expect(await refused(t.access.key('delete'))).toMatch(/didn't approve/)
    expect(await refused(t.access.key('shift+delete'))).toMatch(/didn't approve/)
    await t.access.key('ctrl+p')
    expect(computer.actions).toEqual(['type Dear Ana,', 'key enter', 'key ctrl+p'])
  })

  it("uses what the user set: a raised browser is full, a never-app can't be planned", async () => {
    const computer = fakeComputer(someWindows())
    computer.settings = {
      raised: [
        {
          path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          signer: '',
          name: 'Google Chrome'
        }
      ],
      never: [{ path: 'C:\\Apps\\Notes\\notes.exe', signer: '', name: 'Notes' }],
      taskLimitUsd: 1
    }
    const t = task(computer)
    expect(await refused(t.access.plan('x', ['Notes']))).toMatch(/never used/)
    t.answers.push(true)
    await t.access.plan('Reload the page', ['Chrome'])
    await t.access.click({ x: 825, y: 10 })
    expect(computer.actions).toEqual(['click 1650,20'])
  })
})

describe('a screenshot on its way to a model', () => {
  const ref = (id: string): PictureRef => ({ id, mime: 'image/jpeg', width: 1370, height: 770 })
  const shot = (n: number): ChatMessage[] => [
    {
      role: 'assistant',
      text: '',
      toolCalls: [{ id: `c${n}`, name: 'computer_screenshot', input: {} }],
      raw: {
        source: 'anthropic',
        content: [
          { type: 'thinking', thinking: 'hm', signature: 's' },
          { type: 'tool_use', id: `c${n}`, name: 'computer_screenshot', input: {} }
        ],
        prefix: 'p'
      }
    },
    {
      role: 'tool',
      callId: `c${n}`,
      name: 'computer_screenshot',
      output: 'The screen.',
      pictures: [ref(`s${n}`)]
    }
  ]
  const talk: ChatMessage[] = [
    { role: 'user', text: 'Fill in the sheet' },
    ...[1, 2, 3, 4].flatMap(shot)
  ]

  it('only the latest three are sent; older ones become a note', () => {
    expect(latestPictures(talk)).toEqual(['s4', 's3', 's2'])
  })

  it('goes to Claude inside the tool result, and thinking made under a dropped one goes too', () => {
    const bytes = { s2: 'AAAA', s3: 'BBBB', s4: 'CCCC' }
    const wire = toAnthropic(talk, 'p', bytes)
    const results = wire.filter((m) => m.role === 'user').slice(1)
    const blocks = results.map(
      (m) => (m.content as { content: { type: string; text?: string }[] }[])[0].content
    )
    expect(blocks[0].map((b) => b.type)).toEqual(['text', 'text'])
    expect(blocks[0][1].text).toMatch(/no longer included/)
    expect(blocks[3].map((b) => b.type)).toEqual(['text', 'image'])
    // The first four turns were made while a screenshot that is now a note was a picture.
    const thinking = wire
      .filter((m) => m.role === 'assistant')
      .map((m) => (m.content as { type: string }[]).some((b) => b.type === 'thinking'))
    expect(thinking).toEqual([false, false, false, false])
    // With every picture still there, nothing is dropped.
    const all = toAnthropic(talk.slice(0, 5), 'p', { s1: 'AAAA', s2: 'BBBB' })
    expect(
      all
        .filter((m) => m.role === 'assistant')
        .every((m) => (m.content as { type: string }[]).some((b) => b.type === 'thinking'))
    ).toBe(true)
  })

  it('goes to other models as a picture in a message after the tool answers', () => {
    const wire = toWire('system', talk, { s3: 'BBBB', s4: 'CCCC' })
    const last = wire[wire.length - 1]
    expect(last.role).toBe('user')
    expect((last.content as { type: string }[]).map((p) => p.type)).toEqual(['text', 'image_url'])
    // A tool answer stays text; a dropped screenshot is named in it.
    const tools = wire.filter((m) => m.role === 'tool')
    expect(tools.every((m) => typeof m.content === 'string')).toBe(true)
    expect(tools[0].content).toMatch(/no longer included/)
    expect(tools[3].content).toBe('The screen.')
  })

  it('is named, not shown, to a local model', () => {
    const history = toHistory('system', talk.slice(0, 3))
    expect(JSON.stringify(history)).toMatch(/can't see the picture/)
  })
})

describe('Settings → Computer use', () => {
  function page(windows = someWindows()): {
    computer: FakeComputer
    service: ReturnType<typeof createComputerSettings>
    saved(): unknown
  } {
    const computer = fakeComputer(windows)
    let saved: unknown = null
    const service = createComputerSettings({
      read: () => saved,
      write: (next) => {
        saved = next
        computer.settings = next
      },
      host: computer.host,
      problem: () => null
    })
    return { computer, service, saved: () => saved }
  }
  const refusedChange = async (work: Promise<unknown>): Promise<string> => {
    try {
      await work
    } catch (error) {
      expect(error).toBeInstanceOf(ComputerSettingsError)
      return (error as Error).message
    }
    throw new Error('It was not refused.')
  }
  const pathOf = (computer: FakeComputer, title: RegExp): string =>
    computer.windows.find((w) => title.test(w.title))!.path

  it('lists the open apps with our level, the level now and who signed them', async () => {
    const { service, computer } = page()
    computer.windows[2].signer = 'Google LLC'
    const view = await service.view()
    expect(view.problem).toBeNull()
    const chrome = view.apps.find((a) => /chrome/i.test(a.path))!
    expect(chrome).toMatchObject({ builtIn: 'view', level: 'view', signer: 'Google LLC' })
    expect(chrome.raiseWarning).toMatch(/won't pass Titan117's site checks/)
    // A terminal is listed as never, with nothing to raise.
    const shell = view.apps.find((a) => a.builtIn === 'never')!
    expect(shell.raiseWarning).toBeNull()
  })

  it('raises a view-only app only after its warning, and takes it back', async () => {
    const { service, computer, saved } = page()
    const chrome = pathOf(computer, /chrome/i)
    expect(
      await refusedChange(service.change({ action: 'raise', path: chrome, confirmed: false }))
    ).toMatch(/Read the warning first/)
    expect(saved()).toBeNull()
    await service.change({ action: 'raise', path: chrome, confirmed: true })
    expect(service.get().raised.map((c) => c.path)).toEqual([chrome])
    expect((await service.view()).apps.find((a) => a.path === chrome)!.level).toBe('full')
    await service.change({ action: 'lower', path: chrome })
    expect(service.get().raised).toEqual([])
  })

  it('refuses to raise a terminal, a code editor, a full app or a never-listed app', async () => {
    const { service, computer } = page()
    const raise = (title: RegExp): Promise<unknown> =>
      service.change({ action: 'raise', path: pathOf(computer, title), confirmed: true })
    expect(await refusedChange(raise(/powershell|terminal|cmd/i))).toMatch(/never used/)
    expect(await refusedChange(raise(/code/i))).toMatch(/click only/)
    expect(await refusedChange(raise(/notes/i))).toMatch(/already has full access/)
    const chrome = pathOf(computer, /chrome/i)
    await service.change({ action: 'never', path: chrome })
    expect(await refusedChange(raise(/chrome/i))).toMatch(/Never list/)
    expect(service.get().raised).toEqual([])
  })

  it('puts an app on Never, which wins over a raise, and takes it off again', async () => {
    const { service, computer } = page()
    const chrome = pathOf(computer, /chrome/i)
    const notes = pathOf(computer, /notes/i)
    await service.change({ action: 'raise', path: chrome, confirmed: true })
    await service.change({ action: 'never', path: chrome })
    await service.change({ action: 'never', path: notes })
    expect(service.get().raised).toEqual([])
    const t = task(computer)
    t.answers.push(true)
    expect(await refused(t.access.plan('Write', ['Notes']))).toMatch(/never used/)
    await service.change({ action: 'allow', path: notes })
    t.answers.push(true)
    expect(await t.access.plan('Write', ['Notes'])).toHaveLength(1)
    // Our own Never list and Titan117 itself aren't the user's to add or remove.
    expect(
      await refusedChange(
        service.change({ action: 'never', path: pathOf(computer, /powershell|terminal|cmd/i) })
      )
    ).toMatch(/never used already/)
  })

  it('says a raise is off when the program was replaced', async () => {
    const { service, computer } = page()
    const window = computer.windows.find((w) => /chrome/i.test(w.title))!
    window.signer = 'Google LLC'
    await service.change({ action: 'raise', path: window.path, confirmed: true })
    expect((await service.view()).stale).toEqual([])
    window.signer = ''
    const view = await service.view()
    expect(view.stale).toEqual([window.path])
    expect(view.apps.find((a) => a.path === window.path)!.level).toBe('view')
  })

  it('takes the limit for one task between $0.10 and $50', async () => {
    const { service } = page()
    expect(service.get().taskLimitUsd).toBe(1)
    await service.change(checkChange({ action: 'limit', usd: 2.5 }))
    expect(service.get().taskLimitUsd).toBe(2.5)
    expect(() => checkChange({ action: 'limit', usd: 0 })).toThrow(ComputerSettingsError)
    expect(() => checkChange({ action: 'limit', usd: 500 })).toThrow(ComputerSettingsError)
    expect(() => checkChange({ action: 'raise' })).toThrow(/Name the program/)
    expect(() => checkChange({ action: 'everything', path: 'x' })).toThrow(/Unknown change/)
    // The warning has to be confirmed by the window itself: anything but true is a no.
    expect(checkChange({ action: 'raise', path: 'C:\\x.exe', confirmed: 'yes' })).toMatchObject({
      confirmed: false
    })
  })

  it('says in plain words that Windows blocked the helper', () => {
    const blocked = startProblem(Object.assign(new Error('spawn UNKNOWN'), { code: 'UNKNOWN' }))
    expect(blocked).toBeInstanceOf(PermissionError)
    expect(blocked.message).toMatch(/Windows didn't let the part that uses desktop apps start/)
    expect(
      startProblem(Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' })).message
    ).toMatch(/didn't start \(spawn ENOENT\)/)
  })

  it("still shows the lists when the helper can't start", async () => {
    const computer = fakeComputer(someWindows())
    const service = createComputerSettings({
      read: () => ({ never: [{ path: 'C:\\x\\a.exe', signer: '', name: 'A' }] }),
      write: () => undefined,
      host: computer.host,
      problem: () => 'Windows blocked it.'
    })
    const view = await service.view()
    expect(view).toMatchObject({ problem: 'Windows blocked it.', apps: [] })
    expect(view.settings.never).toHaveLength(1)
    expect(await refusedChange(service.change({ action: 'never', path: 'C:\\x\\b.exe' }))).toMatch(
      /Windows blocked it/
    )
  })
})

// Since decisions §91 this card is shown only where every step still asks: a recording
// replayed with AI. In the user's own task an unreadable control goes through.
describe('the card for a control that cannot be read (decisions §89.3)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  /** The unnamed button in Notes is at (250, 20) on the screen: (125, 10) in the picture. */
  const unnamed = { x: 125, y: 10 }

  it('carries a picture of the spot, and still asks in words when there is none', async () => {
    const computer = fakeComputer(someWindows())
    const cards: { summary: string; picture?: { width: number; data: Buffer } }[] = []
    const access = computer.host.forTask(
      't1',
      async (summary, _elsewhere, picture) => {
        cards.push({ summary, picture })
        return cards.length === 1
      },
      { recording: () => true }
    )
    await access.plan('Tidy up', ['Notes'])
    expect(await refused(access.click(unnamed))).toMatch(/didn't approve that click/)
    expect(cards[1].summary).toMatch(/can't read the name of.*The picture shows the spot/)
    expect(cards[1].picture?.width).toBe(240)
    expect(cards[1].picture?.data.toString()).toBe('crop 250,20')
    computer.noCrop = true
    await refused(access.click(unnamed))
    expect(cards[2].summary).toMatch(/can't read the name of/)
    expect(cards[2].summary).not.toMatch(/picture/)
    expect(cards[2].picture).toBeUndefined()
    // A named control that is a final step asks without a picture: its name says what it is.
    await refused(access.click({ x: 75, y: 10 }))
    expect(cards[3].picture).toBeUndefined()
    expect(computer.actions).toEqual([])
  })

  it('keeps the picture on the laptop with the task, and the card names it', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Tidy up', apps: ['Notes'] } }] },
      { toolCalls: [{ name: 'computer_click', input: unnamed }] },
      { text: 'Stopped.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Replay the recording "Tidy up" in the desktop app Notes, with computer use.',
      model: MODEL
    })
    const taskId = body.task.id as string
    const pending = (): ReturnType<TestEngine['parts']['store']['listApprovals']>[number] =>
      engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
    const plan = await until(pending, 10_000)
    await call(engine, 'POST', `/v1/approvals/${plan.id}`, { answer: 'approve' })
    const card = await until(() => (pending()?.id !== plan.id ? pending() : undefined), 10_000)
    const picture = card.input.picture as { id: string; mime: string; width: number }
    expect(picture).toMatchObject({ mime: 'image/jpeg', width: 240 })
    // Only the picture's id is on the card; its bytes are read from this laptop's own store.
    expect(JSON.stringify(card.input)).not.toContain(Buffer.from('crop 250,20').toString('base64'))
    const shown = await call(engine, 'GET', `/v1/tasks/${taskId}/picture?id=${picture.id}`)
    expect(shown.body.dataUrl).toBe(
      `data:image/jpeg;base64,${Buffer.from('crop 250,20').toString('base64')}`
    )
    await call(engine, 'POST', `/v1/approvals/${card.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(computer.actions).toEqual([])
  })
})

describe("the activity log's picture of a click (decisions §89.10)", () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  /** Save in Notes is at (50, 20) on the screen: (25, 10) in the picture. */
  const save = { x: 25, y: 10 }
  const crops = (computer: FakeComputer): number =>
    computer.commands.filter((c) => c === 'crop').length

  it('takes a small picture of the spot just before an allowed click', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Save the note', ['Notes'])
    const done = await t.access.click(save)
    expect(done.text).toBe('Clicked "Save" in Notes')
    expect(done.crop).toMatchObject({ mime: 'image/jpeg', width: 160, height: 160 })
    expect(done.crop!.data.toString()).toBe('crop 50,20')
    // The picture is asked for before the click, so it shows what was clicked.
    expect(computer.commands.slice(-2)).toEqual(['crop', 'click'])
    // No picture can be made: the click still happens, and says so in words only.
    computer.noCrop = true
    expect((await t.access.click(save)).crop).toBeUndefined()
    expect(computer.actions).toEqual(['click 50,20', 'click 50,20'])
  })

  it('takes none in a Never app, a view-only app or a window that was not approved', async () => {
    const computer = fakeComputer(someWindows())
    const t = task(computer)
    t.answers.push(true)
    await t.access.plan('Look around', ['Notes', 'Chrome'])
    // PowerShell (never), Chrome (view only), Mail (not on the plan; the card is answered no).
    expect(await refused(t.access.click({ x: 500, y: 400 }))).toMatch(/never used/)
    expect(await refused(t.access.click({ x: 825, y: 10 }))).toMatch(/view only/)
    expect(await refused(t.access.click({ x: 450, y: 60 }))).toMatch(/didn't allow Mail/)
    // A final step the user says no to.
    expect(await refused(t.access.click({ x: 75, y: 10 }))).toMatch(/didn't approve "Delete note"/)
    expect(crops(computer)).toBe(0)
    expect(computer.actions).toEqual([])
    // Before any plan, nothing is looked at either.
    const other = fakeComputer(someWindows())
    await refused(task(other).access.click(save))
    expect(crops(other)).toBe(0)
  })

  it('shows it in the task’s activity, keeps it from the model, and deletes it with the task', async () => {
    const computer = fakeComputer(someWindows())
    const model = scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Save it', apps: ['Notes'] } }] },
      { toolCalls: [{ name: 'computer_click', input: save }] },
      { text: 'Saved.' }
    ])
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Save the note',
      model: MODEL
    })
    const taskId = body.task.id as string
    const plan = await until(
      () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
      10_000
    )
    await call(engine, 'POST', `/v1/approvals/${plan.id}`, { answer: 'approve' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)

    const shown = (await call(engine, 'GET', `/v1/tasks/${taskId}`)).body.activity as {
      tool: string | null
      summary: string
      picture?: { id: string; mime: string; width: number; height: number }
    }[]
    const click = shown.find((a) => a.tool === 'computer_click')!
    expect(click.summary).toBe('Clicked "Save" in Notes')
    expect(click.picture).toMatchObject({ mime: 'image/jpeg', width: 160, height: 160 })
    // Only clicks carry one.
    expect(shown.filter((a) => a.picture)).toHaveLength(1)
    const bytes = Buffer.from('crop 50,20').toString('base64')
    const picture = await call(engine, 'GET', `/v1/tasks/${taskId}/picture?id=${click.picture!.id}`)
    expect(picture.body.dataUrl).toBe(`data:image/jpeg;base64,${bytes}`)

    // Never sent anywhere: no request to the model has it, and no message of the task names it.
    expect(JSON.stringify(model.requests)).not.toContain(bytes)
    expect(JSON.stringify(engine.parts.store.listMessages(taskId))).not.toContain(click.picture!.id)

    // Deleted with the task.
    expect(engine.parts.store.getPicture(taskId, click.picture!.id)).not.toBeNull()
    engine.parts.db.prepare('delete from tasks where id = ?').run(taskId)
    expect(engine.parts.store.getPicture(taskId, click.picture!.id)).toBeNull()
    const rows = engine.parts.db
      .prepare('select count(*) as n from chat_pictures where task_id = ?')
      .get(taskId) as { n: number }
    expect(rows.n).toBe(0)
  })
})

describe('what a computer-use task may spend (decisions §89.8)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  const plan = { name: 'computer_plan', input: { plan: 'Read the note', apps: ['Notes'] } }
  const look = { name: 'computer_controls', input: { app: 'Notes' } }

  /** A task whose every step costs `cost`; `answers` are given to the cards in turn. */
  async function spend(
    cost: number,
    answers: ('approve' | 'deny')[],
    limits?: { task: number }
  ): Promise<{ note: string | null; costUsd: number; asked: string[]; steps: number }> {
    let n = 0
    const fetchCostly: typeof fetch = (input, init) => {
      if (String(input).endsWith('/models')) return scripted([]).fetch(input, init)
      // A task this long fills the test model's small context and is compacted on the way
      // (decisions §107.4): the summary is not one of its steps.
      if (String(init?.body).includes('You write the notes'))
        return scripted([{ text: '## Goal\nRead the note that is open in Notes.', cost: 0 }]).fetch(
          input,
          init
        )
      n += 1
      // The same call again and again would be a loop: each step reads something else.
      return scripted([
        {
          cost,
          toolCalls: [n === 1 ? plan : { ...look, input: { app: n % 2 ? 'Notes' : 'notes' } }]
        }
      ]).fetch(input, init)
    }
    engine = await testEngine({
      fetch: fetchCostly,
      folder: tempFolder(),
      computer: fakeComputer(someWindows()).host
    })
    if (limits)
      await call(engine, 'PUT', '/v1/limits', {
        ...limits,
        scheduled: null,
        day: null,
        takeover: null
      })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Read the note that is open in Notes',
      model: MODEL
    })
    const taskId = body.task.id as string
    const asked: string[] = []
    for (const answer of answers) {
      const approval = await until(
        () => engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0],
        10_000
      )
      asked.push(approval.summary)
      await call(engine, 'POST', `/v1/approvals/${approval.id}`, { answer })
    }
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    const task = engine.parts.store.getTask(taskId)!
    return { note: task.note, costUsd: task.costUsd, asked, steps: task.steps }
  }

  it('goes past the usual limit for a task, then stops and asks at $1', async () => {
    const done = await spend(0.3, ['approve', 'deny'])
    // Four steps of $0.30: over the usual $0.50 without stopping, asked at $1.20.
    expect(done.asked[1]).toMatch(/has spent \$1\.20 using your desktop apps.*up to \$1\.00 more/)
    expect(done.note).toMatch(
      /Stopped at \$1\.20 \(180 credits\), the limit for a task that uses your desktop apps/
    )
    expect(done.costUsd).toBeCloseTo(1.2)
  })

  it('spends that much again after a yes, and asks again', async () => {
    const done = await spend(0.3, ['approve', 'approve', 'deny'])
    expect(done.asked).toHaveLength(3)
    expect(done.asked[2]).toMatch(/has spent \$2\.40/)
    expect(done.costUsd).toBeCloseTo(2.4)
  })

  it("keeps the user's own limit for one task as the hard stop", async () => {
    // 225 credits are $1.50: the card at $1.20 is answered yes, and the task still stops at $1.50.
    const done = await spend(0.3, ['approve', 'approve'], { task: 225 })
    expect(done.note).toMatch(/the cost limit for one task/)
    expect(done.costUsd).toBeCloseTo(1.5)
  })

  it('has no limit on steps: it goes on until the money stops it (decisions §116)', async () => {
    // 120 credits are $0.80; at half a cent a step that is 160 steps, past the old limit of 150.
    const done = await spend(0.005, ['approve'], { task: 120 })
    expect(done.note).toMatch(/the cost limit for one task/)
    expect(done.steps).toBeGreaterThan(150)
  }, 120_000)
})

describe('a locked laptop, Store apps and several screens (decisions §89.5)', () => {
  const yes = async (): Promise<boolean> => true

  it('waits while the laptop is locked, says so, and goes on when it is unlocked', async () => {
    const computer = fakeComputer(someWindows())
    const access = computer.host.forTask('t1', yes)
    await access.plan('Tidy up', ['Notes'])
    computer.locked = true
    computer.emit({ event: 'locked', why: '' })
    let done = false
    const typing = access.type('hello').then(() => (done = true))
    await new Promise((r) => setTimeout(r, 80))
    expect(done).toBe(false)
    expect(computer.actions).toEqual([])
    expect(computer.lockNotes).toEqual(['t1 waits'])
    computer.locked = false
    computer.emit({ event: 'unlocked', why: '' })
    await typing
    expect(computer.lockNotes).toEqual(['t1 waits', 't1 goes on'])
    expect(computer.actions).toEqual(['type hello'])
  })

  it('goes on when the unlock was missed: the helper is asked again', async () => {
    const computer = fakeComputer(someWindows())
    const access = computer.host.forTask('t1', yes)
    await access.plan('Tidy up', ['Notes'])
    computer.emit({ event: 'locked', why: '' })
    // No "unlocked" comes; the helper's status says the lock screen is gone.
    await access.type('hello')
    expect(computer.lockNotes).toEqual(['t1 waits', 't1 goes on'])
  })

  it('does not show a plan card on a locked laptop: it waits first', async () => {
    const computer = fakeComputer(someWindows())
    let asked = 0
    const access = computer.host.forTask('t1', async () => {
      asked++
      return true
    })
    computer.locked = true
    const planning = access.plan('Tidy up', ['Notes'])
    await new Promise((r) => setTimeout(r, 80))
    expect(asked).toBe(0)
    computer.locked = false
    await planning
    expect(asked).toBe(1)
  })

  it('ends the wait when the task is stopped', async () => {
    const computer = fakeComputer(someWindows())
    const access = computer.host.forTask('t1', yes)
    await access.plan('Tidy up', ['Notes'])
    computer.locked = true
    computer.emit({ event: 'locked', why: '' })
    const typing = refused(access.type('hello'))
    await new Promise((r) => setTimeout(r, 40))
    computer.emit({ event: 'stop', why: 'esc' })
    expect(await typing).toMatch(/stopped/)
    expect(computer.actions).toEqual([])
  })

  it('starts a Store app by its package name, and an ordinary one by its file', async () => {
    const windows = someWindows()
    const notes = windows.find((w) => w.title.includes('Notes'))!
    notes.aumid = 'Contoso.Notes_8wekyb3d8bbwe!App'
    const computer = fakeComputer(windows)
    const access = computer.host.forTask('t1', yes)
    await access.plan('Tidy up', ['Notes', 'Mail'])
    // Both were closed since: opening one starts it again.
    computer.windows.length = 0
    await access.open('Notes')
    await access.open('Mail')
    const launches = computer.actions.filter((a) => a.startsWith('launch'))
    expect(launches[0]).toBe(`launch ${notes.path} as Contoso.Notes_8wekyb3d8bbwe!App`)
    expect(launches[1]).toMatch(/^launch /)
    expect(launches[1]).not.toMatch(/ as /)
  })

  it('says which screen a picture is of when there are several', async () => {
    const computer = fakeComputer(someWindows())
    const access = computer.host.forTask('t1', yes)
    await access.plan('Tidy up', ['Notes'])
    expect((await access.screenshot()).note).toMatch(/^The screen, 1370×770/)
    computer.screens = 2
    expect((await access.screenshot()).note).toMatch(/^Screen 1 of 2, 1370×770/)
    expect((await access.screenshot(2)).note).toMatch(/^Screen 2 of 2/)
  })

  it('tells the app to keep its own windows out of pictures while a task uses the desktop', async () => {
    const computer = fakeComputer(someWindows())
    const access = computer.host.forTask('t1', yes)
    await access.plan('Tidy up', ['Notes'])
    expect(computer.using).toEqual([true])
    await computer.host.release('t1')
    expect(computer.using).toEqual([true, false])
  })
})

describe('where computer use may start (decisions §89.6)', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  const planThenStop = (): ReturnType<typeof scripted> =>
    scripted([
      { toolCalls: [{ name: 'computer_plan', input: { plan: 'Tidy up', apps: ['Notes'] } }] },
      { toolCalls: [{ name: 'computer_click', input: { x: 75, y: 10 } }] },
      { text: 'Done.' }
    ])
  const pendingOf = (taskId: string) => () =>
    engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
  const remoteCard = async (id: string): Promise<{ laptopOnly: boolean; secondFactor: boolean }> =>
    (await call(engine!, 'GET', '/v1/remote')).body.approvals.find(
      (a: { id: string }) => a.id === id
    )

  it('lets the paired device that started the task approve the plan after a second factor', async () => {
    const computer = fakeComputer(someWindows())
    const notes: { title: string; body: string }[] = []
    engine = await testEngine({
      fetch: planThenStop().fetch,
      folder: tempFolder(),
      computer: computer.host,
      onRemoteDesktop: (note) => notes.push(note)
    })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Tidy up Notes',
      model: MODEL,
      startedFrom: 'device'
    })
    expect(body.task.startedFrom).toBe('device')
    const taskId = body.task.id as string
    const plan = await until(pendingOf(taskId), 10_000)
    expect(await remoteCard(plan.id)).toMatchObject({ laptopOnly: true, secondFactor: true })
    // Without the checked second factor it stays a laptop-only card.
    const plain = await call(engine, 'POST', `/v1/remote-approvals/${plan.id}`, {
      answer: 'approve'
    })
    expect(plain.status).toBe(403)
    const proven = await call(engine, 'POST', `/v1/remote-approvals/${plan.id}`, {
      answer: 'approve',
      secondFactor: true
    })
    expect(proven.status).toBe(200)
    // The final step ("Send" in Notes) is still answered on the laptop only.
    const final = await until(
      () => (pendingOf(taskId)()?.id !== plan.id ? pendingOf(taskId)() : undefined),
      10_000
    )
    expect(final.summary).toMatch(/final step/)
    expect(await remoteCard(final.id)).toMatchObject({ laptopOnly: true, secondFactor: false })
    const refusedFinal = await call(engine, 'POST', `/v1/remote-approvals/${final.id}`, {
      answer: 'approve',
      secondFactor: true
    })
    expect(refusedFinal.status).toBe(403)
    // Unless the user switched "actions outside" to a second factor.
    await call(engine, 'PUT', '/v1/remote-settings', { secondFactor: ['external'] })
    expect(await remoteCard(final.id)).toMatchObject({ laptopOnly: true, secondFactor: true })
    await call(engine, 'POST', `/v1/approvals/${final.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    // Each start tells the laptop and the other devices.
    expect(notes).toHaveLength(1)
    expect(notes[0].title).toBe('Titan is using your desktop apps')
    expect(notes[0].body).toMatch(/Notes.*started from the web or phone/)
  })

  it('keeps the plan card on the laptop for a task started there, and tells no one', async () => {
    const computer = fakeComputer(someWindows())
    const notes: unknown[] = []
    engine = await testEngine({
      fetch: planThenStop().fetch,
      folder: tempFolder(),
      computer: computer.host,
      onRemoteDesktop: (note) => notes.push(note)
    })
    const { body } = await call(engine, 'POST', '/v1/tasks', { text: 'Tidy up', model: MODEL })
    expect(body.task.startedFrom ?? null).toBeNull()
    const taskId = body.task.id as string
    const plan = await until(pendingOf(taskId), 10_000)
    expect(await remoteCard(plan.id)).toMatchObject({ laptopOnly: true, secondFactor: false })
    const proven = await call(engine, 'POST', `/v1/remote-approvals/${plan.id}`, {
      answer: 'approve',
      secondFactor: true
    })
    expect(proven.status).toBe(403)
    await call(engine, 'POST', `/v1/approvals/${plan.id}`, { answer: 'approve' })
    const final = await until(
      () => (pendingOf(taskId)()?.id !== plan.id ? pendingOf(taskId)() : undefined),
      10_000
    )
    await call(engine, 'POST', `/v1/approvals/${final.id}`, { answer: 'deny' })
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(notes).toEqual([])
  })

  it('never uses desktop apps in a task a chat started', async () => {
    const computer = fakeComputer(someWindows())
    const model = planThenStop()
    engine = await testEngine({ fetch: model.fetch, folder: tempFolder(), computer: computer.host })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Tidy up Notes',
      model: MODEL,
      startedFrom: 'chat'
    })
    const taskId = body.task.id as string
    await until(() => !engine!.parts.runtime.isRunning(taskId), 20_000)
    expect(engine.parts.store.listApprovals({ taskId })).toEqual([])
    expect(computer.actions).toEqual([])
    const refusals = engine.parts.store
      .listMessages(taskId)
      .map(({ message }) => (message.role === 'tool' ? message.output : ''))
      .filter(Boolean)
    expect(refusals[0]).toMatch(/can’t be used in a task started from a chat/)
  })

  it('never uses desktop apps in a task a schedule started, or in a part of one', async () => {
    const computer = fakeComputer(someWindows())
    engine = await testEngine({
      fetch: planThenStop().fetch,
      folder: tempFolder(),
      computer: computer.host
    })
    const { store, runtime } = engine.parts
    const task = runtime.start('Tidy up Notes', MODEL)
    store.markStartedFrom(task.id, 'automation')
    await until(() => !runtime.isRunning(task.id), 20_000)
    expect(store.listApprovals({ taskId: task.id })).toEqual([])
    expect(computer.actions).toEqual([])
    const outputs = store
      .listMessages(task.id)
      .map(({ message }) => (message.role === 'tool' ? message.output : ''))
      .filter(Boolean)
    expect(outputs[0]).toMatch(/a schedule or a trigger started/)
  })
})
