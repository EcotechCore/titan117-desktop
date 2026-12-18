// Titan on the screen (decisions §92.4): what the companion shows and when. It is only a
// drawing: these tests also prove that turning it off changes nothing a task does.
import { describe, expect, it } from 'vitest'

import {
  createCompanion,
  DONE_SHOWS_MS,
  ENDED_IN_ERROR,
  ERROR_SHOWS_MS,
  PAUSED_FOR_CARD,
  PAUSED_TOOK_OVER
} from '../src/engine/lib/computer/companion'
import { NO_SETTINGS, readSettings } from '../src/engine/lib/computer/levels'
import { checkChange } from '../src/engine/lib/computer/settings'
import type { ComputerAccess } from '../src/engine/lib/computer/service'
import type { ComputerOverlayMode } from '../src/shared/protocol'
import { readScene, type OverlayScene } from '../src/shared/screen-overlay'
import { fakeComputer, type FakeComputer, type FakeWindow } from './fakes'

/** A companion with a clock the test turns by hand. */
function show(mode: ComputerOverlayMode = 'tasks'): {
  companion: ReturnType<typeof createCompanion>
  scenes: OverlayScene[]
  state(): string
  timers: { run: () => void; ms: number }[]
  set(mode: ComputerOverlayMode): void
} {
  const scenes: OverlayScene[] = []
  const timers: { run: () => void; ms: number }[] = []
  let now = mode
  const companion = createCompanion({
    emit: (scene) => void scenes.push(scene),
    mode: () => now,
    later: (run, ms) => {
      const timer = { run, ms }
      timers.push(timer)
      return () => void timers.splice(timers.indexOf(timer), 1)
    }
  })
  return {
    companion,
    scenes,
    timers,
    state: () => scenes.at(-1)?.companion?.state ?? 'nothing',
    set: (next) => {
      now = next
      companion.refresh()
    }
  }
}

describe('the companion', () => {
  it('shows nothing until a task uses desktop apps', () => {
    const t = show()
    t.companion.thinking()
    t.companion.working({ x: 5, y: 5 })
    t.companion.paused(true)
    expect(t.scenes).toEqual([])
    t.companion.task(true)
    expect(t.scenes).toEqual([{ companion: { state: 'thinking' }, marks: [] }])
  })

  it('goes to the spot when it is about to act, and stays there while it thinks', () => {
    const t = show()
    t.companion.task(true)
    t.companion.working({ x: 300.4, y: 120.6 })
    expect(t.scenes.at(-1)?.companion).toEqual({ state: 'working', at: { x: 300, y: 121 } })
    t.companion.thinking()
    expect(t.scenes.at(-1)?.companion).toEqual({ state: 'thinking', at: { x: 300, y: 121 } })
    // Keys have no spot of their own: it works where it last was.
    t.companion.working()
    expect(t.scenes.at(-1)?.companion).toEqual({ state: 'working', at: { x: 300, y: 121 } })
  })

  it('says the same thing once', () => {
    const t = show()
    t.companion.task(true)
    t.companion.working({ x: 1, y: 1 })
    t.companion.working({ x: 1, y: 1 })
    t.companion.working()
    expect(t.scenes).toHaveLength(2)
  })

  it('is paused while a card waits, and for as long as any card waits', () => {
    const t = show()
    t.companion.task(true)
    t.companion.working({ x: 9, y: 9 })
    t.companion.paused(true)
    expect(t.scenes.at(-1)?.companion).toEqual({
      state: 'paused',
      at: { x: 9, y: 9 },
      text: PAUSED_FOR_CARD
    })
    // A second card, and what the task does meanwhile, change nothing on the screen.
    t.companion.paused(true)
    t.companion.thinking()
    expect(t.state()).toBe('paused')
    t.companion.paused(false)
    expect(t.state()).toBe('paused')
    t.companion.paused(false)
    expect(t.state()).toBe('thinking')
    // An answer nobody was waiting for is not counted.
    t.companion.paused(false)
    t.companion.paused(true)
    expect(t.state()).toBe('paused')
  })

  it('is paused while the user has taken over', () => {
    const t = show()
    t.companion.task(true)
    t.companion.tookOver(true)
    expect(t.scenes.at(-1)?.companion).toEqual({ state: 'paused', text: PAUSED_TOOK_OVER })
    t.companion.tookOver(false)
    expect(t.state()).toBe('thinking')
  })

  it('leaves a tick where the task ended, for a moment', () => {
    const t = show()
    t.companion.task(true)
    t.companion.working({ x: 40, y: 50 })
    t.companion.ended('done')
    t.companion.task(false)
    expect(t.scenes.at(-1)?.companion).toEqual({ state: 'done', at: { x: 40, y: 50 } })
    expect(t.timers.map((x) => x.ms)).toEqual([DONE_SHOWS_MS])
    t.timers[0]!.run()
    expect(t.scenes.at(-1)).toEqual({ companion: null, marks: [] })
  })

  it('says one plain sentence when the task ended in an error', () => {
    const t = show()
    t.companion.task(true)
    t.companion.ended('error')
    expect(t.scenes.at(-1)?.companion).toEqual({ state: 'error', text: ENDED_IN_ERROR })
    expect(ENDED_IN_ERROR.split(/[.!?] /).length).toBeLessThanOrEqual(2)
    expect(t.timers.map((x) => x.ms)).toEqual([ERROR_SHOWS_MS])
  })

  it('just goes when the user stopped the task', () => {
    const t = show()
    t.companion.task(true)
    t.companion.ended('stopped')
    expect(t.scenes.at(-1)).toEqual({ companion: null, marks: [] })
    expect(t.timers).toEqual([])
  })

  it("a new task takes the last one's tick away at once", () => {
    const t = show()
    t.companion.task(true)
    t.companion.working({ x: 40, y: 50 })
    t.companion.ended('done')
    t.companion.task(true)
    expect(t.scenes.at(-1)?.companion).toEqual({ state: 'thinking' })
    expect(t.timers).toEqual([])
  })

  it('listens only while it is told the talk key records', () => {
    const t = show()
    t.companion.listening(true)
    expect(t.scenes.at(-1)?.companion).toEqual({ state: 'listening' })
    t.companion.listening(false)
    expect(t.scenes.at(-1)).toEqual({ companion: null, marks: [] })
  })

  it('hides when no task runs, unless the user asked to always see it', () => {
    const t = show('always')
    t.companion.refresh()
    expect(t.scenes.at(-1)?.companion).toEqual({ state: 'idle' })
    t.companion.task(true)
    expect(t.state()).toBe('thinking')
    t.companion.ended('stopped')
    expect(t.state()).toBe('idle')
    t.set('tasks')
    expect(t.scenes.at(-1)).toEqual({ companion: null, marks: [] })
  })

  it('draws nothing at all when it is turned off in Settings', () => {
    const t = show('off')
    t.companion.refresh()
    t.companion.task(true)
    t.companion.working({ x: 1, y: 1 })
    t.companion.paused(true)
    t.companion.listening(true)
    t.companion.draw([{ kind: 'label', id: 'a', at: { x: 1, y: 1 }, text: 'Save' }])
    t.companion.ended('done')
    expect(t.scenes).toEqual([])
    expect(t.companion.allowed()).toBe(false)
    // Turned on in the middle of a task: what is true now is shown.
    t.companion.listening(false)
    t.companion.task(true)
    t.set('tasks')
    expect(t.scenes.at(-1)?.companion).toEqual({ state: 'thinking' })
    expect(t.scenes.at(-1)?.marks).toHaveLength(1)
  })

  it('only ever says things the overlay may draw', () => {
    const t = show('always')
    t.companion.task(true)
    t.companion.working({ x: 3, y: 4 })
    t.companion.paused(true)
    t.companion.paused(false)
    t.companion.draw([{ kind: 'box', id: 'b', rect: { x: 1, y: 2, width: 3, height: 4 } }])
    t.companion.ended('error')
    for (const scene of t.scenes) expect(readScene(scene)).toEqual(scene)
  })
})

describe('the setting', () => {
  it('is "while a task uses your apps" unless the user chose otherwise', () => {
    expect(NO_SETTINGS.overlay).toBe('tasks')
    expect(readSettings({}).overlay).toBe('tasks')
    expect(readSettings({ overlay: true }).overlay).toBe('tasks')
    expect(readSettings({ overlay: 'always' }).overlay).toBe('always')
    expect(readSettings({ overlay: 'off' }).overlay).toBe('off')
    expect(checkChange({ action: 'overlay', overlay: 'off' })).toEqual({
      action: 'overlay',
      overlay: 'off'
    })
    expect(() => checkChange({ action: 'overlay', overlay: 'on' })).toThrow(/one of the three/)
    expect(() => checkChange({ action: 'overlay' })).toThrow(/one of the three/)
  })
})

const NOTEPAD = 2
const MAIL = 4

function desk(): FakeWindow[] {
  return [
    {
      hwnd: NOTEPAD,
      title: 'Untitled - Notepad',
      path: 'C:\\Windows\\notepad.exe',
      product: 'Notepad',
      rect: [100, 50, 800, 600],
      controls: [{ type: 'Document', name: 'Text editor', rect: [100, 90, 800, 560] }]
    },
    {
      hwnd: MAIL,
      title: 'Inbox - Mail',
      path: 'C:\\Apps\\Mail\\mail.exe',
      product: 'Mail',
      rect: [1000, 0, 800, 600],
      controls: [{ type: 'Button', name: 'Send', rect: [1000, 0, 100, 40] }]
    }
  ]
}

interface Bench {
  computer: FakeComputer
  access: ComputerAccess
  /** Called while each card waits. */
  onCard: ((summary: string) => void)[]
  answers: boolean[]
  states(): string[]
}

function bench(mode: ComputerOverlayMode = 'tasks', beside = false): Bench {
  const computer = fakeComputer(desk())
  computer.background = beside
  computer.settings = { ...computer.settings, overlay: mode }
  const answers: boolean[] = []
  const onCard: ((summary: string) => void)[] = []
  const access = computer.host.forTask(
    't1',
    async (summary) => {
      for (const each of onCard) each(summary)
      return answers.shift() ?? false
    },
    { said: () => ['Write hello in Notepad'], log: () => undefined }
  )
  return {
    computer,
    access,
    answers,
    onCard,
    states: () => computer.scenes.map((s) => s.companion?.state ?? 'nothing')
  }
}

describe('a task that uses desktop apps', () => {
  it('shows nothing before the plan is approved, waits on its card, then thinks', async () => {
    const t = bench()
    const during: string[] = []
    t.onCard.push(() => void during.push(t.states().at(-1) ?? 'nothing'))
    t.answers.push(true)
    await t.access.plan('Write hello in Notepad', ['Notepad'])
    // The plan card is answered before the task has the desktop: nothing is on the screen yet.
    expect(during).toEqual(['nothing'])
    expect(t.states().at(-1)).toBe('thinking')
  })

  it('is there too while the user keeps working in other apps', async () => {
    const t = bench('tasks', true)
    t.answers.push(true)
    await t.access.plan('Write hello in Notepad', ['Notepad'])
    expect(t.computer.backgroundOn).toBe(true)
    expect(t.states().at(-1)).toBe('thinking')
    await t.access.screenshot()
    await t.access.click({ x: 200, y: 200 })
    expect(t.states()).toContain('working')
    await t.computer.host.release('t1', 'done')
    expect(t.states().at(-1)).toBe('done')
  })

  it('moves to the spot before the click is sent, and thinks again afterwards', async () => {
    const t = bench()
    t.answers.push(true)
    await t.access.plan('Write hello in Notepad', ['Notepad'])
    await t.access.screenshot()
    const before = t.computer.scenes.length
    const calls = t.computer.sent.length
    await t.access.click({ x: 200, y: 200 })
    const after = t.computer.scenes.slice(before)
    const spot = after.find((s) => s.companion?.state === 'working' && s.companion.at)
    expect(spot?.companion?.at).toBeDefined()
    // The spot is on the screen, inside Notepad's window.
    const at = spot!.companion!.at!
    expect(at.x).toBeGreaterThanOrEqual(100)
    expect(at.x).toBeLessThan(900)
    expect(at.y).toBeGreaterThanOrEqual(50)
    expect(at.y).toBeLessThan(650)
    expect(after.at(-1)?.companion).toEqual({ state: 'thinking', at })
    // And the click the helper got was at that very spot.
    const click = t.computer.sent
      .slice(calls)
      .find((c) => c.cmd === 'click' || c.cmd === 'click-direct')
    expect(click?.args).toMatchObject({ x: at.x, y: at.y })
  })

  it('goes to a numbered control before it is used', async () => {
    const t = bench()
    t.answers.push(true)
    await t.access.plan('Write hello in Notepad', ['Notepad'])
    await t.access.controls()
    await t.access.type('hello', { control: 1 })
    const spot = t.computer.scenes.find((s) => s.companion?.state === 'working' && s.companion.at)
    // The middle of the text editor: 100..900 across, 90..650 down.
    expect(spot?.companion?.at).toEqual({ x: 500, y: 370 })
  })

  it('is paused while a card of the task waits, and where it was', async () => {
    const t = bench()
    t.answers.push(true)
    await t.access.plan('Write hello in Notepad', ['Notepad'])
    await t.access.screenshot()
    await t.access.click({ x: 200, y: 200 })
    // Mail was neither planned nor named: it still asks (decisions §91.3).
    const during: OverlayScene[] = []
    t.onCard.push(() => void during.push(t.computer.scenes.at(-1)!))
    t.answers.push(false)
    await t.access.open('Mail').catch(() => undefined)
    expect(during).toHaveLength(1)
    expect(during[0]?.companion?.state).toBe('paused')
    expect(during[0]?.companion?.at).toBeDefined()
    expect(t.states().at(-1)).toBe('thinking')
  })

  it('is paused when the user takes over, and goes on when they say so', async () => {
    const t = bench()
    t.answers.push(true)
    await t.access.plan('Write hello in Notepad', ['Notepad'])
    t.computer.emit({ event: 'took-over', why: 'mouse' })
    expect(t.computer.scenes.at(-1)?.companion).toMatchObject({
      state: 'paused',
      text: PAUSED_TOOK_OVER
    })
    t.computer.emit({ event: 'continue' })
    expect(t.states().at(-1)).toBe('thinking')
  })

  it('ends with a tick, an error sentence, or nothing', async () => {
    for (const [how, last] of [
      ['done', 'done'],
      ['error', 'error'],
      [undefined, 'nothing']
    ] as const) {
      const t = bench()
      t.answers.push(true)
      await t.access.plan('Write hello in Notepad', ['Notepad'])
      await t.computer.host.release('t1', how)
      expect(t.states().at(-1), String(how)).toBe(last)
      t.computer.host.close()
    }
    // Stopped by the user: no tick, whatever the run reports.
    const t = bench()
    t.answers.push(true)
    await t.access.plan('Write hello in Notepad', ['Notepad'])
    t.computer.emit({ event: 'stop' })
    await t.computer.host.release('t1', 'done')
    expect(t.states().at(-1)).toBe('nothing')
  })

  it("another task's end changes nothing", async () => {
    const t = bench()
    t.answers.push(true)
    await t.access.plan('Write hello in Notepad', ['Notepad'])
    const before = t.computer.scenes.length
    await t.computer.host.release('other', 'done')
    expect(t.computer.scenes).toHaveLength(before)
  })

  it('turned off: the task does exactly the same, and nothing is drawn', async () => {
    const run = async (mode: ComputerOverlayMode): Promise<FakeComputer> => {
      const t = bench(mode)
      t.answers.push(true)
      await t.access.plan('Write hello in Notepad', ['Notepad'])
      await t.access.screenshot()
      await t.access.click({ x: 200, y: 200 })
      await t.access.type('hello')
      await t.access.key('enter')
      await t.computer.host.release('t1', 'done')
      return t.computer
    }
    const on = await run('tasks')
    const off = await run('off')
    expect(off.scenes).toEqual([])
    expect(on.scenes.length).toBeGreaterThan(3)
    const sent = (c: FakeComputer): string[] =>
      c.sent.map((x) => `${x.cmd} ${JSON.stringify(x.args)}`)
    expect(sent(off)).toEqual(sent(on))
    expect(off.landed).toEqual(on.landed)
  })

  it('the overlay is never sent to the helper: it is no command', async () => {
    const t = bench('always')
    t.answers.push(true)
    await t.access.plan('Write hello in Notepad', ['Notepad'])
    await t.access.screenshot()
    await t.access.click({ x: 200, y: 200 })
    expect(t.computer.sent.some((c) => /overlay|companion|scene/.test(c.cmd))).toBe(false)
  })
})
