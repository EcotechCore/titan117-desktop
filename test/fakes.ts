// Fakes for the network, the browser and speech, so tool tests run offline
// and still go through the real network policy.
import type { OverlayScene } from '../src/shared/screen-overlay'
import type { ComputerHelper, HelperEvent } from '../src/engine/lib/computer/helper'
import { builtInLevel, type ComputerSettings } from '../src/engine/lib/computer/levels'
import { coveredByYes, FINAL_STEP } from '../src/engine/lib/final-step'
import { createComputerHost, type ComputerHost } from '../src/engine/lib/computer/service'
import type { BrowserAccess, BrowserHost, PageView } from '../src/engine/lib/browser'
import type { RunResult } from '../src/engine/lib/automation/recorder'
import { PermissionError, type FileAccess } from '../src/engine/lib/folders'
import type { SpeechAccess } from '../src/engine/lib/speech'
import type { TaskNet } from '../src/engine/lib/web'

export interface FakeWeb {
  fetch: typeof fetch
  requests: { url: string; body: string | null }[]
  /** Pages by address; anything else is a 404. */
  pages: Map<string, string>
}

export function fakeWeb(pages: Record<string, string> = {}): FakeWeb {
  const requests: FakeWeb['requests'] = []
  const map = new Map(Object.entries(pages))
  const fake = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    requests.push({ url, body: typeof init?.body === 'string' ? init.body : null })
    const page = map.get(url)
    if (page === undefined)
      return new Response('Not found', { status: 404, headers: { 'content-type': 'text/plain' } })
    return new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8' } })
  }) as typeof fetch
  return { fetch: fake, requests, pages: map }
}

export interface FakeBrowser {
  host: BrowserHost
  opened: string[]
  clicked: string[]
  typed: { ref: string; text: string }[]
  labels: Map<string, string>
  /** What open() shows for an address. */
  pages: Map<string, string>
  /** What a download control hands over, by ref. */
  downloads: Map<string, { name: string; data: Buffer; url: string }>
}

/** A browser that checks every address and field with the task's network policy, like the real one. */
export function fakeBrowser(): FakeBrowser {
  const state: FakeBrowser = {
    opened: [],
    clicked: [],
    typed: [],
    labels: new Map(),
    pages: new Map(),
    downloads: new Map(),
    host: undefined as unknown as BrowserHost
  }
  let current = 'about:blank'
  const view = (): PageView => ({
    url: current,
    title: 'Fake page',
    text: state.pages.get(current) ?? 'A page.',
    controls: [...state.labels.entries()]
      .map(([ref, label]) => `[${ref}] button "${label}"`)
      .join('\n'),
    captcha: false
  })
  state.host = {
    forTask(_taskId: string, net: TaskNet): BrowserAccess {
      return {
        async open(url) {
          await net.check(url, null, 'navigate')
          state.opened.push(url)
          current = url
          return view()
        },
        view: async () => view(),
        label: async (ref) => state.labels.get(ref) ?? '',
        async click(ref) {
          state.clicked.push(ref)
          return view()
        },
        async type(ref, text) {
          await net.check(
            current === 'about:blank' ? 'https://page.example/' : current,
            text,
            'resource'
          )
          state.typed.push({ ref, text })
          return view()
        },
        select: async () => view(),
        back: async () => view(),
        async download(ref) {
          const file = state.downloads.get(ref)
          if (!file) throw new Error('Nothing downloaded.')
          state.clicked.push(ref)
          await net.check(file.url, null, 'resource')
          return file
        },
        async replay(recording, hooks) {
          await net.check(recording.url, null, 'navigate')
          state.opened.push(recording.url)
          current = recording.url
          let done = 0
          const result = (failed: string | null): RunResult => ({
            name: recording.name,
            passed: failed === null,
            done,
            failedStep: failed === null ? null : done + 1,
            error: failed,
            url: current,
            title: 'Fake page',
            ms: 1
          })
          for (const [i, step] of recording.steps.entries()) {
            hooks.onStep?.(i + 1, step.action)
            if (step.action === 'click') {
              const label = step.target.name ?? step.target.text ?? ''
              await hooks.beforeClick(label)
              state.clicked.push(label)
            }
            if (step.action === 'fill') state.typed.push({ ref: 'replay', text: step.value })
            if (step.action === 'fill_login') {
              if (!hooks.login(step.site))
                return result(`There is no saved login for ${step.site}.`)
              state.typed.push({ ref: 'login', text: step.field })
            }
            if (step.action === 'pause') await hooks.pause(step.note)
            done++
          }
          return result(null)
        }
      }
    },
    release: async () => undefined,
    close: async () => undefined
  }
  return state
}

/** Speech without models: "speaks" a tiny WAV and "hears" a fixed sentence. */
export function fakeSpeech(files: FileAccess): SpeechAccess {
  return {
    async speak(_text, path) {
      const header = Buffer.alloc(44)
      header.write('RIFF', 0)
      header.writeUInt32LE(36, 4)
      header.write('WAVE', 8)
      header.write('fmt ', 12)
      header.writeUInt32LE(16, 16)
      header.writeUInt16LE(1, 20)
      header.writeUInt16LE(1, 22)
      header.writeUInt32LE(16000, 24)
      header.writeUInt32LE(32000, 28)
      header.writeUInt16LE(2, 32)
      header.writeUInt16LE(16, 34)
      header.write('data', 36)
      header.writeUInt32LE(0, 40)
      await files.writeBytes(path, header)
      return { path, seconds: 0 }
    },
    async transcribe(path) {
      await files.readBytes(path)
      return 'hello from the recording'
    }
  }
}

export interface FakeControl {
  type: string
  name: string
  /** Where it is on the screen: left, top, width, height. */
  rect: [number, number, number, number]
  password?: boolean
  value?: string
  /** The control's own id, as UI Automation gives it. */
  id?: string
  /** UI Automation can't press or fill it: a replay has to click it. */
  noPattern?: boolean
  /** UI Automation presses it, and nothing is seen to change on the screen (decisions §90.10). */
  unseen?: boolean
  /** A list or drop-down: the items that can be chosen in it (decisions §105.9). */
  items?: string[]
}

export interface FakeWindow {
  hwnd: number
  title: string
  path: string
  product?: string
  original?: string
  /** Who signed the program; '' when it isn't signed. */
  signer?: string
  elevated?: boolean
  own?: boolean
  /** A packaged (Store) app's name for Windows. */
  aumid?: string
  rect: [number, number, number, number]
  controls: FakeControl[]
  /**
   * The app takes input sent straight to its window (decisions §90.10, §90.14); without it,
   * it ignores it: a posted click or drag shows nothing, and it has no field for a posted key.
   */
  direct?: boolean
  /** Not a window anyone works in: a notification, a tool window. Not listed among the apps. */
  tool?: boolean
  /** A window the task opened itself in an app the user is using (decisions §92.2). */
  byTask?: boolean
}

export interface FakeComputer {
  host: ComputerHost
  /** The helper itself, for a virtual machine built around it. */
  helper: ComputerHelper
  windows: FakeWindow[]
  /** What reached the mouse and keyboard: "click 10,20", "type hello", "key ctrl+s". */
  actions: string[]
  /** Every command the helper got, in order. */
  commands: string[]
  /** The window in front and the control with the focus. */
  front: number
  focused: FakeControl | null
  /** The helper can't make a picture of a spot. */
  noCrop?: boolean
  /** The lock screen is up, as the helper's `status` reports it. */
  locked?: boolean
  /** The user presses Cancel on the notice before a scheduled replay. */
  cancelNotice?: boolean
  /** How many screens there are (default one), and which the last screenshot asked for. */
  screens?: number
  /** The helper is keeping the screen ready (decisions §90.5), and how many frames it handed over. */
  watching?: boolean
  framesTaken?: number
  /** An older helper that can't keep frames: the task goes on with screenshots. */
  noFrames?: boolean
  /** An older helper that doesn't know input sent straight to a window. */
  noDirect?: boolean
  /** Called when an app ignored input sent straight to its window, before the fallback. */
  onIgnored?: () => void
  /** The tasks told to wait for the lock (true) and to go on (false), in order. */
  lockNotes: string[]
  /** Whether a task is using the desktop, each time it changed. */
  using: boolean[]
  /** Whether Titan117's own windows stepped aside (true) or came back, each time it changed (decisions §91.6). */
  asides: boolean[]
  /** The task's apps and their levels as the helper was last told, by path in small letters. */
  policy: Map<string, string>
  /** The user's own Never list as the helper was last told. */
  never: string[]
  /** The window the user's own last click or key went to (decisions §91.6). */
  usedByUser?: number
  /** The task's window that was last in front or acted on: the one brought back. */
  taskWindow?: number
  /** Windows won't let the task's window come back to the front. */
  stuckFront?: boolean
  /** An older helper that can't bring a window back. */
  noBringBack?: boolean
  /**
   * The helper lets the user keep working in other apps (decisions §90.14). Off, as it is
   * unless a test says so: an older helper, and the desktop as it was before.
   */
  background?: boolean
  /** The engine switched that on for the task that has the desktop. */
  backgroundOn?: boolean
  /** Whether the user's own mouse and keyboard are watched right now. */
  watchOn?: boolean
  /** What the last `watch` on said of pointer tolerance (decisions §100.12). */
  tolerance?: string
  /** Where the pointer is (decisions §100.10); none: the helper can't say. */
  pointerAt?: { x: number; y: number }
  /** What `hold` holds now (decisions §100.11). */
  holding: Set<string>
  /** How long ago the screen changed, newest first, as `frame` says it (decisions §100.9). */
  changedAgo?: number[]
  /**
   * The helper can keep the user's windows of an app apart from the task's (decisions
   * §92.2). Off unless a test says so: an older helper.
   */
  ownWindows?: boolean
  /** How the user is using the app windows, as the helper's hooks saw it: for `in-use`. */
  usage: { hwnd: number; front?: boolean; ago?: number }[]
  /** The user's own windows of the apps they are using: never the task's. */
  theirs: Set<number>
  /** The programs shared with the user that way, by path in small letters. */
  shared: Set<string>
  /** Each window of its own the task asked a program for, with what it was started with. */
  opened: { path: string; args: string[] }[]
  /** The program opens no second window, whatever it is started with. */
  noNewWindow?: boolean
  /** What the bar asked while a step needed the user's mouse and keyboard, in order. */
  needs: string[]
  /** An older helper: it can't say how long the user's hands have been off (decisions §99). */
  noIdle?: boolean
  /** What `idle` answers: the user's hands off anywhere, and off the task's windows (-1: never there). */
  idleMs?: number
  taskIdleMs?: number
  /** What the bar was told to say, in order. */
  bars: string[]
  /**
   * Every piece of input and the window it went to, in order: Titan's own (`by: 'titan'`)
   * and the user's (`by: 'user'`). For "nothing reaches a window it shouldn't".
   */
  landed: { by: 'titan' | 'user'; what: string; hwnd: number }[]
  /**
   * The user's own click or key in a window, as the real helper sees it
   * (helper/computer/Program.cs, `Watch`): it goes to that window, which comes to the
   * front, and it pauses the task when that is taking over.
   */
  user(kind: 'click' | 'key', hwnd: number): void
  /** The user used their own mouse, pressed Esc twice or clicked Stop. */
  emit(event: HelperEvent): void
  stopped: string[]
  settings: ComputerSettings
  /** Every command the helper was sent, with what it was sent with, in order. */
  sent: { cmd: string; args: Record<string, unknown> }[]
  /** What the host said to draw on the screen, in order (decisions §92.3). */
  scenes: OverlayScene[]
}

const inside = (r: [number, number, number, number], x: number, y: number): boolean =>
  x >= r[0] && y >= r[1] && x < r[0] + r[2] && y < r[1] + r[3]

/**
 * A desktop for tests. The helper here does what it is told and refuses
 * nothing, so every refusal a test sees was made by the engine.
 */
export function fakeComputer(windows: FakeWindow[] = []): FakeComputer {
  const listeners: ((event: HelperEvent) => void)[] = []
  const state: FakeComputer = {
    host: undefined as unknown as ComputerHost,
    helper: undefined as unknown as ComputerHelper,
    windows,
    actions: [],
    commands: [],
    front: windows[0]?.hwnd ?? 0,
    focused: null,
    holding: new Set(),
    emit: (event) => listeners.forEach((l) => l(event)),
    stopped: [],
    lockNotes: [],
    using: [],
    asides: [],
    policy: new Map(),
    never: [],
    needs: [],
    bars: [],
    landed: [],
    usage: [],
    theirs: new Set(),
    shared: new Set(),
    opened: [],
    user(kind, hwnd) {
      const w = state.windows.find((each) => each.hwnd === hwnd)
      if (!w) return
      if (kind === 'click') state.front = hwnd
      // A key goes to whatever is in front.
      const into = kind === 'click' ? w : (state.windows.find((e) => e.hwnd === state.front) ?? w)
      state.usedByUser = into.hwnd
      state.landed.push({ by: 'user', what: kind, hwnd: into.hwnd })
      if (!state.watchOn) return
      // While the user works in other apps, only input into one of the task's own windows
      // is taking over (decisions §90.14); before, any of it was.
      const tasks =
        !into.own &&
        !into.elevated &&
        state.policy.has(into.path.toLowerCase()) &&
        !state.theirs.has(into.hwnd)
      if (!state.backgroundOn || tasks)
        state.emit({ event: 'took-over', why: kind === 'click' ? 'mouse' : 'keyboard' })
    },
    sent: [],
    scenes: [],
    settings: {
      raised: [],
      never: [],
      taskLimitUsd: 1,
      model: null,
      lines: 'auto',
      goOn: false,
      overlay: 'tasks',
      pointer: 'standard',
      checks: 'auto'
    }
  }
  const describe = (w: FakeWindow): Record<string, unknown> => ({
    hwnd: w.hwnd,
    title: w.title,
    path: w.path,
    elevated: w.elevated ?? false,
    minimized: false,
    level: null,
    own: w.own ?? false,
    ...(w.aumid ? { aumid: w.aumid } : {}),
    ...(state.shared.has(w.path.toLowerCase())
      ? { whose: state.theirs.has(w.hwnd) ? 'user' : 'task' }
      : {}),
    left: w.rect[0],
    top: w.rect[1],
    width: w.rect[2],
    height: w.rect[3]
  })
  const control = (c: FakeControl, among: FakeControl[] = []): Record<string, unknown> => ({
    type: c.type,
    name: c.name,
    automationId: c.id ?? '',
    password: c.password ?? false,
    enabled: true,
    x: c.rect[0] + Math.floor(c.rect[2] / 2),
    y: c.rect[1] + Math.floor(c.rect[3] / 2),
    w: c.rect[2],
    h: c.rect[3],
    // Its place among the controls of its kind, as the real helper counts siblings.
    ...(among.includes(c)
      ? { index: among.filter((each) => each.type === c.type).indexOf(c) }
      : {}),
    ...(c.value && !c.password ? { value: c.value } : {})
  })
  /**
   * A numbered control found again by what the list remembered, the way the real helper
   * does it (helper/computer/Numbered.cs): refused when it is gone or isn't the same any more.
   */
  const again = (args: Record<string, unknown>): { w: FakeWindow; c: FakeControl } => {
    const more = ' Read the controls again.'
    const w = state.windows.find((each) => each.hwnd === args['hwnd'])
    if (!w) throw new PermissionError(`That control is gone: its window was closed.${more}`)
    const t = (args['target'] ?? {}) as {
      id?: string
      name?: string
      kind?: string
      index?: number
      x?: number
      y?: number
      password?: boolean
    }
    const name = t.name ?? ''
    const kin = w.controls.filter((c) => c.type === t.kind && (c.id ?? '') === (t.id ?? ''))
    let same = kin.filter((c) => c.name === name)
    if (!t.id && !name)
      same = same.filter((c) => inside(c.rect, Number(t.x), Number(t.y)) && !c.name)
    if (!same.length) {
      if (t.id && kin.length)
        throw new PermissionError(
          `That control has changed since the controls were read: it was "${name}" and is now "${kin[0].name}".${more}`
        )
      throw new PermissionError(
        `That control is gone: ${name ? `"${name}"` : 'it'} is no longer in the window.${more}`
      )
    }
    let c = same[0]
    if (same.length > 1) {
      const placed = same.find(
        (each) => w.controls.filter((o) => o.type === each.type).indexOf(each) === t.index
      )
      if (!placed)
        throw new PermissionError(
          `That control has changed since the controls were read: several are called that now.${more}`
        )
      c = placed
    }
    if ((c.password ?? false) !== (t.password ?? false))
      throw new PermissionError(
        `That control has changed since the controls were read: it is ${c.password ? 'a password field now' : 'no longer a password field'}.${more}`
      )
    return { w, c }
  }
  const helper: ComputerHelper = {
    async call<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      state.commands.push(cmd)
      state.sent.push({ cmd, args })
      const x = Number(args['x'])
      const y = Number(args['y'])
      const at = (): FakeWindow | undefined => state.windows.find((w) => inside(w.rect, x, y))
      // The user's own window of an app they are using is never the task's (decisions §92.2).
      const tasks = (w: FakeWindow | undefined): w is FakeWindow =>
        !!w &&
        !w.own &&
        !w.elevated &&
        state.policy.has(w.path.toLowerCase()) &&
        !state.theirs.has(w.hwnd)
      /** The task's own window at the point, whatever lies over it (decisions §90.14). */
      const taskAt = (px = x, py = y): FakeWindow | undefined => {
        // In the task's own order: the app it works in on top, as the real helper has it.
        const work = state.windows.find((w) => w.hwnd === Number(state.taskWindow))
        const own = state.windows.filter((w) => tasks(w))
        const order =
          work && tasks(work)
            ? [
                ...own.filter((w) => w.path === work.path),
                ...own.filter((w) => w.path !== work.path)
              ]
            : own
        return order.find((w) => inside(w.rect, px, py))
      }
      const windowOf = (hwnd: unknown): FakeWindow | undefined =>
        state.windows.find((w) => w.hwnd === Number(hwnd))
      const land = (what: string, w: FakeWindow | undefined): void => {
        if (w) state.landed.push({ by: 'titan', what, hwnd: w.hwnd })
      }
      /** The window the task works in, where it is. */
      const working = (): FakeWindow | undefined => {
        const front = windowOf(state.front)
        const remembered = windowOf(state.taskWindow)
        const target = tasks(remembered)
          ? remembered
          : state.windows.find((w) => tasks(w) && !w.tool)
        if (!tasks(front)) return target
        // While the user works in other apps: the window the task last opened or acted on,
        // not another of its apps that happens to be in front.
        if (!state.backgroundOn || !target) return front
        return front!.path === target.path ? front : target
      }
      /** The task's windows as one picture: the rectangle around them, at half size. */
      const picture = (): Record<string, unknown> => {
        const own = state.windows.filter((w) => tasks(w))
        if (!state.backgroundOn || own.length === 0) return {}
        const left = Math.min(...own.map((w) => w.rect[0]))
        const top = Math.min(...own.map((w) => w.rect[1]))
        const right = Math.max(...own.map((w) => w.rect[0] + w.rect[2]))
        const bottom = Math.max(...own.map((w) => w.rect[1] + w.rect[3]))
        return {
          left,
          top,
          screenWidth: right - left,
          screenHeight: bottom - top,
          width: (right - left) / 2,
          height: (bottom - top) / 2,
          windows: own.length,
          only: true
        }
      }
      const answer = (): Record<string, unknown> => {
        switch (cmd) {
          case 'facts': {
            const w = state.windows.find((each) => each.path === args['path'])
            return {
              original: w?.original ?? '',
              product: w?.product ?? '',
              signer: w?.signer ?? ''
            }
          }
          case 'hello':
            return {
              version: 1,
              hooks: true,
              vm: true,
              ...(state.background ? { background: 1 } : {}),
              ...(state.ownWindows ? { own: 1 } : {}),
              ...(state.noIdle ? {} : { seamless: 1 })
            }
          case 'idle':
            if (state.noIdle) throw new Error('Unknown command: idle')
            return { ms: state.idleMs ?? 60_000, task: state.taskIdleMs ?? -1 }
          case 'bar':
            state.bars.push(String(args['text'] ?? ''))
            return {}
          case 'in-use':
            if (!state.ownWindows) throw new Error('Unknown command: in-use')
            return {
              windows: state.usage.flatMap((u) => {
                const w = windowOf(u.hwnd)
                return w
                  ? [
                      {
                        hwnd: w.hwnd,
                        path: w.path,
                        title: w.title,
                        front: u.front === true,
                        ...(u.ago === undefined ? {} : { ago: u.ago })
                      }
                    ]
                  : []
              }),
              watched: 600_000
            }
          case 'own-window': {
            if (!state.ownWindows) throw new Error('Unknown command: own-window')
            const path = String(args['path']).toLowerCase()
            const of = state.windows.filter((w) => w.path.toLowerCase() === path)
            if (args['on'] === true) {
              const known = state.shared.has(path)
              state.shared.add(path)
              // What the task opened itself stays the task's.
              for (const w of of) if (!known || !w.byTask) state.theirs.add(w.hwnd)
            } else {
              state.shared.delete(path)
              for (const w of of) state.theirs.delete(w.hwnd)
            }
            return { theirs: of.filter((w) => state.theirs.has(w.hwnd)).length }
          }
          case 'open-own': {
            if (!state.ownWindows) throw new Error('Unknown command: open-own')
            const path = String(args['path'])
            state.opened.push({ path, args: ((args['args'] ?? []) as string[]).map(String) })
            const like = state.windows.find((w) => w.path.toLowerCase() === path.toLowerCase())
            if (state.noNewWindow || !like) return {}
            const fresh: FakeWindow = {
              ...like,
              hwnd: 1000 + state.opened.length,
              title: `New window - ${like.title}`,
              controls: like.controls.map((c) => ({ ...c })),
              byTask: true
            }
            // It opens behind the window the user is in: they get the front back at once.
            state.windows.splice(state.windows.indexOf(like) + 1, 0, fresh)
            state.taskWindow = fresh.hwnd
            return { window: describe(fresh) }
          }
          case 'background':
            if (!state.background) throw new Error('Unknown command: background')
            state.backgroundOn = args['on'] === true
            return { on: state.backgroundOn }
          case 'watch':
            state.watchOn = args['on'] === true
            if (args['on'] === true) state.tolerance = String(args['tolerance'] ?? 'standard')
            return {}
          case 'task-window': {
            const w = working()
            if (!w)
              throw new PermissionError(
                "None of this task's windows is open any more, so there is nothing to bring back to the front. Nothing was done."
              )
            return { window: describe(w) }
          }
          case 'need':
            state.needs.push(String(args['text']))
            return {}
          case 'shutdown':
            state.actions.push('shutdown')
            return {}
          case 'windows':
            return { windows: state.windows.filter((w) => !w.tool).map(describe) }
          case 'policy': {
            state.policy = new Map(
              ((args['apps'] ?? []) as { path: string; level: string }[]).map((a) => [
                a.path.toLowerCase(),
                a.level
              ])
            )
            state.never = ((args['never'] ?? []) as string[]).map((path) => path.toLowerCase())
            if (args['keep'] !== true) {
              state.taskWindow = undefined
              // Whose window is whose belonged to the task before.
              state.theirs.clear()
              state.shared.clear()
            }
            return { apps: state.policy.size }
          }
          case 'bring-back': {
            // The task's window back in front, the way the real helper does it
            // (helper/computer/Front.cs, decisions §91.6 and §90.14).
            if (state.noBringBack) throw new Error('Unknown command: bring-back')
            const take = args['take'] === true
            const approved = tasks
            /** The user is using that app: nothing is brought anywhere, and the engine asks them. */
            const busy = (w: FakeWindow): Record<string, unknown> => ({ busy: describe(w) })
            let inUse: FakeWindow | null = null
            const mayPushAside = (w: FakeWindow | undefined): boolean => {
              if (!w || w.own) return true
              if (w.elevated)
                throw new PermissionError(
                  'A window that runs as administrator is in front, which Titan117 never controls or pushes aside. Nothing was done.'
                )
              const using = !w.tool && state.usedByUser === w.hwnd
              if (using && take) return true
              if (using && state.backgroundOn) {
                inUse = w
                return false
              }
              const never =
                state.never.includes(w.path.toLowerCase()) ||
                builtInLevel({
                  path: w.path,
                  original: w.original ?? '',
                  product: w.product ?? '',
                  signer: w.signer ?? ''
                }) === 'never'
              if (never)
                throw new PermissionError(
                  `"${w.title}" is in front, and Titan117 never uses it or pushes it aside. Nothing was done.`
                )
              if (using)
                throw new PermissionError(
                  `You are using "${w.title}", which isn't one of this task's apps, so Titan117 didn't take the keyboard from it. Nothing was done.`
                )
              return true
            }
            const raise = (w: FakeWindow): Record<string, unknown> => {
              state.windows.splice(state.windows.indexOf(w), 1)
              state.windows.unshift(w)
              state.front = w.hwnd
              state.taskWindow = w.hwnd
              return { window: describe(w) }
            }
            if (args['x'] !== undefined && state.backgroundOn) {
              const front = windowOf(state.front)
              const theirs = !!front && !approved(front) && !front.own
              if (theirs && !mayPushAside(front)) return busy(inUse!)
              const there = at()
              const under = approved(there) ? there : taskAt()
              if (!under) return there ? { window: describe(there) } : {}
              if (under !== there && there && there.hwnd !== front?.hwnd && !mayPushAside(there))
                return busy(inUse!)
              if (under === there && !theirs) return { window: describe(there) }
              if (state.stuckFront) return there ? { window: describe(there) } : {}
              return raise(under)
            }
            if (args['x'] !== undefined) {
              const there = at()
              if (approved(there)) return { window: describe(there) }
              if (there && !there.own) {
                mayPushAside(there)
                // A real window of another app: the engine's to ask about.
                if (!there.tool) return { window: describe(there) }
              }
              const behind = state.windows.find((w) => approved(w) && inside(w.rect, x, y))
              if (!behind || state.stuckFront) return there ? { window: describe(there) } : {}
              return raise(behind)
            }
            const front = state.windows.find((w) => w.hwnd === state.front)
            if (approved(front)) {
              const work = working()
              if (!work || work.path === front!.path) {
                state.taskWindow = front!.hwnd
                return { window: describe(front) }
              }
              if (state.stuckFront)
                throw new PermissionError(
                  `Titan117 couldn't bring "${work.title}" to the front. Nothing was done.`
                )
              state.front = work.hwnd
              return { window: describe(work) }
            }
            if (!mayPushAside(front)) return busy(inUse!)
            const target =
              state.windows.find((w) => w.hwnd === state.taskWindow && approved(w)) ??
              state.windows.find((w) => approved(w) && !w.tool)
            if (!target)
              throw new PermissionError(
                "None of this task's windows is open any more, so there is nothing to bring back to the front. Nothing was done."
              )
            if (state.stuckFront)
              throw new PermissionError(
                `Titan117 couldn't bring "${target.title}" back to the front. Nothing was done.`
              )
            state.front = target.hwnd
            state.taskWindow = target.hwnd
            return { window: describe(target) }
          }
          case 'screenshot':
            // A screen of 2740×1540 shown at half size.
            return {
              jpeg: Buffer.from('a screenshot').toString('base64'),
              width: 1370,
              height: 770,
              screenWidth: 2740,
              screenHeight: 1540,
              left: 0,
              top: 0,
              windows: state.windows.length,
              screen: Number(args['screen'] ?? 1),
              screens: state.screens ?? 1,
              ...picture()
            }
          case 'frames':
            if (state.noFrames) throw new Error('Unknown command: frames')
            state.watching = args['on'] === true
            return { on: state.watching }
          case 'frame':
            if (!state.watching)
              throw new PermissionError(
                "The screen isn't being watched: no task is using the desktop."
              )
            state.framesTaken = (state.framesTaken ?? 0) + 1
            return {
              jpeg: Buffer.from(`a frame ${state.framesTaken}`).toString('base64'),
              width: 1370,
              height: 770,
              screenWidth: 2740,
              screenHeight: 1540,
              left: 0,
              top: 0,
              windows: state.windows.length,
              screen: 1,
              screens: state.screens ?? 1,
              seq: state.framesTaken,
              changed: true,
              waited: 0,
              age: 0,
              ...(state.changedAgo ? { changedAgo: state.changedAgo } : {}),
              ...picture()
            }
          case 'control-peek':
          case 'control-press':
          case 'control-fill': {
            const { w, c } = again(args)
            const found = { ...control(c, w.controls), hwnd: w.hwnd, window: describe(w) }
            // A control the task uses is in the window it works in (decisions §90.14).
            if (state.backgroundOn) state.taskWindow = w.hwnd
            if (cmd === 'control-peek') return found
            if (cmd === 'control-press') {
              // The helper's own word list: a final step nobody was asked about is refused,
              // unless the plan's yes covers it and the name is of a kind it covers (§91.4).
              const covered = args['covered'] === true && coveredByYes(c.name)
              if (FINAL_STEP.test(c.name) && args['asked'] !== true && !covered)
                throw new PermissionError(
                  `"${c.name}" is a final step (it may pay, order or delete) and the user wasn't asked. Nothing was pressed.`
                )
              if (!c.noPattern)
                state.actions.push(
                  `press ${c.name}${covered && args['asked'] !== true ? ' (not asked)' : ''}`
                )
              return {
                ...found,
                done: !c.noPattern,
                ...(c.noPattern ? {} : { effect: c.unseen ? 'unseen' : 'frame' })
              }
            }
            if (c.password)
              throw new PermissionError(
                'That is a password field. Titan117 never types into one: the user types it.'
              )
            if (!c.noPattern) state.actions.push(`fill ${c.name} ${String(args['text'])}`)
            return { ...found, done: !c.noPattern }
          }
          case 'status':
            return { paused: false, locked: state.locked ?? false }
          case 'window-at': {
            const w = state.backgroundOn ? taskAt() : at()
            return w ? { window: describe(w) } : {}
          }
          case 'foreground': {
            const w = state.windows.find((each) => each.hwnd === state.front)
            return w ? { window: describe(w) } : {}
          }
          case 'at': {
            const c = (state.backgroundOn ? taskAt() : at())?.controls.find((each) =>
              inside(each.rect, x, y)
            )
            return c ? control(c) : { type: 'Pane', name: '', password: false, enabled: true }
          }
          case 'crop':
            // A stand-in picture of the spot: a few bytes, the size asked for.
            return state.noCrop
              ? {}
              : {
                  jpeg: Buffer.from(`crop ${x},${y}`).toString('base64'),
                  width: Number(args['size']),
                  height: Number(args['size'])
                }
          case 'focused': {
            // Of a window that isn't in front, only a field of its own is known (decisions §90.14).
            const behind = args['hwnd'] !== undefined && Number(args['hwnd']) !== state.front
            if (
              behind &&
              !(state.focused && windowOf(args['hwnd'])?.controls.includes(state.focused))
            )
              return { behind: true }
            return state.focused ? { control: control(state.focused) } : {}
          }
          case 'controls': {
            const w = state.windows.find((each) => each.hwnd === args['hwnd'])
            return { controls: (w?.controls ?? []).map((c) => control(c, w!.controls)) }
          }
          case 'activate':
            // `quiet`: the user keeps working in other apps, so nothing comes to the front.
            if (!(args['quiet'] === true && state.backgroundOn)) state.front = Number(args['hwnd'])
            state.taskWindow = Number(args['hwnd'])
            return {}
          case 'launch':
            state.actions.push(
              `launch ${String(args['path'])}${args['aumid'] ? ` as ${String(args['aumid'])}` : ''}`
            )
            return {}
          case 'peek':
          case 'press':
          case 'fill': {
            // A recording's replay: the control is found again by its id, or its name and kind.
            const target = (args['target'] ?? {}) as { id?: string; name?: string; kind?: string }
            const wanted = String(args['path']).toLowerCase()
            for (const w of state.windows.filter((each) => each.path.toLowerCase() === wanted)) {
              const c = w.controls.find(
                (each) =>
                  (target.id && each.id === target.id) ||
                  (target.name &&
                    each.name === target.name &&
                    (!target.kind || each.type === target.kind))
              )
              if (!c) continue
              const found = { ...control(c), hwnd: w.hwnd }
              if (cmd === 'peek') return found
              if (cmd === 'press') {
                if (!c.noPattern) state.actions.push(`press ${c.name}`)
                return { ...found, done: !c.noPattern }
              }
              if (c.password && !args['secret'])
                throw new PermissionError(
                  'That is a password field: only the saved password for this app goes in it.'
                )
              if (args['secret'] && !c.password)
                throw new PermissionError(
                  "That isn't a password field any more: the saved password wasn't typed."
                )
              if (!c.noPattern)
                state.actions.push(
                  args['secret']
                    ? `fill ${c.name} with the saved password`
                    : `fill ${c.name} ${String(args['text'])}`
                )
              return { ...found, done: !c.noPattern }
            }
            throw new PermissionError(
              `Couldn't find "${target.name ?? target.id}" in the app's windows.`
            )
          }
          case 'record':
            state.actions.push(args['on'] ? `record ${String(args['text'])}` : 'record off')
            return {}
          case 'notice':
            state.actions.push(`notice ${String(args['text'])} ${String(args['seconds'])}s`)
            return { cancelled: state.cancelNotice ?? false }
          case 'click':
            state.actions.push(
              `click ${x},${y}${args['hold'] ? ` holding ${String(args['hold'])}` : ''}`
            )
            // The real mouse clicks whatever the screen shows there, and that window comes to the front.
            land('click', at())
            if (state.backgroundOn && at()) state.front = at()!.hwnd
            return {}
          case 'type':
            state.actions.push(`type ${String(args['text'])}`)
            // The real keys go to the window in front, whoever it belongs to.
            land('type', windowOf(state.front))
            return {}
          case 'key':
            state.actions.push(`key ${String(args['keys'])}`)
            land('key', windowOf(state.front))
            return {}
          // Posted to the task's own window (decisions §90.14): the pointer and the window in
          // front stay as they are. An app that ignores it shows nothing: "unseen".
          case 'click-direct':
          case 'drag-direct': {
            const w = taskAt()
            if (!state.backgroundOn || !w) return { done: false }
            if (cmd === 'drag-direct' && taskAt(Number(args['x2']), Number(args['y2'])) !== w)
              return { done: false }
            const c = w.controls.find((each) => inside(each.rect, x, y))
            const seen = w.direct === true && !c?.unseen
            const what =
              cmd === 'click-direct'
                ? `click-direct ${x},${y}`
                : `drag-direct ${x},${y} ${Number(args['x2'])},${Number(args['y2'])}`
            state.actions.push(w.direct ? what : `${what} (ignored)`)
            land(cmd, w)
            state.taskWindow = w.hwnd
            return { done: true, effect: seen ? 'frame' : 'unseen' }
          }
          case 'key-direct': {
            const w = windowOf(args['hwnd'])
            const keys = String(args['keys'])
            // In front already, a combination, or no field of its own to send it to: the real keys.
            if (
              !state.backgroundOn ||
              !w ||
              w.hwnd === state.front ||
              keys.includes('+') ||
              !w.direct
            )
              return { done: false }
            state.actions.push(`key-direct ${keys}`)
            land(cmd, w)
            return { done: true, effect: 'frame' }
          }
          // Straight to the window (decisions §90.10): the same checks as the real input, then
          // whether the app took it.
          case 'scroll-direct':
          case 'type-direct': {
            if (state.noDirect) throw new PermissionError(`Unknown command: ${cmd}`)
            const w =
              cmd === 'scroll-direct'
                ? state.backgroundOn
                  ? taskAt()
                  : at()
                : state.backgroundOn && args['hwnd'] !== undefined
                  ? windowOf(args['hwnd'])
                  : state.windows.find((e) => e.hwnd === state.front)
            if (cmd === 'type-direct' && state.focused?.password)
              throw new PermissionError(
                'That is a password field. Titan117 never types into one: the user types it.'
              )
            if (!w?.direct) {
              state.onIgnored?.()
              return { done: false }
            }
            state.actions.push(
              cmd === 'scroll-direct'
                ? `scroll-direct ${x},${y}`
                : `type-direct ${String(args['text'])}`
            )
            land(cmd, w)
            return { done: true, how: cmd === 'scroll-direct' ? 'pattern' : 'typed' }
          }
          case 'scroll':
            state.actions.push(
              `scroll ${x},${y}${args['hold'] ? ` holding ${String(args['hold'])}` : ''}`
            )
            land('scroll', at())
            return {}
          case 'drag':
            state.actions.push(`drag ${x},${y} ${Number(args['x2'])},${Number(args['y2'])}`)
            land('drag', at())
            return {}
          // Reach (decisions §100.10, §100.11).
          case 'pointer':
            return state.pointerAt ? { ...state.pointerAt } : {}
          case 'move':
            state.pointerAt = { x, y }
            state.actions.push(`move ${x},${y}`)
            return {}
          case 'hold':
          case 'release': {
            const what = args['mouse'] ? `mouse ${String(args['mouse'])}` : String(args['key'])
            state.actions.push(`${cmd} ${what}`)
            if (cmd === 'hold') state.holding.add(what)
            else state.holding.delete(what)
            return {}
          }
          case 'release-all': {
            const released = state.holding.size
            state.actions.push('release-all')
            state.holding.clear()
            return { released }
          }
          case 'inspect':
            return {
              jpeg: Buffer.from(`close-up ${x},${y}`).toString('base64'),
              width: Number(args['w']),
              height: Number(args['h'])
            }
          case 'control-select': {
            const { w, c } = again(args)
            const wanted = String(args['item'] ?? '').trim()
            const found = { ...control(c, w.controls), hwnd: w.hwnd, window: describe(w) }
            if (c.password)
              throw new PermissionError(
                'That is a password field. Titan117 never uses one: the user types it.'
              )
            const covered = args['covered'] === true && coveredByYes(wanted)
            if (FINAL_STEP.test(wanted) && args['asked'] !== true && !covered)
              throw new PermissionError(
                `"${wanted}" is a final step (it may pay, order or delete) and the user wasn't asked. Nothing was chosen.`
              )
            if (!c.items) return { ...found, done: false }
            const item = c.items.find((each) => each.toLowerCase() === wanted.toLowerCase())
            if (!item)
              throw new PermissionError(
                `It has no item called "${wanted}". Its first items: ${c.items.slice(0, 6).join(', ')}. Nothing was chosen.`
              )
            state.actions.push(`select ${c.name} ${item}`)
            return { ...found, item, done: true, how: 'select', effect: 'state' }
          }
          case 'control-focus': {
            const { w, c } = again(args)
            if (c.password)
              throw new PermissionError(
                'That is a password field. Titan117 never puts the keyboard in one: the user types it.'
              )
            if (!c.noPattern) {
              state.actions.push(`focus ${c.name}`)
              state.focused = c
            }
            return {
              ...control(c, w.controls),
              hwnd: w.hwnd,
              window: describe(w),
              done: !c.noPattern
            }
          }
          case 'open-address':
            state.actions.push(`open-address ${String(args['url'])}`)
            return {}
          case 'open-folder':
            state.actions.push(`open-folder ${String(args['path'])}`)
            return {}
          default:
            return {}
        }
      }
      return answer() as T
    },
    onEvent: (listener) => void listeners.push(listener),
    close: () => undefined
  }
  state.helper = helper
  state.host = createComputerHost({
    helper: () => helper,
    problem: () => null,
    settings: () => state.settings,
    own: () => ['C:\\Program Files\\Titan117\\Titan117.exe'],
    onStop: (taskId) => void state.stopped.push(taskId),
    onLocked: (taskId, locked) =>
      void state.lockNotes.push(`${taskId} ${locked ? 'waits' : 'goes on'}`),
    onUsing: (using) => void state.using.push(using),
    onAside: (aside) => void state.asides.push(aside),
    onOverlay: (scene) => void state.scenes.push(scene),
    lockPollMs: 20,
    stepSettleMs: 1,
    launchWaitMs: 50,
    resumeAfterMs: 40,
    idlePollMs: 5
  })
  return state
}

/** A small desktop: a notes app, a mail app, a browser, an editor, a terminal and a banking app. */
export function someWindows(): FakeWindow[] {
  return [
    {
      hwnd: 1,
      title: 'Notes',
      path: 'C:\\Apps\\Notes\\notes.exe',
      product: 'Notes',
      rect: [0, 0, 800, 600],
      controls: [
        { type: 'Edit', name: 'Text', rect: [0, 100, 800, 400] },
        { type: 'Button', name: 'Save', rect: [0, 0, 100, 40] },
        { type: 'Button', name: 'Delete note', rect: [100, 0, 100, 40] },
        { type: 'Button', name: '', rect: [200, 0, 100, 40] },
        {
          type: 'Edit',
          name: 'Password',
          rect: [300, 0, 100, 40],
          password: true,
          value: 'hunter2'
        }
      ]
    },
    {
      hwnd: 2,
      title: 'Inbox - Mail',
      path: 'C:\\Apps\\Mail\\mail.exe',
      product: 'Mail',
      rect: [800, 0, 800, 600],
      controls: [
        { type: 'Edit', name: 'To', rect: [800, 100, 400, 40] },
        { type: 'Button', name: 'Send', rect: [800, 0, 100, 40] }
      ]
    },
    {
      hwnd: 3,
      title: 'Example - Google Chrome',
      path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      product: 'Google Chrome',
      rect: [1600, 0, 800, 600],
      controls: [{ type: 'Button', name: 'Reload', rect: [1600, 0, 100, 40] }]
    },
    {
      hwnd: 4,
      title: 'project - Visual Studio Code',
      path: 'C:\\Apps\\VS Code\\Code.exe',
      product: 'Visual Studio Code',
      rect: [0, 600, 800, 600],
      controls: [{ type: 'Button', name: 'Explorer', rect: [0, 600, 100, 40] }]
    },
    {
      hwnd: 5,
      title: 'Windows PowerShell',
      path: 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe',
      product: 'Windows PowerShell',
      rect: [800, 600, 800, 600],
      controls: []
    },
    {
      hwnd: 6,
      title: 'My Bank',
      path: 'C:\\Apps\\MyBank\\client.exe',
      product: 'MyBank Online Banking',
      rect: [1600, 600, 800, 600],
      controls: [{ type: 'Button', name: 'Accounts', rect: [1600, 600, 100, 40] }]
    }
  ]
}
