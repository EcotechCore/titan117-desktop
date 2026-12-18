/**
 * Computer use on the user's own desktop (decisions §89). One task at a time
 * may use the desktop, and only inside the apps the user approved on the plan
 * card, each at its level. Everything here is called through the permission
 * layer's tools; the helper checks the window again before every action.
 *
 *   - the plan card: what will be done and in which apps, once;
 *   - after that, looking, clicking and typing in those apps run;
 *   - a control that sends, pays, deletes or publishes, and a control whose
 *     name can't be read, ask every time, on the laptop only;
 *   - an app that wasn't on the card asks before it is used;
 *   - the user's own mouse or keyboard pauses it; Esc twice or Stop ends it.
 */
import { PermissionError } from '../folders'
import {
  describeStep,
  fillVariables,
  type DesktopEvent,
  type RecordedApp,
  type Recording,
  type RunResult
} from '../automation/recorder'
import { FINAL_STEP, passesUnasked } from '../final-step'
import type { ComputerAppView } from '../../../shared/protocol'
import type { ComputerHelper } from './helper'
import {
  appName,
  builtInLevel,
  canRaise,
  isBrowser,
  levelFor,
  levelWords,
  raiseWarning,
  reachWarning,
  type AppFacts,
  type AppLevel,
  type ComputerSettings
} from './levels'

export interface ComputerPicture {
  mime: 'image/jpeg'
  width: number
  height: number
  data: Buffer
  /**
   * A frame of the always-ready screen (decisions §90.5): held in memory only, for the
   * task's model steps, and never written to disk.
   */
  frame?: true
}

/** What a click did, in words, with a small picture of the spot for the activity log (§89.10). */
export interface ClickDone {
  text: string
  /** Taken just before the click, inside the approved app only; none when it couldn't be taken. */
  crop?: ComputerPicture
}

/**
 * A card's answer. The plan card's may also say that the user ticked "Don't ask for final
 * steps in this task" (decisions §90.13); only the laptop's own window can say so.
 */
export type CardAnswer = boolean | { yes: boolean; unaskedFinal?: boolean }

/** The words of the plan card's box and its warning, shown beside the card in the window. */
export const UNASKED_FINAL_LABEL = "Don't ask for final steps in this task"
export const UNASKED_FINAL_WARNING =
  'Sending, publishing, posting and submitting will go through without asking, for this task only. Paying, ordering and deleting still ask.'

/** A point in the last screenshot, or a control's number from the last list. */
export type Target = { x: number; y: number } | { control: number }

/** Where a scroll lands: a target, or the middle of the window in front (an instant phrase, §90.8). */
export type ScrollTarget = Target | { front: true }

/** What a replay in a desktop app needs from whoever runs it (decisions §89.9). */
export interface DesktopReplayHooks {
  values?: Record<string, string>
  /** The saved password for the app, by the name it is kept under, or null. */
  login(key: string): { username: string; password: string } | null
  /** Hand over to the user; resolves when they say to go on, throws when not. */
  pause(note: string): Promise<void>
  onStep?(index: number, text: string): void
  /** On a schedule: "Titan is about to use Excel" with Cancel, ten seconds before anything. */
  notice?: boolean
  signal?: AbortSignal
}

/** Recording the user's own steps in one desktop app, started and stopped from the window. */
export interface DesktopRecorder {
  /** The open apps a recording can be made in: those Titan may click and type in. */
  apps(): Promise<RecordedApp[]>
  start(path: string): Promise<DesktopRecordingSession>
  session(): DesktopRecordingSession | null
  /** Stops, and gives what was seen. */
  stop(): Promise<{ app: RecordedApp; events: DesktopEvent[] }>
  /** The bar's "Stop and save" was pressed: the window asks for a name. */
  onStopped(listener: () => void): void
}

export interface DesktopRecordingSession {
  app: string
  path: string
  startedAt: number
  /** How many steps were seen so far. */
  events: number
  /** The user pressed "Stop and save" on the bar; nothing more is recorded. */
  stopped: boolean
}

/** How long the notice before a scheduled replay shows (decisions §89.9). */
export const NOTICE_SECONDS = 10

/** A recording's key names as the helper knows them. */
const REPLAY_KEYS: Record<string, string> = {
  Enter: 'enter',
  Tab: 'tab',
  Escape: 'esc',
  ArrowDown: 'down',
  ArrowUp: 'up',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  Space: 'space',
  Backspace: 'backspace'
}

export interface ComputerAccess {
  /** The app windows that are open, with what each may be used for. Never-apps are left out. */
  apps(): Promise<{ name: string; title: string; level: AppLevel }[]>
  /** Show the plan card (§89.3). Resolves with the apps approved, or throws when the user says no. */
  plan(plan: string, apps: string[]): Promise<string[]>
  /** Bring one of the task's apps to the front, or start it again if it was closed. */
  open(app: string): Promise<string>
  /** `screen`: which one, counted from 1, when there are several. Default: the one showing the app in front. */
  screenshot(screen?: number): Promise<{ picture: ComputerPicture; note: string }>
  controls(app?: string): Promise<string>
  /**
   * The screen as it is now and the numbered controls of the window in front, in one go
   * (decisions §90.4, §90.5): what a step is given after its lines ran.
   */
  look(): Promise<{ picture: ComputerPicture; note: string }>
  /**
   * Replays a recording made in a desktop app, without AI (decisions §89.9): each step uses
   * its control through UI Automation; one that can't be reached that way is clicked, and
   * from then on the other windows hide and the user's own mouse pauses it.
   */
  replay(recording: Recording, hooks: DesktopReplayHooks): Promise<RunResult>
  /**
   * Opens a virtual machine for this task (decisions §89.13): a fresh Windows with the
   * given folders shown read-only. From then on this task's computer use happens inside it.
   */
  vmStart(options: { folders: string[]; network: boolean }): Promise<{
    network: boolean
    folders: { host: string; name: string }[]
  }>
  /** Closes this task's virtual machine; false when it has none. */
  vmStop(): Promise<boolean>
  /** `hold`: Ctrl, Alt or Shift (joined with +) held during the click, in an app with full use. */
  click(
    target: Target,
    button?: 'left' | 'right' | 'middle',
    count?: number,
    hold?: string
  ): Promise<ClickDone>
  /** `into`: a control by its number, whose text is replaced. Without it, where the cursor is. */
  type(text: string, into?: { control: number }): Promise<string>
  key(keys: string): Promise<string>
  scroll(
    target: ScrollTarget,
    direction: 'up' | 'down' | 'left' | 'right',
    amount: number,
    hold?: string
  ): Promise<string>
  drag(from: Target, to: Target, hold?: string): Promise<string>
  /** Give an app time to load. */
  wait(seconds: number): Promise<string>
  /** Whether the user ticked "Don't ask for final steps in this task" on this task's plan card. */
  unaskedFinal(): boolean
  /**
   * What the last action pressed without asking because of that box (decisions §90.13), once:
   * the activity log marks the step. Null when it asked, or pressed no final step.
   */
  takeUnasked(): string | null
}

export interface ComputerHost {
  /**
   * `ask` shows a laptop-only card and resolves true on yes. `elsewhere` answers the same
   * card from outside the window: the paused bar's Continue and Stop.
   */
  forTask(
    taskId: string,
    ask: (
      summary: string,
      elsewhere?: Promise<boolean>,
      /** Shown on the card: the spot a click would land on, when its control can't be read. */
      picture?: ComputerPicture,
      /**
       * `plan`: the plan card. `final`: a final step (it may send, pay, publish or delete).
       * The permission layer decides from this whether a paired device may answer (§89.6).
       */
      kind?: ComputerCardKind
    ) => Promise<CardAnswer>
  ): ComputerAccess
  /** The task's run ended: the bar goes, the user's windows come back. */
  release(taskId: string): Promise<void>
  /**
   * A numbered control as the task's last list read it, without touching the desktop:
   * for the local check that needs no model (decisions §90.9). Null when there is none.
   */
  control?(taskId: string, n: number): { name: string; type: string; password: boolean } | null
  recorder: DesktopRecorder
  /** Told each time a plan was approved and a task starts using its apps (decisions §89.6: each start notifies). */
  onStarted(listener: (taskId: string, apps: string[]) => void): void
  /**
   * For Settings → Computer use (§89.4), which only the laptop's window reaches: the apps
   * that are open, each with the level our list gives it and the level it has now.
   */
  openApps(): Promise<OpenApp[]>
  /** One program's facts, read again from the file: who signed it and what our list makes of it. */
  inspect(path: string): Promise<OpenApp>
  close(): void
}

/** `pause`: the user took over the mouse or keyboard, and is asked whether Titan may go on. */
export type ComputerCardKind = 'plan' | 'final' | 'pause'

/** An app as Settings shows it. */
export type OpenApp = ComputerAppView

interface Window {
  hwnd: number
  title: string
  path: string
  elevated: boolean
  minimized: boolean
  level: string | null
  own: boolean
  /** A packaged (Store) app's name for Windows: such an app is started by it, not by its file. */
  aumid?: string
  /** Where it is on the screen, in screen pixels; an older helper doesn't say. */
  left?: number
  top?: number
  width?: number
  height?: number
}

interface Control {
  type: string
  name: string
  password: boolean
  enabled: boolean
  x?: number
  y?: number
  value?: string
  /** The app's own id for it, and its place among the siblings of its kind: for finding it again. */
  automationId?: string
  index?: number
}

/** A numbered control as the helper found it again, just now. */
interface Found extends Control {
  window?: Window
  /** It was used through UI Automation; false: it has to be clicked at its middle. */
  done?: boolean
  /**
   * How the helper saw that the app took it (decisions §90.10): the control's own `state`,
   * a change in the window's `frame`, or `unseen`: a press that showed nothing.
   */
  effect?: 'state' | 'frame' | 'unseen'
}

/** What the helper answers to input sent straight to a window (decisions §90.10). */
interface Sent {
  /** False: the app ignored it, and the real mouse or keys are to be used. */
  done?: boolean
  how?: string
}

interface Approved {
  facts: AppFacts
  level: Exclude<AppLevel, 'never'>
  name: string
  aumid?: string
}

interface Session {
  taskId: string
  apps: Map<string, Approved>
  /** How the last screenshot maps onto the screen. */
  view: { left: number; top: number; sx: number; sy: number } | null
  controls: Control[]
  /** The window the numbered controls were read from. */
  controlsHwnd: number
  /** The helper keeps the screen ready (decisions §90.5): a step takes its latest frame. */
  frames: boolean
  paused: boolean
  stopped: boolean
  /** While paused: settles when the user presses Continue (true) or Stop (false) on the bar. */
  bar: { answer: Promise<boolean>; settle(yes: boolean): void } | null
  /**
   * The user ticked "Don't ask for final steps in this task" on the plan card, at the laptop
   * (decisions §90.13): sending, publishing, posting and submitting go through unasked.
   */
  unaskedFinal: boolean
  /** The final step the action now running pressed without asking, for the activity log. */
  wentUnasked: string | null
  /** False once the helper turned out not to know input sent straight to a window (an older one). */
  direct?: boolean
}

/** Unnamed, but a place to read or write text rather than a button: a click there doesn't ask. */
const QUIET_UNNAMED = new Set([
  'Edit',
  'Document',
  'Text',
  'DataItem',
  'DataGrid',
  'Table',
  'List',
  'Tree',
  'ComboBox',
  'Spinner',
  'Slider',
  'ScrollBar',
  'Header',
  'HeaderItem',
  'TitleBar',
  'StatusBar',
  'Tab'
])
const PRESSABLE = new Set([
  'Button',
  'SplitButton',
  'MenuItem',
  'Hyperlink',
  'ListItem',
  'TabItem',
  'CheckBox',
  'RadioButton',
  'TreeItem'
])
/** Shortcuts that act like a final step in most apps: send, print, delete for good. */
const FINAL_KEYS = new Set(['ctrl+enter', 'alt+s', 'ctrl+p', 'shift+delete', 'ctrl+shift+enter'])
/** The ones that act like "send" (decisions §90.13); printing and deleting are not among them. */
const SEND_KEYS = new Set(['ctrl+enter', 'alt+s', 'ctrl+shift+enter'])

/** How far below or above a field a button still counts as that field's button, in screen pixels. */
const NEAR = 150
/** The side of the picture on a card about a control that can't be read, in screen pixels. */
const SPOT = 240
/** The side of the activity log's picture of a click, in screen pixels (§89.10): a small crop. */
const CLICK_CROP = 160
/** The longest one wait lasts, in seconds. */
const MAX_WAIT = 30
/** After an action, the longest a step waits for the screen to change before it looks (decisions §90.5). */
const SETTLE_MS = 500
/** Controls whose text `type #N` may replace. A button is never "typed into": it would be pressed. */
const FILLABLE = new Set(['Edit', 'Document', 'ComboBox', 'Spinner', 'DataItem'])

const key = (path: string): string => path.toLowerCase()
const quote = (text: string): string => `"${text.slice(0, 80)}"`

/** Other names models use for the same keys (Claude's toolset writes Return, Page_Down, BackSpace). */
const KEY_NAMES: Record<string, string> = {
  control: 'ctrl',
  return: 'enter',
  kpenter: 'enter',
  del: 'delete',
  prior: 'pageup',
  next: 'pagedown'
}

/** "Ctrl + S" and "control+s" are the same keys. */
export function normalKeys(keys: string): string {
  const order = ['ctrl', 'alt', 'shift']
  const parts = keys
    .toLowerCase()
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (p.length > 1 ? p.replace(/_/g, '') : p))
    .map((p) => KEY_NAMES[p] ?? p)
  const mods = order.filter((m) => parts.includes(m))
  const rest = parts.filter((p) => !order.includes(p))
  return [...mods, ...rest].join('+')
}

const WINDOWS_KEY = /\b(win|windows|meta|cmd|super)\b/

/** The keys held during a click, a scroll or a drag: Ctrl, Alt and Shift only. */
export function heldKeys(hold: string | undefined): string {
  const combo = normalKeys(hold ?? '')
  if (!combo) return ''
  if (WINDOWS_KEY.test(combo))
    throw new PermissionError(
      'The Windows key is never pressed (it opens the Start menu and the Run box).'
    )
  if (!combo.split('+').every((k) => k === 'ctrl' || k === 'alt' || k === 'shift'))
    throw new PermissionError(
      'Only Ctrl, Alt and Shift can be held during a click, a scroll or a drag.'
    )
  return combo
}

export function createComputerHost(deps: {
  helper(): ComputerHelper
  /** Why it can't work on this laptop, or null. */
  problem(): string | null
  settings(): ComputerSettings
  /** Titan117's own programs: never used, never shown. */
  own(): string[]
  /** Esc twice or the bar's Stop: the task is stopped. */
  onStop?(taskId: string): void
  /** The laptop is locked and the task waits (true), or it was unlocked and goes on (false). */
  onLocked?(taskId: string, locked: boolean): void
  /** A task started or stopped using the desktop: Titan117's own windows stay out of pictures meanwhile. */
  onUsing?(using: boolean): void
  /** How often a waiting task asks the helper whether the laptop is still locked. */
  lockPollMs?: number
  /** Tests: the notice before a scheduled replay, the pause after a step, the wait for an app to open. */
  noticeSeconds?: number
  stepSettleMs?: number
  launchWaitMs?: number
  /**
   * This host is a virtual machine (decisions §89.13): there is no plan card, an app is
   * used at its level without asking, and only final steps ask (§89.3).
   */
  vm?: boolean
}): ComputerHost {
  let active: Session | null = null
  // The lock screen (decisions §89.5): Windows keeps input off it, so a task waits.
  let locked = false
  let unlockWaiters: (() => void)[] = []
  const startedListeners: ((taskId: string, apps: string[]) => void)[] = []
  /** The recording being made in a desktop app (decisions §89.9): one at a time, never during a task. */
  let recordingNow: {
    app: RecordedApp
    startedAt: number
    events: DesktopEvent[]
    stopped: boolean
  } | null = null
  const stoppedListeners: (() => void)[] = []
  async function stopRecorder(): Promise<void> {
    if (!helper) return
    await helper.call('record', { on: false }).catch(() => undefined)
    await helper.call('policy', { apps: [], own: deps.own() }).catch(() => undefined)
  }
  let helper: ComputerHelper | null = null
  const facts = new Map<string, AppFacts>()

  function theHelper(): ComputerHelper {
    const problem = deps.problem()
    if (problem) throw new PermissionError(problem)
    if (helper) return helper
    helper = deps.helper()
    helper.onEvent((event) => {
      if (event.event === 'recorded') {
        const e = event as unknown as DesktopEvent
        if (recordingNow && !recordingNow.stopped && recordingNow.events.length < 2000)
          recordingNow.events.push({
            kind: e.kind,
            ...(e.target ? { target: e.target } : {}),
            ...(typeof e.value === 'string' ? { value: e.value } : {}),
            ...(typeof e.key === 'string' ? { key: e.key } : {}),
            ...(e.secret === true ? { secret: true } : {})
          })
        return
      }
      if (event.event === 'record-stop') {
        if (recordingNow && !recordingNow.stopped) {
          recordingNow.stopped = true
          void stopRecorder().then(() => stoppedListeners.forEach((l) => l()))
        }
        return
      }
      if (event.event === 'locked') locked = true
      else if (event.event === 'unlocked') {
        locked = false
        for (const wake of unlockWaiters.splice(0)) wake()
      }
      if (!active) return
      if (event.event === 'took-over') {
        if (active.paused) return
        active.paused = true
        let settle: (yes: boolean) => void = () => undefined
        const answer = new Promise<boolean>((resolve) => (settle = resolve))
        active.bar = { answer, settle }
      } else if (event.event === 'continue') {
        active.paused = false
        active.bar?.settle(true)
        active.bar = null
      } else if (event.event === 'stop') {
        active.stopped = true
        active.bar?.settle(false)
        active.bar = null
        deps.onStop?.(active.taskId)
      }
    })
    return helper
  }

  async function factsOf(path: string): Promise<AppFacts> {
    const known = facts.get(key(path))
    if (known) return known
    const read = await theHelper().call<AppFacts>('facts', { path })
    const clean: AppFacts = {
      path,
      original: String(read.original ?? ''),
      product: String(read.product ?? ''),
      signer: String(read.signer ?? '')
    }
    facts.set(key(path), clean)
    return clean
  }

  function shown(f: AppFacts): OpenApp {
    const own = deps.own().some((path) => path.toLowerCase() === f.path.toLowerCase())
    return {
      path: f.path,
      name: appName(f),
      signer: f.signer,
      builtIn: own ? 'never' : builtInLevel(f),
      level: levelFor(f, deps.settings(), deps.own()),
      raiseWarning: !own && canRaise(f) ? raiseWarning(f) : null,
      own
    }
  }

  async function levelOf(path: string): Promise<{ facts: AppFacts; level: AppLevel }> {
    const f = await factsOf(path)
    return { facts: f, level: levelFor(f, deps.settings(), deps.own()) }
  }

  /** Waits while the laptop is locked. The helper is asked too: an event can be missed. */
  async function whileLocked(taskId: string, stopped: () => boolean): Promise<void> {
    if (!locked) return
    deps.onLocked?.(taskId, true)
    try {
      while (locked && !stopped()) {
        await new Promise<void>((wake) => {
          const timer = setTimeout(wake, deps.lockPollMs ?? 2000)
          unlockWaiters.push(() => {
            clearTimeout(timer)
            wake()
          })
        })
        if (!locked) break
        const state = await theHelper()
          .call<{ locked?: boolean }>('status')
          .catch(() => null)
        if (state?.locked === false) locked = false
      }
    } finally {
      unlockWaiters = []
      deps.onLocked?.(taskId, false)
    }
  }

  async function openWindows(): Promise<Window[]> {
    const { windows } = await theHelper().call<{ windows: Window[] }>('windows')
    return windows.filter((w) => w.path && !w.own)
  }

  async function sendPolicy(session: Session): Promise<void> {
    await theHelper().call('policy', {
      apps: [...session.apps.values()].map((a) => ({ path: a.facts.path, level: a.level })),
      own: deps.own()
    })
  }

  function barText(session: Session): string {
    const names = [...session.apps.values()].filter((a) => a.level !== 'view').map((a) => a.name)
    const shown = names.length ? names.slice(0, 2).join(' and ') : 'your screen'
    return `Titan is using ${shown}${names.length > 2 ? ' and more' : ''}`
  }

  async function end(session: Session): Promise<void> {
    if (active === session) active = null
    deps.onUsing?.(false)
    if (!helper) return
    for (const [cmd, args] of [
      // The frames go first: nothing of the screen is kept once the task is done with it.
      ['frames', { on: false }],
      ['watch', { on: false }],
      ['bar', { text: '' }],
      ['restore', {}],
      ['policy', { apps: [], own: deps.own() }]
    ] as const)
      await helper.call(cmd, args).catch(() => undefined)
  }

  return {
    onStarted: (listener) => void startedListeners.push(listener),

    forTask(taskId, ask) {
      /** A card the user answers with their own mouse: that isn't taking over. */
      async function card(
        summary: string,
        elsewhere?: Promise<boolean>,
        picture?: ComputerPicture,
        kind?: ComputerCardKind
      ): Promise<boolean> {
        const h = theHelper()
        await h.call('watch', { on: false }).catch(() => undefined)
        try {
          const answer = await ask(summary, elsewhere, picture, kind)
          // Only the plan card carries a box, and the plan reads it itself.
          return typeof answer === 'object' ? answer.yes : answer
        } finally {
          if (active && !active.stopped) {
            active.paused = false
            active.bar = null
            await h.call('watch', { on: true }).catch(() => undefined)
          }
        }
      }

      /** The task's session, ready to act: a plan was approved, nobody stopped it, the user isn't using the mouse. */
      async function ready(): Promise<Session> {
        const session = active
        if (!session || session.taskId !== taskId)
          throw new PermissionError(
            active
              ? 'Another task is using the desktop right now. Only one can at a time; try again when it is done.'
              : 'Show the user your plan with computer_plan first: what you will do and in which apps.'
          )
        if (session.stopped) throw new PermissionError('The user stopped this. Do not go on.')
        await whileLocked(taskId, () => session.stopped)
        if (session.stopped) throw new PermissionError('The user stopped this. Do not go on.')
        if (session.paused) {
          // The paused bar asks the same thing; whichever is answered first counts.
          const yes = await card(
            'Paused: you took over the mouse or keyboard. Let Titan continue?',
            session.bar?.answer,
            undefined,
            'pause'
          )
          if (!yes) {
            session.stopped = true
            deps.onStop?.(taskId)
            throw new PermissionError('The user took over and chose not to continue. Stop here.')
          }
        }
        return session
      }

      async function shoot(
        session: Session,
        screen?: number
      ): Promise<{ picture: ComputerPicture; windows: number; screen: number; screens: number }> {
        interface Shot {
          jpeg: string
          width: number
          height: number
          screenWidth: number
          screenHeight: number
          left: number
          top: number
          windows: number
          screen?: number
          screens?: number
        }
        // The always-ready screen (decisions §90.5): the latest frame, which after an action
        // is one from after the screen changed or settled. Another screen is asked for as before.
        let shot: Shot | null = null
        let frame = false
        if (session.frames && !screen)
          try {
            shot = await theHelper().call<Shot>('frame', { settle: SETTLE_MS })
            frame = true
          } catch {
            // No frame (the watcher stopped): a screenshot says why, if anything is wrong.
          }
        shot ??= await theHelper().call<Shot>('screenshot', {
          maxSide: 1370,
          ...(screen ? { screen } : {})
        })
        session.view = {
          left: shot.left,
          top: shot.top,
          sx: shot.screenWidth / shot.width,
          sy: shot.screenHeight / shot.height
        }
        return {
          picture: {
            mime: 'image/jpeg',
            width: shot.width,
            height: shot.height,
            data: Buffer.from(shot.jpeg, 'base64'),
            ...(frame ? { frame: true as const } : {})
          },
          windows: shot.windows,
          screen: shot.screen ?? 1,
          screens: shot.screens ?? 1
        }
      }

      /** A screen point for what the model named. */
      async function point(session: Session, target: Target): Promise<{ x: number; y: number }> {
        if ('control' in target) {
          // Found again just now: one that is gone or has changed is refused (decisions §90.4).
          const found = await numbered(session, target.control, 'control-peek')
          return middle(found, target.control)
        }
        if (!session.view) await shoot(session)
        const view = session.view!
        if (
          !Number.isFinite(target.x) ||
          !Number.isFinite(target.y) ||
          target.x < 0 ||
          target.y < 0
        )
          throw new PermissionError('That point is not on the screen.')
        return {
          x: Math.round(view.left + target.x * view.sx),
          y: Math.round(view.top + target.y * view.sy)
        }
      }

      /**
       * A control by its number in the last list, found again by what the list remembered:
       * its id, name, kind, window and place among its siblings (decisions §90.4). The helper
       * refuses when it is gone or has changed, and so does every use of it here.
       */
      async function numbered(
        session: Session,
        n: number,
        cmd: 'control-peek' | 'control-press' | 'control-fill',
        more: Record<string, unknown> = {}
      ): Promise<Found> {
        const control = Number.isInteger(n) ? session.controls[n - 1] : undefined
        if (!control)
          throw new PermissionError(
            `There is no control #${n} in the last list. Read the controls again.`
          )
        try {
          return await theHelper().call<Found>(cmd, {
            hwnd: session.controlsHwnd,
            target: {
              ...(control.automationId ? { id: control.automationId } : {}),
              ...(control.name ? { name: control.name } : {}),
              kind: control.type,
              ...(control.index === undefined ? {} : { index: control.index }),
              ...(control.x === undefined || control.y === undefined
                ? {}
                : { x: control.x, y: control.y }),
              password: control.password
            },
            ...more
          })
        } catch (e) {
          if (e instanceof PermissionError)
            throw new PermissionError(`Control #${n} wasn't used. ${e.message}`)
          throw e
        }
      }

      /**
       * Input sent straight to the app's window, without the pointer or the keyboard
       * (decisions §90.10). The helper makes the same checks as for the real mouse and keys,
       * then checks the effect. Null or `done: false`: the app ignored it (or the helper is
       * an older one), and the caller does the same with the real mouse or keys.
       */
      async function direct(
        session: Session,
        cmd: 'scroll-direct' | 'type-direct',
        args: Record<string, unknown>
      ): Promise<Sent | null> {
        if (session.direct === false) return null
        try {
          return await theHelper().call<Sent>(cmd, args)
        } catch (e) {
          if (e instanceof Error && /unknown command/i.test(e.message)) {
            session.direct = false
            return null
          }
          throw e
        }
      }

      function middle(found: Found, n: number): { x: number; y: number } {
        if (found.x === undefined || found.y === undefined)
          throw new PermissionError(
            `Control #${n} has no place on the screen. Read the controls again.`
          )
        return { x: found.x, y: found.y }
      }

      /**
       * The window at a point must belong to an approved app. One that isn't
       * on the plan asks first (§89.3); a never-app is refused outright.
       */
      async function appAt(session: Session, at: { x: number; y: number }): Promise<Approved> {
        const { window } = await theHelper().call<{ window?: Window }>('window-at', at)
        return appOf(session, window)
      }

      async function appOf(session: Session, window: Window | undefined): Promise<Approved> {
        if (!window) throw new PermissionError('There is no window there. Nothing was done.')
        if (window.own)
          throw new PermissionError("That is Titan117's own window, which is never used.")
        if (window.elevated || !window.path)
          throw new PermissionError(
            'That window runs as administrator, which Titan117 never controls. Nothing was done.'
          )
        const known = session.apps.get(key(window.path))
        if (known) return known
        return addApp(session, window.path, window.aumid)
      }

      async function addApp(session: Session, path: string, aumid?: string): Promise<Approved> {
        const { facts: f, level } = await levelOf(path)
        const name = appName(f)
        if (level === 'never')
          throw new PermissionError(`${name} is never used by Titan117. Nothing was done.`)
        const warning = reachWarning(f)
        const yes =
          deps.vm ||
          (await card(
            `Let Titan also use ${name} in this task? ${name} wasn't on the plan. It would be ${levelWords(level)}${warning ? ` (${name} ${warning})` : ''}.`
          ))
        if (!yes)
          throw new PermissionError(`You didn't allow ${name} for this task. Nothing was done.`)
        const approved: Approved = { facts: f, level, name, ...(aumid ? { aumid } : {}) }
        session.apps.set(key(path), approved)
        await sendPolicy(session)
        await theHelper().call('bar', { text: barText(session) })
        return approved
      }

      /**
       * A small picture of the screen around a point, with the point circled: for a card, and
       * for the activity log's line about a click. The helper takes it only in one of this
       * task's apps, and whatever else is in the area stays black.
       */
      async function spot(
        at: { x: number; y: number },
        size = SPOT
      ): Promise<ComputerPicture | undefined> {
        try {
          const crop = await theHelper().call<{ jpeg?: string; width: number; height: number }>(
            'crop',
            { ...at, size }
          )
          if (!crop.jpeg) return undefined
          return {
            mime: 'image/jpeg',
            width: crop.width,
            height: crop.height,
            data: Buffer.from(crop.jpeg, 'base64')
          }
        } catch {
          // No picture: the card still asks, in words.
          return undefined
        }
      }

      /** Read the control at a point and ask when pressing it is a final step or can't be read. */
      /** A held key is keyboard input: only in an app with full use. */
      function mayHold(app: Approved, keys: string): void {
        if (keys && app.level !== 'full')
          throw new PermissionError(
            `${app.name} is ${app.level === 'view' ? 'view only' : 'click only'}: keys can't be held there. Nothing was done.`
          )
      }

      async function mayPress(
        at: { x: number; y: number },
        app: Approved,
        what: string,
        session?: Session
      ): Promise<string> {
        if (app.level === 'view')
          throw new PermissionError(
            `${app.name} is view only: Titan can look at it but not click or type in it.${isBrowser(app.facts) ? ' Use the browser tools for web pages.' : ''} Nothing was done.`
          )
        const control = await theHelper().call<Control>('at', at)
        return (await judge(control, at, app, what, session)).label
      }

      /**
       * The plan card's box (decisions §90.13): a final step of a kind it covers goes through
       * without a card, and the step is marked for the activity log. Anything that pays,
       * orders or deletes, or isn't clearly one of the four kinds, still asks.
       */
      function unasked(session: Session | undefined, name: string, app: Approved): boolean {
        if (!session?.unaskedFinal || deps.vm || !passesUnasked(name)) return false
        session.wentUnasked = `${quote(name)} in ${app.name}`
        return true
      }

      /**
       * Asks when pressing this control is a final step, or when its name can't be read
       * (decisions §89.3). The name is the control's own, read just before: for a numbered
       * control, the one the helper found again.
       */
      async function judge(
        control: Control,
        at: { x: number; y: number },
        app: Approved,
        what: string,
        /** Given when the plan card's box may spare the card: a click, never a drop. */
        session?: Session
      ): Promise<{ label: string; final: boolean; unasked: boolean }> {
        if (app.level === 'view')
          throw new PermissionError(
            `${app.name} is view only: Titan can look at it but not click or type in it.${isBrowser(app.facts) ? ' Use the browser tools for web pages.' : ''} Nothing was done.`
          )
        const name = String(control.name ?? '').trim()
        const type = String(control.type ?? '')
        const final = !!name && FINAL_STEP.test(name)
        const free = final && unasked(session, name, app)
        if (free) {
          // Not asked: the user said so on the plan card, for this kind of step.
        } else if (final) {
          const yes = await card(
            `${what} ${quote(name)} in ${app.name}? This is a final step (it may send, pay, publish or delete).`,
            undefined,
            undefined,
            'final'
          )
          if (!yes)
            throw new PermissionError(`You didn't approve ${quote(name)}. Nothing was clicked.`)
        } else if (!deps.vm && !name && !QUIET_UNNAMED.has(type)) {
          const picture = await spot(at)
          const yes = await card(
            `${what} in ${app.name} at a control Titan117 can't read the name of? It can't tell what this one does.${picture ? ' The picture shows the spot.' : ''}`,
            undefined,
            picture
          )
          if (!yes) throw new PermissionError("You didn't approve that click. Nothing was clicked.")
        }
        return {
          label: name ? quote(name) : type ? `a ${type.toLowerCase()}` : 'a control',
          final,
          unasked: free
        }
      }

      async function frontApp(session: Session): Promise<{ window: Window; app: Approved }> {
        const { window } = await theHelper().call<{ window?: Window }>('foreground')
        if (!window || !window.path)
          throw new PermissionError('No window is in front. Click the app first.')
        const app = session.apps.get(key(window.path))
        if (!app)
          throw new PermissionError(
            `The window in front (${quote(window.title)}) isn't one of this task's apps. Click the app you mean first.`
          )
        if (app.level !== 'full')
          throw new PermissionError(
            `${app.name} is ${app.level === 'view' ? 'view only' : 'click only'}: typing and shortcuts aren't allowed there. Nothing was done.`
          )
        return { window, app }
      }

      async function listControls(hwnd: number): Promise<Control[]> {
        const read = await theHelper().call<{ controls: Control[] }>('controls', { hwnd, max: 250 })
        return read.controls
      }

      function shotNote(shot: {
        picture: ComputerPicture
        windows: number
        screen: number
        screens: number
      }): string {
        // With several screens the picture is of one; the others are asked for by number.
        const which = shot.screens > 1 ? `Screen ${shot.screen} of ${shot.screens}` : 'The screen'
        return shot.windows
          ? `${which}, ${shot.picture.width}×${shot.picture.height}. Only this task's apps are shown; everything else is black. Points are in this picture's pixels.`
          : `${shot.screens > 1 ? `Screen ${shot.screen} of ${shot.screens}: none` : 'None'} of this task's apps is on ${shot.screens > 1 ? 'it' : 'screen'} (they may be minimized${shot.screens > 1 ? ' or on another screen' : ''}). Everything else is black.`
      }

      /** The controls of one of the task's windows, numbered for this step (decisions §90.4). */
      async function readControls(session: Session, appWanted?: string): Promise<string> {
        let hwnd: number
        let title: string
        if (appWanted) {
          const needle = appWanted.trim().toLowerCase()
          const match = (await openWindows()).find((w) => {
            const app = session.apps.get(key(w.path))
            return (
              app &&
              (app.name.toLowerCase().includes(needle) || w.title.toLowerCase().includes(needle))
            )
          })
          if (!match)
            throw new PermissionError(`No window of "${appWanted}" is open among this task's apps.`)
          hwnd = match.hwnd
          title = match.title
        } else {
          const { window } = await theHelper().call<{ window?: Window }>('foreground')
          if (!window || !session.apps.has(key(window.path)))
            throw new PermissionError(
              "The window in front isn't one of this task's apps. Name the app whose controls you want."
            )
          hwnd = window.hwnd
          title = window.title
        }
        if (!session.view) await shoot(session)
        const view = session.view!
        // The numbers are this list's: an older list's numbers mean nothing any more.
        session.controls = await listControls(hwnd)
        session.controlsHwnd = hwnd
        const lines = session.controls.map((c, i) => {
          const at =
            c.x === undefined || c.y === undefined
              ? ''
              : ` at (${Math.round((c.x - view.left) / view.sx)}, ${Math.round((c.y - view.top) / view.sy)})`
          const value = c.password ? ' (a password field)' : c.value ? ` = ${quote(c.value)}` : ''
          return `#${i + 1} ${c.type}${c.name ? ` ${quote(c.name)}` : ''}${value}${c.enabled ? '' : ' (disabled)'}${at}`
        })
        return [
          `Window: ${title}`,
          'Controls (use one by its number, #N, or click at its point):',
          ...lines
        ].join('\n')
      }

      const access: ComputerAccess = {
        async apps() {
          const seen = new Map<string, { name: string; title: string; level: AppLevel }>()
          for (const w of await openWindows()) {
            if (w.elevated || seen.has(key(w.path))) continue
            const { facts: f, level } = await levelOf(w.path)
            if (level === 'never') continue
            seen.set(key(w.path), { name: appName(f), title: w.title, level })
          }
          return [...seen.values()]
        },

        async plan(plan, wanted) {
          if (active && active.taskId !== taskId)
            throw new PermissionError(
              'Another task is using the desktop right now. Only one can at a time; try again when it is done.'
            )
          if (recordingNow)
            throw new PermissionError('A recording is being made right now. Stop it first.')
          if (deps.vm) {
            // The virtual machine was opened with the user's OK; inside it nothing more is asked
            // but final steps, and an app is taken at its level when it is first used.
            if (active?.taskId === taskId) return []
            const session: Session = {
              taskId,
              apps: new Map(),
              view: null,
              controls: [],
              controlsHwnd: 0,
              frames: false,
              paused: false,
              stopped: false,
              bar: null,
              // No plan card inside the virtual machine, so no box either.
              unaskedFinal: false,
              wentUnasked: null
            }
            active = session
            const h = theHelper()
            await sendPolicy(session)
            await h.call('bar', { text: 'Titan is using this virtual machine' })
            await h.call('watch', { on: true })
            return []
          }
          if (!plan.trim()) throw new PermissionError('Say what you will do.')
          // Who signed each program is read again for every plan: a raise follows the signer.
          facts.clear()
          if (wanted.length === 0 || wanted.length > 8)
            throw new PermissionError('Name the apps the plan needs: at least one, at most eight.')
          // A locked laptop can't be used, and its plan card can't be seen: wait for the user.
          const state = await theHelper()
            .call<{ locked?: boolean }>('status')
            .catch(() => null)
          if (state) locked = state.locked === true
          await whileLocked(taskId, () => false)
          const windows = (await openWindows()).filter((w) => !w.elevated)
          const chosen = new Map<string, Approved>()
          for (const want of wanted) {
            const needle = want.trim().toLowerCase()
            if (!needle) continue
            let found: Approved | null = null
            let never: string | null = null
            for (const w of windows) {
              const { facts: f, level } = await levelOf(w.path)
              const file = (w.path.split(/[\\/]/).pop() ?? '').toLowerCase().replace(/\.exe$/, '')
              const name = appName(f)
              if (
                name.toLowerCase().includes(needle) ||
                needle.includes(name.toLowerCase()) ||
                file === needle ||
                w.title.toLowerCase().includes(needle)
              ) {
                if (level === 'never') never = name
                else {
                  found = { facts: f, level, name, ...(w.aumid ? { aumid: w.aumid } : {}) }
                  break
                }
              }
            }
            if (!found)
              throw new PermissionError(
                never
                  ? `${never} is never used by Titan117 (terminals, admin tools, password managers and Titan117 itself are off limits). Make a plan without it.`
                  : `"${want}" isn't open. Ask the user to open it, then make the plan again. Open apps: ${
                      (await this.apps()).map((a) => a.name).join(', ') || 'none'
                    }.`
              )
            chosen.set(key(found.facts.path), found)
          }
          const lines = [...chosen.values()].map((a) => {
            const warning = reachWarning(a.facts)
            return `• ${a.name}: ${levelWords(a.level)}${warning ? ` (${warning})` : ''}`
          })
          const answer = await ask(
            [
              'Let Titan use your desktop for this?',
              plan.trim().slice(0, 1500),
              'Apps:',
              ...lines,
              'Buttons that send, pay, delete or publish will still ask each time. Your other windows are hidden while it works; press Esc twice or move your mouse to stop it.'
            ].join('\n'),
            undefined,
            undefined,
            'plan'
          )
          const yes = typeof answer === 'object' ? answer.yes : answer
          if (!yes) throw new PermissionError("You didn't approve the plan. Nothing was done.")
          const session: Session = {
            taskId,
            apps: chosen,
            view: null,
            controls: [],
            controlsHwnd: 0,
            frames: false,
            paused: false,
            stopped: false,
            bar: null,
            // The box on this plan's card, for this plan's task only; a new plan asks again.
            unaskedFinal: typeof answer === 'object' && answer.yes && answer.unaskedFinal === true,
            wentUnasked: null
          }
          active = session
          deps.onUsing?.(true)
          const h = theHelper()
          await sendPolicy(session)
          await h.call('hide')
          await h.call('bar', { text: barText(session) })
          await h.call('watch', { on: true })
          // From here the helper keeps the screen ready (decisions §90.5). A helper that
          // can't (an older one) leaves the task with screenshots, as before.
          session.frames = await h
            .call('frames', { on: true })
            .then(() => true)
            .catch(() => false)
          const names = [...chosen.values()].map((a) => a.name)
          for (const listener of startedListeners) listener(taskId, names)
          return [...chosen.values()].map((a) => `${a.name} (${levelWords(a.level)})`)
        },

        async open(wanted) {
          const session = await ready()
          const needle = wanted.trim().toLowerCase()
          const app = [...session.apps.values()].find(
            (a) =>
              needle &&
              (a.name.toLowerCase().includes(needle) || needle.includes(a.name.toLowerCase()))
          )
          // Only the plan's apps: a new one is asked for when the agent clicks in it, never started here.
          if (!app)
            throw new PermissionError(
              `"${wanted}" isn't one of this task's apps (${[...session.apps.values()].map((a) => a.name).join(', ')}). Nothing was started.`
            )
          const window = (await openWindows()).find((w) => key(w.path) === key(app.facts.path))
          if (window) {
            await theHelper().call('activate', { hwnd: window.hwnd })
            return `Brought ${app.name} to the front`
          }
          await theHelper().call('launch', {
            path: app.facts.path,
            ...(app.aumid ? { aumid: app.aumid } : {})
          })
          return `Started ${app.name}`
        },

        async screenshot(screen) {
          const session = await ready()
          const shot = await shoot(session, screen)
          return { picture: shot.picture, note: shotNote(shot) }
        },

        async controls(appWanted) {
          return readControls(await ready(), appWanted)
        },

        async look() {
          const session = await ready()
          const shot = await shoot(session)
          let list: string
          try {
            list = await readControls(session)
          } catch (e) {
            if (!(e instanceof PermissionError)) throw e
            // The picture still says what is there; the numbers come with the next list.
            list = `No controls were read: ${e.message}`
          }
          return { picture: shot.picture, note: `${shotNote(shot)}\n${list}` }
        },

        async click(target, button = 'left', count = 1, hold) {
          const session = await ready()
          const keys = heldKeys(hold)
          const clicks = Math.max(1, Math.min(3, Math.round(count) || 1))
          const what =
            clicks === 3
              ? 'Triple-click'
              : clicks === 2
                ? 'Double-click'
                : button === 'right'
                  ? 'Right-click'
                  : 'Click'
          if ('control' in target) {
            // A numbered control (decisions §90.4): its own name, as it is now, is what is judged.
            const n = target.control
            const seen = await numbered(session, n, 'control-peek')
            const app = await appOf(session, seen.window)
            mayHold(app, keys)
            session.wentUnasked = null
            const {
              label,
              final,
              unasked: free
            } = await judge(seen, middle(seen, n), app, what, session)
            const crop = await spot(middle(seen, n), CLICK_CROP)
            const said = `${what === 'Click' ? 'Clicked' : `${what}ed`} ${label} in ${app.name}${keys ? `, holding ${keys}` : ''}`
            // Found again just before acting. A plain click goes through UI Automation where
            // the control takes it; `asked` says the user approved a final step.
            const plain = button === 'left' && clicks === 1 && !keys
            // `unasked`: not asked because of the plan card's box; the helper checks the name's
            // kind again and refuses anything that pays, orders or deletes.
            const now = await numbered(session, n, plain ? 'control-press' : 'control-peek', {
              ...(plain ? { asked: final && !free, ...(free ? { unasked: true } : {}) } : {})
            })
            // What is clicked is what was judged: a name that changed in between is not pressed.
            if (free && String(now.name ?? '').trim() !== String(seen.name ?? '').trim())
              throw new PermissionError(
                `Control #${n} changed while it was being used. Read the controls again.`
              )
            // The app took it and nothing was seen to change: it is never pressed a second
            // time with the mouse (decisions §90.10). The model is told to look.
            if (plain && now.done && now.effect === 'unseen')
              return {
                text: `${said}. Nothing was seen to change on the screen: look before the next step.`,
                ...(crop ? { crop } : {})
              }
            // The app ignored it: the real mouse, unless the user took over meanwhile.
            if (plain && !now.done) await ready()
            if (!plain || !now.done)
              await theHelper().call('click', {
                ...middle(now, n),
                button,
                count: clicks,
                ...(keys ? { hold: keys } : {})
              })
            return { text: said, ...(crop ? { crop } : {}) }
          }
          const at = await point(session, target)
          const app = await appAt(session, at)
          mayHold(app, keys)
          session.wentUnasked = null
          const name = await mayPress(at, app, what, session)
          // Only now, when the click is allowed: a refused click leaves no picture.
          const crop = await spot(at, CLICK_CROP)
          await theHelper().call('click', {
            ...at,
            button,
            count: clicks,
            ...(keys ? { hold: keys } : {})
          })
          return {
            text: `${what === 'Click' ? 'Clicked' : `${what}ed`} ${name} in ${app.name}${keys ? `, holding ${keys}` : ''}`,
            ...(crop ? { crop } : {})
          }
        },

        async type(text, into) {
          const session = await ready()
          if (!text) throw new PermissionError('There is nothing to type.')
          if (/[\r\n]/.test(text))
            throw new PermissionError(
              'Type one line at a time; press Enter with computer_key when a new line is wanted.'
            )
          if (into) {
            // Into a numbered field (decisions §90.4): its text is replaced, through UI
            // Automation where the field takes it, by clicking it and typing otherwise.
            const n = into.control
            const seen = await numbered(session, n, 'control-peek')
            const where = await appOf(session, seen.window)
            if (where.level !== 'full')
              throw new PermissionError(
                `${where.name} is ${where.level === 'view' ? 'view only' : 'click only'}: typing isn't allowed there. Nothing was done.`
              )
            if (seen.password)
              throw new PermissionError(
                'That is a password field. Titan117 never types a password: ask the user to type it, then continue.'
              )
            if (!FILLABLE.has(seen.type))
              throw new PermissionError(
                `Control #${n} is a ${seen.type.toLowerCase()}, not a field to type in. Click it instead, or name a field.`
              )
            const filled = await numbered(session, n, 'control-fill', { text })
            const field = seen.name ? quote(seen.name.trim()) : `a ${seen.type.toLowerCase()}`
            if (filled.done) return `Put ${text.length} characters in ${field} in ${where.name}`
            // The field didn't take it: the real mouse and keys, unless the user took over meanwhile.
            await ready()
            await theHelper().call('click', { ...middle(filled, n), button: 'left', count: 1 })
            await theHelper().call('key', { keys: 'ctrl+a' })
          }
          const { app } = await frontApp(session)
          const focused = await theHelper().call<{ control?: Control }>('focused')
          if (focused.control?.password)
            throw new PermissionError(
              'That is a password field. Titan117 never types a password: ask the user to type it, then continue.'
            )
          // Straight to the field that has the focus where it takes it, read back by the
          // helper (decisions §90.10). After typing into a numbered field failed above, the
          // real keys finish what the real mouse started.
          const sent = into ? null : await direct(session, 'type-direct', { text })
          if (sent?.done)
            return `Typed ${text.length} characters in ${app.name}${sent.how === 'changed' ? '. The field shows them differently than typed: read it before going on' : ''}`
          if (!into) await ready()
          await theHelper().call('type', { text })
          return `Typed ${text.length} characters in ${app.name}`
        },

        async key(keys) {
          const session = await ready()
          const combo = normalKeys(keys)
          if (!combo) throw new PermissionError('Name a key, such as enter or ctrl+s.')
          if (WINDOWS_KEY.test(combo))
            throw new PermissionError(
              'The Windows key is never pressed (it opens the Start menu and the Run box).'
            )
          const { window, app } = await frontApp(session)
          const focused = (await theHelper().call<{ control?: Control }>('focused')).control
          const type = focused?.type ?? ''
          const name = (focused?.name ?? '').trim()
          const inText = type === 'Edit' || type === 'Document'
          let question: string | null = null
          session.wentUnasked = null
          const finalButtons = async (): Promise<Control[]> =>
            (await listControls(window.hwnd)).filter(
              (c) => c.enabled && /Button/.test(c.type) && FINAL_STEP.test(c.name)
            )
          if (FINAL_KEYS.has(combo) || (combo === 'delete' && !inText)) {
            question = `Press ${combo} in ${app.name}? That shortcut may send, print or delete.`
            // Under the plan card's box a shortcut counts as the kind of step it acts like
            // (decisions §90.13). These three send; they pass only when no button of the
            // window pays, orders or deletes, since then it isn't clear what they would press.
            if (session.unaskedFinal && !deps.vm && SEND_KEYS.has(combo)) {
              const buttons = await finalButtons()
              if (buttons.every((c) => passesUnasked(c.name))) {
                question = null
                session.wentUnasked = `${combo} in ${app.name}`
              }
            }
          } else if ((combo === 'enter' || combo === 'space') && PRESSABLE.has(type)) {
            if (name && FINAL_STEP.test(name)) {
              if (!unasked(session, name, app))
                question = `Press ${quote(name)} in ${app.name}? This is a final step (it may send, pay, publish or delete).`
            } else if (!name)
              question = `Press a control in ${app.name} that Titan117 can't read the name of?`
          } else if (combo === 'enter' && type !== 'Document') {
            // Enter in a form presses its main button, and in a chat box it sends: ask when a
            // button that sends or pays sits beside the field. One far away (a toolbar's
            // Delete, a ribbon's Share) isn't what Enter presses.
            const near = (await finalButtons()).filter(
              (c) =>
                focused?.y === undefined || c.y === undefined || Math.abs(c.y - focused.y) <= NEAR
            )
            const final = near[0]
            // Every button Enter might press has to be of a kind the box covers.
            if (
              final &&
              session.unaskedFinal &&
              !deps.vm &&
              near.every((c) => passesUnasked(c.name))
            )
              session.wentUnasked = `Enter beside ${quote(final.name)} in ${app.name}`
            else if (final)
              question = `Press Enter in ${app.name}? It may press ${quote(final.name)}, a final step.`
          }
          if (question && !(await card(question, undefined, undefined, 'final')))
            throw new PermissionError("You didn't approve that key. Nothing was pressed.")
          await theHelper().call('key', { keys: combo })
          return `Pressed ${combo} in ${app.name}`
        },

        async scroll(target, direction, amount, hold) {
          const session = await ready()
          const keys = heldKeys(hold)
          let at: { x: number; y: number }
          if ('front' in target) {
            // The window in front, which has to be one of the task's (decisions §90.8): its
            // middle is where the wheel turns. The window under that point is checked below,
            // as for any scroll.
            const { window } = await theHelper().call<{ window?: Window }>('foreground')
            if (!window || !window.path)
              throw new PermissionError('No window is in front. Nothing was scrolled.')
            await appOf(session, window)
            if (
              window.left === undefined ||
              window.top === undefined ||
              !window.width ||
              !window.height
            )
              throw new PermissionError('Name a control or a point to scroll at.')
            at = {
              x: Math.round(window.left + window.width / 2),
              y: Math.round(window.top + window.height / 2)
            }
          } else at = await point(session, target)
          const app = await appAt(session, at)
          if (app.level === 'view')
            throw new PermissionError(`${app.name} is view only. Nothing was done.`)
          mayHold(app, keys)
          const n = Math.max(1, Math.min(20, Math.round(amount) || 3))
          const by = {
            ...at,
            dx: direction === 'left' ? -n : direction === 'right' ? n : 0,
            dy: direction === 'up' ? -n : direction === 'down' ? n : 0
          }
          // Straight to the window where the app takes it: the pointer stays where it is
          // (decisions §90.10). A held key is the keyboard's, so that goes the old way.
          const sent = keys ? null : await direct(session, 'scroll-direct', by)
          if (sent?.done) return `Scrolled ${direction} in ${app.name}`
          // The app ignored it: the real wheel, unless the user took over meanwhile.
          if (!keys) await ready()
          await theHelper().call('scroll', { ...by, ...(keys ? { hold: keys } : {}) })
          return `Scrolled ${direction} in ${app.name}`
        },

        async drag(from, to, hold) {
          const session = await ready()
          const keys = heldKeys(hold)
          const a = await point(session, from)
          const b = await point(session, to)
          const app = await appAt(session, a)
          const target = await appAt(session, b)
          for (const each of [app, target])
            if (each.level !== 'full')
              throw new PermissionError(
                `${each.name} is ${each.level === 'view' ? 'view only' : 'click only'}: dragging isn't allowed there. Nothing was done.`
              )
          // Dropping onto a control that deletes or sends is a final step too.
          await mayPress(b, target, 'Drop onto')
          await theHelper().call('drag', {
            x: a.x,
            y: a.y,
            x2: b.x,
            y2: b.y,
            ...(keys ? { hold: keys } : {})
          })
          return `Dragged in ${app.name}${target === app ? '' : ` to ${target.name}`}`
        },

        async wait(seconds) {
          await ready()
          const s = Math.max(0, Math.min(MAX_WAIT, Number(seconds) || 1))
          await new Promise((done) => setTimeout(done, s * 1000))
          return `Waited ${s} second${s === 1 ? '' : 's'}`
        },

        unaskedFinal: () => active?.taskId === taskId && active.unaskedFinal,

        takeUnasked() {
          if (active?.taskId !== taskId) return null
          const what = active.wentUnasked
          active.wentUnasked = null
          return what
        },

        async replay(recording, hooks) {
          const app = recording.app
          if (!app) throw new PermissionError('That recording was made in the browser.')
          if (active && active.taskId !== taskId)
            throw new PermissionError(
              'Another task is using the desktop right now. Only one can at a time; try again when it is done.'
            )
          if (recordingNow)
            throw new PermissionError('A recording is being made right now. Stop it first.')
          facts.clear()
          const { facts: f, level } = await levelOf(app.path)
          const name = appName(f) || app.name
          if (level !== 'full')
            throw new PermissionError(
              `${name} is ${level === 'never' ? 'never used by Titan117' : levelWords(level)}: a recording replays only in an app Titan may click and type in. Nothing was done.`
            )
          const h = theHelper()
          const stopped = (): boolean => hooks.signal?.aborted === true
          // A locked laptop can't be used: a scheduled replay waits for it (decisions §89.9).
          const state = await h.call<{ locked?: boolean }>('status').catch(() => null)
          if (state) locked = state.locked === true
          await whileLocked(taskId, stopped)
          if (stopped()) throw new PermissionError('Stopped.')
          if (hooks.notice) {
            const { cancelled } = await h.call<{ cancelled: boolean }>('notice', {
              text: `Titan is about to use ${name}`,
              seconds: deps.noticeSeconds ?? NOTICE_SECONDS
            })
            if (cancelled)
              throw new PermissionError(
                `You cancelled it on the notice. Nothing was done in ${name}.`
              )
          }
          const session: Session = {
            taskId,
            apps: new Map([[key(f.path), { facts: f, level, name }]]),
            view: null,
            controls: [],
            controlsHwnd: 0,
            frames: false,
            paused: false,
            stopped: false,
            bar: null,
            unaskedFinal: false,
            wentUnasked: null
          }
          active = session
          deps.onUsing?.(true)
          const started = Date.now()
          const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
          const settle = deps.stepSettleMs ?? 400
          /** A step that can't be done is a broken step, said with its number; it isn't a refusal. */
          const step = <T>(cmd: string, args: Record<string, unknown>): Promise<T> =>
            h.call<T>(cmd, args).catch((e: unknown) => {
              throw new Error(String((e as Error).message ?? e))
            })
          interface Found {
            name?: string
            done?: boolean
            x?: number
            y?: number
            hwnd?: number
          }
          let done = 0
          let failedStep: number | null = 0
          let error: string | null = null
          let byHand = false
          /** A control UI Automation can't use is clicked: from then on it is like computer use (§89.5). */
          const byMouse = async (found: Found, what: string): Promise<{ x: number; y: number }> => {
            if (found.x === undefined || found.y === undefined)
              throw new Error(`${what} can't be used: it has no place on the screen.`)
            if (!byHand) {
              byHand = true
              await h.call('hide')
              await h.call('watch', { on: true })
            }
            if (found.hwnd !== undefined) await h.call('activate', { hwnd: found.hwnd })
            return { x: found.x, y: found.y }
          }
          try {
            await sendPolicy(session)
            await h.call('bar', { text: `Titan is replaying “${recording.title}” in ${name}` })
            const isOpen = async (): Promise<boolean> =>
              (await openWindows()).some((w) => key(w.path) === key(f.path))
            if (!(await isOpen())) {
              await h.call('launch', { path: f.path })
              const until = Date.now() + (deps.launchWaitMs ?? 20_000)
              while (!(await isOpen())) {
                if (Date.now() > until) throw new Error(`${name} didn't open.`)
                await sleep(Math.min(500, settle))
              }
              await sleep(settle * 3)
            }
            const values = hooks.values ?? {}
            for (const [i, s] of recording.steps.entries()) {
              // Stopped, locked or paused: the same as any step of computer use.
              await ready()
              if (stopped()) throw new PermissionError('Stopped.')
              failedStep = i + 1
              hooks.onStep?.(i + 1, describeStep(s))
              switch (s.action) {
                case 'click': {
                  const seen = await step<Found>('peek', { path: f.path, target: s.target })
                  const label = String(seen.name ?? '').trim()
                  if (
                    label &&
                    FINAL_STEP.test(label) &&
                    !(await card(
                      `Click ${quote(label)} in ${name}? This is a final step of the recording (it may send, pay, publish or delete).`,
                      undefined,
                      undefined,
                      'final'
                    ))
                  )
                    throw new PermissionError(
                      `You didn't approve ${quote(label)}. The recording stopped before it.`
                    )
                  const pressed = await step<Found>('press', { path: f.path, target: s.target })
                  if (!pressed.done)
                    await step('click', await byMouse(pressed, quote(label || 'That control')))
                  await sleep(settle)
                  break
                }
                case 'fill': {
                  const text = fillVariables(s.value, recording, values)
                  const filled = await step<Found>('fill', { path: f.path, target: s.target, text })
                  if (!filled.done) {
                    await step('click', await byMouse(filled, 'That field'))
                    await step('key', { keys: 'ctrl+a' })
                    await step('type', { text })
                  }
                  break
                }
                case 'fill_login': {
                  const login = hooks.login(s.site)
                  if (!login)
                    throw new Error(
                      `There is no saved password for ${name}. Add it under Recordings, Saved logins, Desktop apps.`
                    )
                  // Only into a password field of this app: the helper checks both again.
                  const filled = await step<Found>('fill', {
                    path: f.path,
                    target: s.target,
                    text: login.password,
                    secret: true
                  })
                  if (!filled.done)
                    throw new Error(
                      `${name}'s password field can't be filled in by Titan117. Change this step to a pause and type it yourself.`
                    )
                  break
                }
                case 'press':
                  // Enter beside a button that sends or pays asks, as in computer use.
                  await access.key(REPLAY_KEYS[s.key] ?? s.key.toLowerCase())
                  await sleep(settle)
                  break
                case 'pause':
                  await hooks.pause(s.note)
                  break
                default:
                  throw new Error('That step belongs to a browser recording.')
              }
              done = i + 1
            }
            failedStep = null
          } catch (e) {
            if (e instanceof PermissionError) throw e
            error = String((e as Error).message ?? e)
              .split('\n')[0]
              .slice(0, 300)
          } finally {
            await end(session)
          }
          return {
            name: recording.name,
            passed: failedStep === null,
            done,
            failedStep,
            error,
            url: '',
            title: name,
            ms: Date.now() - started
          }
        },

        // The desktop itself has no virtual machine: the engine adds one where it can (vm.ts).
        vmStart() {
          throw new PermissionError(
            'The virtual machine isn’t available here. Tell the user; do not try again.'
          )
        },
        vmStop: async () => false
      }
      return access
    },

    recorder: {
      async apps() {
        const seen = new Map<string, RecordedApp>()
        facts.clear()
        for (const w of await openWindows()) {
          if (w.elevated || seen.has(key(w.path))) continue
          const { facts: f, level } = await levelOf(w.path)
          // Only where a replay could click and type (decisions §89.4, §89.9).
          if (level === 'full') seen.set(key(w.path), { path: f.path, name: appName(f) })
        }
        return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name))
      },

      async start(path) {
        if (active)
          throw new PermissionError(
            'A task is using the desktop right now. Record when it is done.'
          )
        if (recordingNow) throw new PermissionError('A recording is already being made.')
        facts.clear()
        const { facts: f, level } = await levelOf(path)
        const name = appName(f)
        if (level !== 'full')
          throw new PermissionError(
            `${name} is ${level === 'never' ? 'never used by Titan117' : levelWords(level)}, so a recording made in it couldn't be replayed.`
          )
        const h = theHelper()
        await h.call('policy', { apps: [{ path: f.path, level: 'full' }], own: deps.own() })
        recordingNow = {
          app: { path: f.path, name },
          startedAt: Date.now(),
          events: [],
          stopped: false
        }
        try {
          await h.call('record', { on: true, path: f.path, text: `Recording ${name}` })
        } catch (e) {
          recordingNow = null
          await h.call('policy', { apps: [], own: deps.own() }).catch(() => undefined)
          throw e
        }
        return {
          app: name,
          path: f.path,
          startedAt: recordingNow.startedAt,
          events: 0,
          stopped: false
        }
      },

      session() {
        return recordingNow
          ? {
              app: recordingNow.app.name,
              path: recordingNow.app.path,
              startedAt: recordingNow.startedAt,
              events: recordingNow.events.length,
              stopped: recordingNow.stopped
            }
          : null
      },

      async stop() {
        const was = recordingNow
        if (!was) throw new PermissionError('Nothing is being recorded.')
        await stopRecorder()
        recordingNow = null
        return { app: was.app, events: was.events }
      },

      onStopped: (listener) => void stoppedListeners.push(listener)
    },

    async release(taskId) {
      if (active?.taskId === taskId) await end(active)
    },

    control(taskId, n) {
      const found =
        active?.taskId === taskId && Number.isInteger(n) ? active.controls[n - 1] : undefined
      return found ? { name: found.name, type: found.type, password: found.password } : null
    },

    async openApps() {
      const seen = new Map<string, OpenApp>()
      for (const w of await openWindows()) {
        if (w.elevated || seen.has(key(w.path))) continue
        facts.delete(key(w.path))
        seen.set(key(w.path), shown(await factsOf(w.path)))
      }
      return [...seen.values()].filter((a) => !a.own)
    },

    async inspect(path) {
      facts.delete(key(path))
      return shown(await factsOf(path))
    },

    close() {
      active = null
      helper?.close()
      helper = null
    }
  }
}
