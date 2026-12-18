// Input sent straight to the app's window (decisions §90.10): where the app takes it, the
// pointer and the keyboard aren't used. The helper checks the effect; an app that ignored
// it gets the real mouse and keys, with the pause and every check as before.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PermissionError } from '../src/engine/lib/folders'
import type { ComputerAccess } from '../src/engine/lib/computer/service'
import { fakeComputer, someWindows, type FakeComputer } from './fakes'

interface Bench {
  computer: FakeComputer
  access: ComputerAccess
  answers: boolean[]
  asked: string[]
}

/** A task whose plan for Notes was approved. `direct`: Notes takes input sent to its window. */
async function inNotes(direct: boolean, apps = ['Notes']): Promise<Bench> {
  const windows = someWindows()
  windows[0].direct = direct
  const computer = fakeComputer(windows)
  const answers: boolean[] = [true]
  const asked: string[] = []
  const access = computer.host.forTask('t1', async (summary) => {
    asked.push(summary)
    return answers.shift() ?? false
  })
  await access.plan('Write a note', apps)
  await access.controls('Notes')
  asked.length = 0
  computer.commands.length = 0
  return { computer, access, answers, asked }
}

const refused = async (work: Promise<unknown>): Promise<string> => {
  try {
    await work
  } catch (e) {
    if (e instanceof PermissionError) return e.message
    throw e
  }
  throw new Error('It was not refused.')
}

describe('input sent straight to the window (decisions §90.10)', () => {
  it('scrolls and types without the mouse or the keyboard where the app takes it', async () => {
    const t = await inNotes(true)
    expect(await t.access.scroll({ x: 200, y: 150 }, 'down', 3)).toBe('Scrolled down in Notes')
    t.computer.focused = t.computer.windows[0].controls[0]
    expect(await t.access.type('Hello')).toBe('Typed 5 characters in Notes')
    expect(t.computer.actions).toEqual(['scroll-direct 400,300', 'type-direct Hello'])
    // The real wheel and keys were never asked for.
    expect(t.computer.commands).not.toContain('scroll')
    expect(t.computer.commands).not.toContain('type')
    expect(t.asked).toEqual([])
  })

  it('falls back to the real mouse and keys when the app ignores it', async () => {
    const t = await inNotes(false)
    expect(await t.access.scroll({ x: 200, y: 150 }, 'down', 3)).toBe('Scrolled down in Notes')
    t.computer.focused = t.computer.windows[0].controls[0]
    expect(await t.access.type('Hello')).toBe('Typed 5 characters in Notes')
    expect(t.computer.actions).toEqual(['scroll 400,300', 'type Hello'])
    // Tried first each time, then the real input.
    const order = t.computer.commands.filter((c) => /^(scroll|type)/.test(c))
    expect(order).toEqual(['scroll-direct', 'scroll', 'type-direct', 'type'])
  })

  it('the pause still works then: the user took over before the fallback, and it asks', async () => {
    const t = await inNotes(false)
    // The app ignored the scroll, and the user grabbed the mouse just then.
    t.computer.onIgnored = () => t.computer.emit({ event: 'took-over', why: 'mouse' })
    expect(await refused(t.access.scroll({ x: 200, y: 150 }, 'down', 3))).toMatch(
      /chose not to continue/
    )
    expect(t.asked).toHaveLength(1)
    expect(t.asked[0]).toMatch(/took over/)
    expect(t.computer.actions).toEqual([])
  })

  it('goes on with the real keys after a yes on the pause card', async () => {
    const t = await inNotes(false)
    t.computer.onIgnored = () => t.computer.emit({ event: 'took-over', why: 'keyboard' })
    t.answers.push(true)
    t.computer.focused = t.computer.windows[0].controls[0]
    await t.access.type('Hello')
    expect(t.asked).toHaveLength(1)
    expect(t.asked[0]).toMatch(/took over/)
    expect(t.computer.actions).toEqual(['type Hello'])
  })

  it('pauses before input sent to the window too, and stops for good on Stop', async () => {
    const t = await inNotes(true)
    t.computer.emit({ event: 'took-over', why: 'mouse' })
    expect(await refused(t.access.scroll({ x: 200, y: 150 }, 'down', 3))).toMatch(
      /chose not to continue/
    )
    expect(await refused(t.access.type('Hello'))).toMatch(/stopped/)
    expect(t.computer.actions).toEqual([])
    expect(t.computer.commands).not.toContain('scroll-direct')
    expect(t.computer.commands).not.toContain('type-direct')
  })

  it('does nothing in a window that isn’t approved, or is Never', async () => {
    const windows = someWindows()
    for (const w of windows) w.direct = true
    const computer = fakeComputer(windows)
    const asked: string[] = []
    const access = computer.host.forTask('t1', async (summary) => {
      asked.push(summary)
      return asked.length === 1
    })
    await access.plan('Write a note', ['Notes'])
    // Mail isn't on the plan: its card comes first, and a no means nothing is sent to it.
    expect(await refused(access.scroll({ x: 425, y: 150 }, 'down', 3))).toMatch(/didn't allow/)
    // A terminal and a bank's app are never used, whatever way the input would travel.
    expect(await refused(access.scroll({ x: 450, y: 350 }, 'down', 3))).toMatch(/never used/)
    computer.front = 5
    expect(await refused(access.type('dir'))).toMatch(/never uses it or pushes it aside/)
    // Mail isn't on the plan and the user is working in it: nothing is typed there, and it
    // isn't pushed aside (decisions §91.6).
    computer.front = 2
    computer.usedByUser = 2
    expect(await refused(access.type('Hello'))).toMatch(/You are using/)
    expect(computer.actions).toEqual([])
    expect(computer.commands).not.toContain('scroll-direct')
    expect(computer.commands).not.toContain('type-direct')
  })

  it('keeps to the app’s level: view only is never scrolled, click only never typed into', async () => {
    const windows = someWindows()
    for (const w of windows) w.direct = true
    const computer = fakeComputer(windows)
    const access = computer.host.forTask('t1', async () => true)
    // A browser is view only (decisions §89.4).
    await access.plan('Look something up', ['Google Chrome'])
    expect(await refused(access.scroll({ x: 825, y: 150 }, 'down', 3))).toMatch(/view only/)
    computer.front = 3
    expect(await refused(access.type('Hello'))).toMatch(/view only|isn't allowed/)
    expect(computer.actions).toEqual([])
    expect(computer.commands).not.toContain('scroll-direct')
    expect(computer.commands).not.toContain('type-direct')
  })

  it('never types into a password field, whichever way', async () => {
    const t = await inNotes(true)
    t.computer.focused = t.computer.windows[0].controls.find((c) => c.password)!
    expect(await refused(t.access.type('hunter2'))).toMatch(/password field/)
    expect(t.computer.actions).toEqual([])
    expect(t.computer.commands).not.toContain('type-direct')
  })

  it('uses the real wheel when a key is held: keys are the keyboard’s', async () => {
    const t = await inNotes(true)
    await t.access.scroll({ x: 200, y: 150 }, 'down', 3, 'ctrl')
    expect(t.computer.actions).toEqual(['scroll 400,300 holding ctrl'])
    expect(t.computer.commands).not.toContain('scroll-direct')
  })

  it('never presses a control twice: a press nothing was seen of is reported, not clicked', async () => {
    const t = await inNotes(true)
    const save = t.computer.windows[0].controls.find((c) => c.name === 'Save')!
    save.unseen = true
    const done = await t.access.click({ control: 2 })
    expect(done.text).toBe(
      'Clicked "Save" in Notes. Nothing was seen to change on the screen: look before the next step.'
    )
    expect(t.computer.actions).toEqual(['press Save'])
    expect(t.computer.commands).not.toContain('click')
  })

  it('goes on with the real mouse and keys on an older helper', async () => {
    const t = await inNotes(true)
    t.computer.noDirect = true
    await t.access.scroll({ x: 200, y: 150 }, 'down', 3)
    await t.access.scroll({ x: 200, y: 150 }, 'up', 3)
    expect(t.computer.actions).toEqual(['scroll 400,300', 'scroll 400,300'])
    // Asked once; after that the helper is known not to have it.
    expect(t.computer.commands.filter((c) => c === 'scroll-direct')).toHaveLength(1)
  })
})

describe('the helper’s own side of it (decisions §90.10)', () => {
  const source = (name: string): string =>
    readFileSync(join(__dirname, '..', 'helper', 'computer', name), 'utf8')

  it('starts each direct action with the checks the real input starts with', () => {
    const direct = source('Direct.cs')
    const scroll = direct.slice(direct.indexOf('public static string Scroll'))
    const type = direct.slice(direct.indexOf('public static string Type'))
    // Not paused or stopped, and the window is one of the task's at a level that allows it.
    expect(scroll.indexOf('Watch.RequireRunning()')).toBeLessThan(scroll.indexOf('ScrollPattern'))
    expect(scroll.indexOf('Windows.Require(w, "scrolling", "full", "click")')).toBeLessThan(
      scroll.indexOf('ScrollPattern')
    )
    // The window the wheel message goes to is found inside the task's own window, just before.
    expect(scroll.indexOf('Inside(w, x, y)')).toBeGreaterThan(0)
    expect(scroll.indexOf('Inside(w, x, y)')).toBeLessThan(scroll.indexOf('Native.PostMessage'))
    expect(type.indexOf('Actions.RequireKeys("typing")')).toBeLessThan(type.indexOf('WM_CHAR'))
    expect(type.indexOf('Replay.IsPassword(e)')).toBeLessThan(type.indexOf('WM_CHAR'))
    // `RequireKeys` is the real keys' own check: running, and the window in front at full use.
    const actions = source('Actions.cs')
    const keys = actions.slice(actions.indexOf('internal static WindowInfo RequireKeys'))
    expect(keys.slice(0, 300)).toContain('Watch.RequireRunning()')
    expect(keys.slice(0, 300)).toContain('Windows.Require(w, what, "full")')
  })

  it('sends no shortcut as a message, and checks the effect of what it sends', () => {
    const direct = source('Direct.cs')
    // Never a key with Alt (a system key), and never a button's own "click" message.
    expect(direct).not.toMatch(/WM_SYSKEYDOWN|BM_CLICK/)
    // A single key may be posted since decisions §90.14; a combination never: a posted key
    // doesn't change the keyboard's state, so Ctrl+S would arrive as S.
    const key = direct.slice(direct.indexOf('public static Dictionary<string, object> Key'))
    expect(key.indexOf('codes.Count != 1')).toBeGreaterThan(0)
    expect(key.indexOf('codes.Count != 1')).toBeLessThan(key.indexOf('Native.PostMessage'))
    expect(key.indexOf('code == 0x11 || code == 0x12 || code == 0x10')).toBeLessThan(
      key.indexOf('Native.PostMessage')
    )
    // A scroll is seen in the scroll position or the window's picture; typing is read back.
    expect(direct).toMatch(/VerticalScrollPercent != v0/)
    expect(direct).toMatch(/SawChange\(w, before\)/)
    expect(direct).toMatch(/after != before/)
    const numbered = source('Numbered.cs')
    expect(numbered).toMatch(/ToggleState != was/)
    expect(numbered).toMatch(/p\.Current\.IsSelected/)
    expect(numbered).toMatch(/\(p\.Current\.Value \?\? ""\) == text/)
    // A posted click, drag or key (decisions §90.14) starts with the same checks as the real
    // one, is posted only to a window found inside the task's own, and says whether the
    // window was seen to take it: a press is never done twice.
    for (const [name, what] of [
      ['Click', '"clicking", "full", "click"'],
      ['Drag', '"dragging", "full"'],
      ['Key', '"pressing keys", "full"']
    ]) {
      const from = direct.indexOf(`public static Dictionary<string, object> ${name}(`)
      const body = direct.slice(from, direct.indexOf('\n        }\n', from))
      const post = body.indexOf('Native.PostMessage')
      expect(post).toBeGreaterThan(0)
      expect(body.indexOf('Watch.RequireRunning()')).toBeGreaterThan(-1)
      expect(body.indexOf(what)).toBeGreaterThan(-1)
      expect(body.indexOf(what)).toBeLessThan(post)
      expect(body.indexOf('Windows.Background')).toBeLessThan(post)
      expect(body).toMatch(/return Posted\(/)
    }
    expect(direct).toMatch(/d\["effect"\] = seen \? "frame" : "unseen"/)
    // The final-step check comes before any pattern is used.
    const press = numbered.slice(numbered.indexOf('public static Dictionary<string, object> Press'))
    expect(press.indexOf('FinalStep.Is(')).toBeLessThan(press.indexOf('InvokePattern'))
  })
})
