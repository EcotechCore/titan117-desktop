// Computer use without the questions (decisions §99). The owner pressed the talk key, said
// "open the Edge browser", and got two tasks, Titan's own browser instead of Edge, and
// cards about the mouse. Now: one press is one task; a spoken task is a desktop task, done
// in the user's own apps; and only paying, ordering and deleting ask, unless the user
// switches "ask before taking the mouse and keyboard" on.
import { afterEach, describe, expect, it } from 'vitest'
import type { ChatMessage } from '../src/shared/protocol'
import {
  ALL_PROTECTIONS,
  DEFAULT_PROTECTIONS,
  NO_PROTECTIONS,
  PROTECTION_KEYS,
  readProtections,
  type Protections
} from '../src/shared/protections'
import { agentMayUse, BUILT_IN_AGENTS, TITAN } from '../src/engine/lib/agents'
import { PAUSED_CONTINUING } from '../src/engine/lib/computer/companion'
import { cantUseDesktop, helperProblem, NO_DESKTOP } from '../src/engine/lib/computer/helper'
import {
  TOOK_OVER_LOG,
  waitingFor,
  type ComputerAccess,
  type TaskSays
} from '../src/engine/lib/computer/service'
import { PermissionError } from '../src/engine/lib/folders'
import { systemPrompt } from '../src/engine/runtime'
import {
  asksOwnBrowser,
  createToolChoice,
  FIND_TOOL,
  namesInstalledBrowser
} from '../src/engine/tool-choice'
import { builtInTools } from '../src/engine/tools'
import { computerPanel, heardIn } from '../src/renderer/src/computer-panel-lib'
import {
  createTalk,
  LONGEST_MS,
  NOTHING_MS,
  QUIET_MS,
  wireTalkKey,
  type Talk
} from '../src/renderer/src/talk'
import type { Recording } from '../src/renderer/src/voice'
import { readScene } from '../src/shared/screen-overlay'
import { fakeBrowser, fakeComputer, someWindows, type FakeComputer, type FakeWindow } from './fakes'
import { call, MODEL, scripted, tempFolder, testEngine, until, type TestEngine } from './helpers'

const NOTES = 1
const MAIL = 2
const TITAN_WINDOW = 9

const user = (text: string): ChatMessage => ({ role: 'user', text })
const titanTools = builtInTools.filter((t) =>
  agentMayUse(
    BUILT_IN_AGENTS.find((a) => a.name === TITAN)!,
    t,
    { isPart: false }
  )
)

describe('one press of the talk key is one task', () => {
  /** The preload bridge: listening returns how to stop, as `ipcRenderer` does now. */
  function bridge(): { onPressed(l: () => void): () => void; press(): void; count(): number } {
    const listeners = new Set<() => void>()
    return {
      onPressed(listener) {
        listeners.add(listener)
        return () => void listeners.delete(listener)
      },
      press: () => listeners.forEach((l) => l()),
      count: () => listeners.size
    }
  }

  /** A controller whose microphone hears speech as soon as `speak` is called. */
  function controller(started: string[], hold?: Promise<void>): Talk & { speak(): void } {
    const recording: Recording = { level: () => 0.9, cancel: () => undefined, stop: async () => '' }
    let clock = 1000
    let tick: (() => void) | null = null
    const talk = createTalk({
      record: async () => recording,
      transcribe: async () => {
        await hold
        return 'open the Edge browser'
      },
      start: (text) => void started.push(text),
      sound: () => undefined,
      show: () => undefined,
      now: () => clock,
      every: (run) => {
        tick = run
        return () => {
          tick = null
        }
      }
    })
    return Object.assign(talk, {
      speak() {
        clock += 500
        tick?.()
      }
    })
  }

  it('starts one task after the window mounted twice (React StrictMode in pnpm dev)', async () => {
    const keys = bridge()
    const started: string[] = []
    // Mounted, undone, mounted again: what React does to a mount effect in development.
    const first = controller(started)
    const undo = wireTalkKey(keys, first, () => true)
    undo()
    const second = controller(started)
    wireTalkKey(keys, second, () => true)
    expect(keys.count()).toBe(1)
    keys.press()
    await new Promise((r) => setTimeout(r, 0))
    // Only the controller that is still mounted listens.
    expect(first.state()).toBe('off')
    expect(second.state()).toBe('listening')
    first.speak()
    second.speak()
    keys.press()
    await until(() => started.length > 0)
    await new Promise((r) => setTimeout(r, 10))
    expect(started).toEqual(['open the Edge browser'])
  })

  it('starts nothing from a press while the words are becoming text', async () => {
    const keys = bridge()
    const started: string[] = []
    let release: () => void = () => undefined
    const talk = controller(started, new Promise<void>((r) => (release = r)))
    wireTalkKey(keys, talk, () => true)
    keys.press()
    await until(() => talk.state() === 'listening')
    await new Promise((r) => setTimeout(r, 0))
    talk.speak()
    keys.press()
    await until(() => talk.state() === 'transcribing')
    // Pressed again, and again: nothing new is listened to, and nothing is started twice.
    keys.press()
    keys.press()
    expect(talk.state()).toBe('transcribing')
    release()
    await until(() => talk.state() === 'off')
    expect(started).toEqual(['open the Edge browser'])
  })

  it('ignores a second press while the microphone is still opening, except to stop', async () => {
    const started: string[] = []
    let open: (r: Recording) => void = () => undefined
    let opened = 0
    const talk = createTalk({
      record: () => {
        opened++
        return new Promise<Recording>((r) => (open = r))
      },
      transcribe: async () => 'hello',
      start: (text) => void started.push(text),
      sound: () => undefined,
      show: () => undefined,
      every: () => () => undefined
    })
    const first = talk.press()
    await talk.press()
    await talk.press()
    open({ level: () => 0, cancel: () => undefined, stop: async () => '' })
    await first
    expect(opened).toBe(1)
    expect(talk.state()).toBe('off')
    expect(started).toEqual([])
  })

  it('does nothing before the engine is there', () => {
    const keys = bridge()
    const started: string[] = []
    const talk = controller(started)
    wireTalkKey(keys, talk, () => false)
    keys.press()
    expect(talk.state()).toBe('off')
  })

  it('listens longer: 4 s of quiet, 12 s for nothing, 2 minutes at most', () => {
    expect(QUIET_MS).toBe(4000)
    expect(NOTHING_MS).toBe(12_000)
    expect(LONGEST_MS).toBe(120_000)
  })
})

describe('a spoken task is a desktop task', () => {
  const names = (desktop: boolean, ...said: string[]): string[] =>
    createToolChoice(titanTools, { local: false, desktop })
      .specs(said.map(user))
      .map((t) => t.name)

  it('is shown the computer tools and not Titan’s own browser', () => {
    const shown = names(true, 'open the Edge browser')
    expect(shown).toEqual(expect.arrayContaining(['computer_apps', 'computer_plan']))
    expect(shown.filter((n) => n.startsWith('browser_'))).toEqual([])
    // Whatever was said: "the browser", Google, a login.
    for (const words of ['open the browser and google cats', 'log in to my site', 'hello'])
      expect(
        names(true, words).filter((n) => n.startsWith('browser_')),
        words
      ).toEqual([])
    expect(names(true, 'hello')).toContain('computer_plan')
  })

  it('does not list or find Titan’s own browser either', () => {
    const choice = createToolChoice(titanTools, { local: false, desktop: true })
    const find = choice.specs([user('open Edge')]).find((t) => t.name === FIND_TOOL)!
    expect(find.description).not.toMatch(/browser_open/)
    const found = choice.find({ tools: ['browser'] })
    expect(found.names).toEqual([])
    expect(found.output).toMatch(/Titan's own browser is not used in this task/)
  })

  it('gets Titan’s own browser back when the user asks for it in words', () => {
    expect(names(true, 'open example.com in Titan’s browser')).toContain('browser_open')
    expect(names(true, 'use your own browser for this')).toContain('browser_open')
    expect(asksOwnBrowser('use the built-in browser')).toBe(true)
    expect(asksOwnBrowser('open the Edge browser')).toBe(false)
  })

  it('in any task, a named installed browser or app shows the computer tools', () => {
    for (const words of [
      'open the Edge browser',
      'open facebook in chrome',
      'Open Microsoft Edge and go to example.com',
      'check my mail in Firefox',
      'use Brave for this',
      'open the Spotify app',
      'find the invoice on my laptop',
      'do it on my computer'
    ])
      expect(names(false, words), words).toContain('computer_plan')
    // And those words don't bring Titan's own browser beside it.
    expect(names(false, 'open the Edge browser')).not.toContain('browser_open')
    expect(names(false, 'open facebook in chrome')).not.toContain('browser_open')
  })

  it('knows a browser from a plain word', () => {
    expect(namesInstalledBrowser('open Edge')).toBe(true)
    expect(namesInstalledBrowser('in the Opera browser')).toBe(true)
    expect(namesInstalledBrowser('an edge case in the report')).toBe(false)
    expect(namesInstalledBrowser('tickets for the opera')).toBe(false)
    expect(namesInstalledBrowser('a brave decision')).toBe(false)
  })

  it('leaves a web search and Titan’s own browser as they were in a typed task', () => {
    const search = names(false, 'search the web for the best CRM for dentists')
    expect(search).toContain('web_search')
    expect(search).not.toContain('computer_plan')
    expect(names(false, 'fill in the web form on example.com')).toContain('browser_open')
    expect(names(false, 'search on Google for cats')).toContain('browser_open')
  })

  it('tells the model whose browser a named browser is', () => {
    const typed = systemPrompt([])
    expect(typed).toMatch(/A browser the user names \(Edge, Chrome, Firefox, Brave, Opera\)/)
    expect(typed).toMatch(/their own installed app with their own sign-ins/)
    expect(typed).toMatch(/browser_open is Titan's own separate browser/)
    expect(typed).not.toMatch(/spoke this task with the talk key/)
    expect(systemPrompt([], { desktop: true })).toMatch(/spoke this task with the talk key/)
  })
})

describe('through the engine', () => {
  let engine: TestEngine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })

  type Turn = { text?: string; toolCalls?: { name: string; input: Record<string, unknown> }[] }
  const toolNames = (body: Record<string, unknown>): string[] =>
    ((body.tools as { function?: { name: string } }[] | undefined) ?? []).flatMap((t) =>
      t.function ? [t.function.name] : []
    )

  async function run(
    turns: Turn[],
    body: Record<string, unknown>,
    more: {
      protections?: Protections
      computer?: FakeComputer | null
      /** Run as the model is asked for its turn number `at` (from 0): between two steps. */
      between?: { at: number; do(computer: FakeComputer): void }
    } = {}
  ): Promise<{
    taskId: string
    cards: string[]
    shown: string[][]
    computer: FakeComputer
    answer: string
    log: { kind: string; tool: string | null; summary: string }[]
    task: { desktop?: boolean; status: string }
  }> {
    const computer = more.computer ?? fakeComputer(someWindows())
    if (more.computer === undefined) computer.background = true
    const all = [...turns, { text: 'Done.' }]
    const model = scripted((_body, n) => {
      if (more.between?.at === n) more.between.do(computer)
      return all[Math.min(n, all.length - 1)]!
    })
    engine = await testEngine({
      fetch: model.fetch,
      browser: fakeBrowser().host,
      folder: tempFolder(),
      ...(more.computer === null ? {} : { computer: computer.host }),
      protections: more.protections ?? DEFAULT_PROTECTIONS
    })
    const made = await call(engine, 'POST', '/v1/tasks', { model: MODEL, ...body })
    const taskId = made.body.task.id as string
    const cards: string[] = []
    await until(async () => {
      const pending = engine!.parts.store.listApprovals({ taskId, status: 'pending' })[0]
      if (pending) {
        cards.push(pending.summary)
        await call(engine!, 'POST', `/v1/approvals/${pending.id}`, { answer: 'approve' })
        return false
      }
      return !engine!.parts.runtime.isRunning(taskId)
    }, 20_000)
    const detail = (await call(engine, 'GET', `/v1/tasks/${taskId}`)).body
    const messages = detail.messages as { message: { role: string; text?: string } }[]
    return {
      taskId,
      cards,
      shown: model.requests.map((r) => toolNames(r.body)),
      computer,
      answer: messages.filter((m) => m.message.role === 'assistant').at(-1)?.message.text ?? '',
      log: detail.activity,
      task: detail.task
    }
  }

  const plan = { name: 'computer_plan', input: { plan: 'Save the note', apps: ['Notes'] } }
  const look = { name: 'computer_look', input: {} }
  const save = { name: 'computer_click', input: { control: 2 } }
  const remove = { name: 'computer_click', input: { control: 3 } }
  const steps: Turn[] = [
    { toolCalls: [plan] },
    { toolCalls: [look] },
    { toolCalls: [save] },
    { toolCalls: [remove] }
  ]

  it('a heard task sees the computer tools and not the browser tools', async () => {
    const t = await run([{ text: 'On it.' }], {
      text: 'open the Edge browser',
      heard: true,
      computer: true
    })
    expect(t.task.desktop).toBe(true)
    expect(t.shown[0]).toEqual(expect.arrayContaining(['computer_apps', 'computer_plan']))
    expect(t.shown[0]!.filter((n) => n.startsWith('browser_'))).toEqual([])
  })

  it('a typed "open the Edge browser" sees the computer tools too', async () => {
    const t = await run([{ text: 'On it.' }], { text: 'open the Edge browser' })
    expect(t.task.desktop).toBeUndefined()
    expect(t.shown[0]).toContain('computer_plan')
    expect(t.shown[0]).not.toContain('browser_open')
  })

  it('"search the web for X" still uses web search', async () => {
    const t = await run(
      [{ toolCalls: [{ name: 'web_search', input: { query: 'best CRM' } }] }],
      { text: 'search the web for the best CRM' },
      { protections: NO_PROTECTIONS }
    )
    expect(t.shown[0]).toContain('web_search')
    expect(t.shown[0]).not.toContain('computer_plan')
    expect(t.log.some((a) => a.tool === 'web_search')).toBe(true)
  })

  it('a task from a paired device is never a desktop task', async () => {
    const t = await run([{ text: 'On it.' }], {
      text: 'open the Edge browser',
      computer: true,
      startedFrom: 'device'
    })
    expect(t.task.desktop).toBeUndefined()
  })

  it('with the defaults, a heard task reaches the end with no card but the one for deleting', async () => {
    const t = await run(steps, {
      text: 'save the note, then delete it',
      heard: true,
      computer: true
    })
    expect(t.cards).toHaveLength(1)
    expect(t.cards[0]).toMatch(/Delete note/)
    expect(t.computer.actions).toEqual(['press Save', 'press Delete note'])
    expect(t.task.status).toBe('done')
  })

  it('with the defaults, a typed task does too', async () => {
    const t = await run(steps, { text: 'save the note in Notes, then delete it' })
    expect(t.cards).toHaveLength(1)
    expect(t.cards[0]).toMatch(/Delete note/)
    expect(t.computer.actions).toEqual(['press Save', 'press Delete note'])
  })

  it('with the defaults, the user taking over pauses it and it goes on by itself, with no card', async () => {
    const computer = fakeComputer(someWindows().map((w) => ({ ...w, direct: true })))
    computer.background = true
    const t = await run(
      [{ toolCalls: [plan] }, { toolCalls: [look] }, { toolCalls: [look] }, { toolCalls: [save] }],
      { text: 'save the note', heard: true, computer: true },
      {
        computer,
        // After the plan and the first look: the user clicks in the window Titan is using.
        between: { at: 2, do: (c) => c.user('click', NOTES) }
      }
    )
    expect(t.cards).toEqual([])
    expect(t.computer.needs).toContain(PAUSED_CONTINUING)
    expect(t.log.map((a) => a.summary)).toContain(TOOK_OVER_LOG)
    expect(t.computer.actions).toEqual(['press Save'])
    expect(t.task.status).toBe('done')
  })

  it('with the switch on, the same takeover asks', async () => {
    const computer = fakeComputer(someWindows().map((w) => ({ ...w, direct: true })))
    computer.background = true
    const t = await run(
      [{ toolCalls: [plan] }, { toolCalls: [look] }, { toolCalls: [look] }, { toolCalls: [save] }],
      { text: 'save the note', heard: true, computer: true },
      {
        computer,
        protections: { ...DEFAULT_PROTECTIONS, mouseKeyboard: true },
        // After the plan and the first look: the user clicks in the window Titan is using.
        between: { at: 2, do: (c) => c.user('click', NOTES) }
      }
    )
    expect(t.cards.some((c) => /Paused: you took over/.test(c))).toBe(true)
  })

  it('a task a paired device started still asks, whatever the switch says', async () => {
    const computer = fakeComputer(someWindows().map((w) => ({ ...w, direct: true })))
    computer.background = true
    const t = await run(
      [{ toolCalls: [plan] }, { toolCalls: [look] }, { toolCalls: [look] }, { toolCalls: [save] }],
      { text: 'save the note in Notes', startedFrom: 'device' },
      {
        computer,
        // After the plan and the first look: the user clicks in the window Titan is using.
        between: { at: 2, do: (c) => c.user('click', NOTES) }
      }
    )
    expect(t.cards.some((c) => /Paused: you took over/.test(c))).toBe(true)
    expect(t.computer.needs).not.toContain(PAUSED_CONTINUING)
  })

  it('says so in one sentence when this copy has no desktop helper, and does nothing else', async () => {
    const t = await run(
      [
        { toolCalls: [plan] },
        { toolCalls: [{ name: 'browser_open', input: { url: 'https://example.com' } }] }
      ],
      { text: 'open the Edge browser', heard: true, computer: true },
      { computer: null }
    )
    expect(t.answer.startsWith(NO_DESKTOP)).toBe(true)
    // The reason is this platform's own: missing on Windows, Windows only elsewhere.
    expect(t.answer).toBe(helperProblem(null))
    expect(t.answer.split('\n')).toHaveLength(1)
    // It stopped there: the model was not asked again, so it never reached for the browser.
    expect(t.shown).toHaveLength(1)
    expect(t.log.some((a) => a.tool === 'browser_open')).toBe(false)
    expect(t.task.status).toBe('done')
  })
})

describe('why the desktop helper can’t be used', () => {
  it('is one sentence that names this copy and the reason', () => {
    const missing = helperProblem(null, 'win32')!
    expect(missing.startsWith(`${NO_DESKTOP}: `)).toBe(true)
    expect(helperProblem('C:\\nowhere\\titan-computer.exe', 'win32')).toBe(missing)
    expect(helperProblem(null, 'darwin')).toMatch(/works on Windows only/)
    expect(cantUseDesktop(`Refused: ${missing}`)).toBe(missing)
    expect(cantUseDesktop('Refused: Excel is never used by Titan117.')).toBeNull()
  })
})

describe('the protection switch', () => {
  it('is off by default, on with "Turn all on", and read like the others', () => {
    expect(PROTECTION_KEYS).toContain('mouseKeyboard')
    expect(DEFAULT_PROTECTIONS.mouseKeyboard).toBe(false)
    expect(ALL_PROTECTIONS.mouseKeyboard).toBe(true)
    expect(NO_PROTECTIONS.mouseKeyboard).toBe(false)
    expect(readProtections({}).mouseKeyboard).toBe(false)
    expect(readProtections({ mouseKeyboard: true }).mouseKeyboard).toBe(true)
    expect(Object.keys(DEFAULT_PROTECTIONS).filter((k) => DEFAULT_PROTECTIONS[k as never])).toEqual(
      ['payOrderDelete']
    )
  })
})

describe('the mouse and keyboard, in the desktop service', () => {
  const titan = (): FakeWindow => ({
    hwnd: TITAN_WINDOW,
    title: 'Titan117',
    path: 'C:\\Program Files\\Titan117\\Titan117.exe',
    product: 'Titan117',
    own: true,
    rect: [2500, 0, 200, 200],
    controls: []
  })
  const desk = (): FakeWindow[] => [
    ...someWindows().map((w) => (w.hwnd === NOTES ? { ...w, direct: true } : w)),
    titan()
  ]

  interface Bench {
    computer: FakeComputer
    access: ComputerAccess
    answers: boolean[]
    asked: string[]
    kinds: (string | undefined)[]
    logged: string[]
    paused: number
  }

  function task(computer: FakeComputer, handsFree: boolean, said: string[] = []): Bench {
    const bench: Bench = {
      computer,
      access: undefined as unknown as ComputerAccess,
      answers: [],
      asked: [],
      kinds: [],
      logged: [],
      paused: 0
    }
    const says: TaskSays = {
      said: () => said,
      log: (line) => void bench.logged.push(line),
      handsFree: () => handsFree,
      paused: () => void bench.paused++,
      heard: () => 'write a note'
    }
    bench.access = computer.host.forTask(
      't1',
      async (summary, _elsewhere, _picture, kind) => {
        bench.asked.push(summary)
        bench.kinds.push(kind)
        return bench.answers.shift() ?? false
      },
      says
    )
    return bench
  }

  /** Notes approved, the user at work in Mail. */
  async function beside(handsFree: boolean, setup?: (c: FakeComputer) => void): Promise<Bench> {
    const computer = fakeComputer(desk())
    computer.background = true
    setup?.(computer)
    const t = task(computer, handsFree)
    t.answers.push(true)
    await t.access.plan('Write a note', ['Notes'])
    await t.access.open('Notes')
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
  const text = (computer: FakeComputer): string | undefined =>
    computer.scenes.at(-1)?.companion?.text

  describe('taking them for a step (was: "Let Titan take them now?")', () => {
    it('takes them at once and writes it down, with the switch off', async () => {
      const t = await beside(true)
      const done = await t.access.key('ctrl+s')
      expect(done).toBe('Pressed ctrl+s in Notes (Notes was brought back to the front first)')
      expect(t.asked).toHaveLength(1)
      expect(t.computer.needs).toEqual([])
      expect(t.computer.front).toBe(NOTES)
      expect(t.logged.join('\n')).toMatch(
        /Titan took the mouse and keyboard for its next step while you were using Mail/
      )
    })

    it('asks first with the switch on', async () => {
      const t = await beside(false)
      t.answers.push(true)
      await t.access.key('ctrl+s')
      expect(t.asked[1]).toMatch(/Let Titan take them now\?/)
      expect(t.kinds[1]).toBe('pause')
      expect(t.computer.needs).toEqual(['Titan needs your mouse and keyboard'])
    })
  })

  describe('the user takes over (was: "Let Titan continue?")', () => {
    it('pauses at once, and goes on by itself once their hands were off for 1.5 seconds', async () => {
      const t = await beside(true)
      // Their hands are still on it: nothing goes on.
      t.computer.taskIdleMs = 0
      t.computer.user('click', NOTES)
      expect(text(t.computer)).toBe(PAUSED_CONTINUING)
      const clicking = t.access.click({ x: 100, y: 100 })
      await until(() => t.computer.needs.includes(PAUSED_CONTINUING))
      await new Promise((r) => setTimeout(r, 60))
      expect(t.computer.actions).toEqual([])
      // And now they are off.
      t.computer.taskIdleMs = 5_000
      await clicking
      expect(t.asked).toHaveLength(1)
      expect(t.computer.actions).toEqual(['click-direct 200,200'])
      expect(t.logged).toContain(TOOK_OVER_LOG)
      // The step is marked as one that paused: the model looks again before the next.
      expect(t.paused).toBe(1)
      expect(text(t.computer)).not.toBe(PAUSED_CONTINUING)
    })

    it('counts only their input into the task’s windows while they work in other apps', async () => {
      const t = await beside(true)
      // Busy in Mail the whole time (never quiet anywhere), but off the task's window.
      t.computer.idleMs = 0
      t.computer.taskIdleMs = 4_000
      t.computer.user('click', NOTES)
      await t.access.click({ x: 100, y: 100 })
      expect(t.asked).toHaveLength(1)
      expect(t.computer.actions).toEqual(['click-direct 200,200'])
    })

    it('still stops on Esc twice, or the bar’s Stop, while it waits', async () => {
      const t = await beside(true)
      t.computer.taskIdleMs = 0
      t.computer.user('click', NOTES)
      const clicking = refused(t.access.click({ x: 100, y: 100 }))
      await until(() => t.computer.needs.includes(PAUSED_CONTINUING))
      t.computer.emit({ event: 'stop', why: 'esc' })
      expect(await clicking).toMatch(/The user stopped this/)
      expect(t.computer.stopped).toEqual(['t1'])
      expect(t.computer.actions).toEqual([])
      expect(t.asked).toHaveLength(1)
    })

    it('goes on at once from the bar’s Continue', async () => {
      const t = await beside(true)
      t.computer.taskIdleMs = 0
      t.computer.user('click', NOTES)
      const clicking = t.access.click({ x: 100, y: 100 })
      await until(() => t.computer.needs.includes(PAUSED_CONTINUING))
      t.computer.emit({ event: 'continue', why: 'button' })
      await clicking
      expect(t.computer.actions).toEqual(['click-direct 200,200'])
      expect(t.asked).toHaveLength(1)
    })

    it('asks with the switch on', async () => {
      const t = await beside(false)
      t.computer.user('click', NOTES)
      t.answers.push(true)
      await t.access.click({ x: 100, y: 100 })
      expect(t.asked[1]).toMatch(
        /Paused: you took over the mouse or keyboard\. Let Titan continue\?/
      )
      expect(t.kinds[1]).toBe('pause')
      expect(t.computer.needs).toEqual([])
      expect(t.paused).toBe(0)
    })

    it('asks with an older helper, which can’t say when their hands are off', async () => {
      const t = await beside(true, (c) => {
        c.noIdle = true
      })
      t.computer.user('click', NOTES)
      t.answers.push(true)
      await t.access.click({ x: 100, y: 100 })
      expect(t.asked[1]).toMatch(/Paused: you took over/)
    })
  })

  describe('a one-window app the user is using (was: "Go on when you’re done")', () => {
    /** The user is typing in Notes, which can't open a second window. */
    function typing(handsFree: boolean): Bench {
      const computer = fakeComputer(desk())
      computer.background = true
      computer.ownWindows = true
      // Used a moment ago: within the fake's short "1.5 seconds".
      computer.usage = [{ hwnd: NOTES, front: true, ago: 5 }]
      return task(computer, handsFree, ['Write a note in Notes'])
    }

    it('waits without a card until they left it alone for 1.5 seconds, then takes it', async () => {
      const t = typing(true)
      t.answers.push(true)
      const planning = t.access.plan('Write a note', ['Notes'])
      await until(() => t.computer.bars.includes(waitingFor('Notes')))
      await new Promise((r) => setTimeout(r, 60))
      // Still theirs while they type.
      expect([...t.computer.theirs]).toEqual([NOTES])
      expect(text(t.computer)).toBe(waitingFor('Notes'))
      t.computer.usage = [{ hwnd: NOTES, front: true, ago: 4_000 }]
      await planning
      expect(t.asked).toHaveLength(1)
      expect(t.computer.theirs.size).toBe(0)
      expect(t.logged.join('\n')).toMatch(/You left Notes alone for 1.5 seconds, so Titan took it/)
      // The bar says what it is using again.
      expect(t.computer.bars.at(-1)).not.toBe(waitingFor('Notes'))
    })

    it('stops waiting when the user stops the task', async () => {
      const t = typing(true)
      t.answers.push(true)
      const planning = refused(t.access.plan('Write a note', ['Notes']))
      await until(() => t.computer.bars.includes(waitingFor('Notes')))
      t.computer.emit({ event: 'stop', why: 'esc' })
      expect(await planning).toMatch(/The user stopped this/)
      expect([...t.computer.theirs]).toEqual([NOTES])
    })

    it('asks with the switch on', async () => {
      const t = typing(false)
      t.answers.push(true, true)
      await t.access.plan('Write a note', ['Notes'])
      expect(t.asked[1]).toBe("I need Notes, which you're using. Go on when you're done.")
      expect(t.kinds[1]).toBe('wait')
    })
  })
})

describe('"Titan heard" stays while the task runs', () => {
  const heardLine = {
    at: 1,
    kind: 'tool' as const,
    tool: 'talk_key',
    summary: 'Titan heard: “open the Edge browser” (the talk key; the sound was not kept)'
  }
  const using = {
    role: 'assistant' as const,
    text: '',
    toolCalls: [{ id: 'c1', name: 'computer_look', input: {} }]
  }
  const detail = (
    status: 'running' | 'done',
    now: number
  ): Parameters<typeof computerPanel>[0] => ({
    task: { status, note: null, updatedAt: now },
    messages: [
      { id: 'm1', taskId: 't', createdAt: 0, message: user('open the Edge browser') },
      { id: 'm2', taskId: 't', createdAt: 2, message: using }
    ] as never,
    approvals: [],
    activity: [heardLine]
  })

  it('in the chat panel: long after six seconds, and gone when the task is done', () => {
    expect(heardIn([heardLine])).toBe('open the Edge browser')
    const late = 10 * 60_000
    expect(computerPanel(detail('running', 0), late)?.heard).toBe('open the Edge browser')
    expect(computerPanel(detail('done', late), late + 100)?.heard).toBeNull()
    // A typed task has no such line.
    expect(computerPanel({ ...detail('running', 0), activity: [] }, late)?.heard ?? null).toBeNull()
  })

  it('on the screen: with Titan’s mark, from the first step to the last', async () => {
    const computer = fakeComputer(someWindows())
    computer.background = true
    const access = computer.host.forTask('t1', async () => true, {
      said: () => ['open Notes'],
      heard: () => 'open the Notes app'
    })
    await access.plan('Write a note', ['Notes'])
    expect(computer.scenes.at(-1)?.companion?.heard).toBe('open the Notes app')
    await access.look()
    expect(computer.scenes.at(-1)?.companion?.heard).toBe('open the Notes app')
    await computer.host.release('t1', 'done')
    expect(computer.scenes.at(-1)?.companion?.heard).toBeUndefined()
    // The main process lets it through to the overlay, cut to size like any text.
    const checked = readScene({
      companion: { state: 'working', heard: 'x'.repeat(900) },
      marks: []
    })
    expect(checked.companion?.heard?.length).toBeLessThanOrEqual(200)
  })
})
