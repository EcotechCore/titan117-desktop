/**
 * What the computer-use panel says (decisions §92.4): the companion on the screen and the
 * panel in the chat show the same states with the same words. Pure, so it's tested.
 *
 * The main window gets no companion scene: there the state is read only from what it
 * already has (the task's status, its cards waiting, and its `computer_` tool calls and
 * activity in the current turn). Nothing here decides anything for the engine.
 */
import type { CompanionState } from '../../shared/screen-overlay'
import type {
  Activity,
  Approval,
  ComputerClock,
  ComputerTiming,
  StoredMessage,
  Task
} from '../../shared/protocol'

/** Every state has words as well as a look (design.md §1.6). */
export const STATE_WORDS: Record<CompanionState, string> = {
  idle: '',
  listening: 'Listening',
  thinking: 'Thinking',
  working: 'Working',
  paused: 'Waiting for you',
  error: 'Error',
  done: 'Done'
}

/** The line under the state on the screen, when the engine sent no sentence of its own. */
export const SCREEN_DOING: Record<CompanionState, string> = {
  idle: '',
  listening: 'Speak now, then press the talk key again.',
  thinking: 'Looking at the screen and planning the next step.',
  working: 'Using your apps.',
  paused: 'Answer in Titan117 to go on.',
  error: 'Titan stopped. The task in Titan117 says why.',
  done: 'The result is in Titan117.'
}

/** While these show, the task runs and Esc twice stops it (decisions §89, §92.3). */
export function canStop(state: CompanionState): boolean {
  return state === 'thinking' || state === 'working' || state === 'paused'
}

export function isComputerTool(name: string | null | undefined): boolean {
  return !!name && name.startsWith('computer_')
}

/** A computer tool in plain words, for when no activity line says more. */
const TOOL_WORDS: Record<string, string> = {
  computer_click: 'Clicking',
  computer_drag: 'Dragging',
  computer_type: 'Typing',
  computer_key: 'Pressing keys',
  computer_scroll: 'Scrolling',
  computer_wait: 'Waiting for the app',
  computer_open_app: 'Opening an app',
  computer_look: 'Looking at the screen',
  computer_screenshot: 'Looking at the screen',
  computer_controls: 'Reading the window’s controls',
  computer_guide_look: 'Looking at the screen',
  computer_guide_draw: 'Drawing on your screen',
  computer_plan: 'Making the plan',
  computer_apps: 'Checking which apps it may use',
  computer_vm_start: 'Starting Windows Sandbox',
  computer_vm_stop: 'Closing Windows Sandbox',
  computer_move: 'Moving the pointer',
  computer_hold: 'Holding a key down',
  computer_inspect: 'Looking closer',
  computer_focus: 'Moving to a field',
  computer_select: 'Choosing from a list',
  computer_find: 'Finding a control'
}

export function toolWords(name: string): string {
  return TOOL_WORDS[name] ?? 'Using your apps'
}

/** How long Done and an error stay in the chat after the task ended. */
export const DONE_SHOWS_MS = 8_000
export const ERROR_SHOWS_MS = 20_000
/** The longest line the panel shows. */
const MAX_DOING = 160

export interface ComputerPanelView {
  /** Never `idle`: with nothing to say there is no panel. */
  state: Exclude<CompanionState, 'idle'>
  /** The state in words. */
  words: string
  /** What Titan is doing, in one line; null when the state says it all. */
  doing: string | null
  /** The task still runs: Stop and the Esc hint are shown. */
  stoppable: boolean
  /** When it should next be worked out again (Done and errors go after a while); null: not on a clock. */
  until: number | null
  /**
   * What the talk key heard for this task (decisions §99), for as long as it runs; null
   * when it was typed, and once it ended.
   */
  heard: string | null
}

export interface ComputerPanelInput {
  task: Pick<Task, 'status' | 'note' | 'updatedAt'>
  messages: StoredMessage[]
  approvals: Pick<Approval, 'status' | 'tool' | 'summary' | 'createdAt'>[]
  activity: Pick<Activity, 'at' | 'kind' | 'tool' | 'summary'>[]
}

function line(text: string | null | undefined): string | null {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!clean) return null
  return clean.length > MAX_DOING ? `${clean.slice(0, MAX_DOING - 1)}…` : clean
}

function view(
  state: ComputerPanelView['state'],
  doing: string | null,
  until: number | null = null
): ComputerPanelView {
  return {
    state,
    words: STATE_WORDS[state],
    doing: line(doing),
    stoppable: canStop(state),
    until,
    heard: null
  }
}

/** The activity log's line for a task the talk key started (the engine's `permissions.heard`). */
export const TALK_KEY_TOOL = 'talk_key'

/** The words Titan heard, out of that line: what is between its quotation marks. */
export function heardIn(activity: Pick<Activity, 'tool' | 'summary'>[]): string | null {
  const said = activity.find((a) => a.tool === TALK_KEY_TOOL)
  const words = said ? /“(.*)”/.exec(said.summary)?.[1] : undefined
  return line(words)
}

/**
 * The panel for a task, or null when the task's current turn doesn't use the computer (or
 * it ended a while ago, or the user stopped it).
 */
export function computerPanel(
  detail: ComputerPanelInput,
  now: number = Date.now()
): ComputerPanelView | null {
  const panel = panelOf(detail, now)
  // What Titan heard stays for as long as the task runs, whatever it is doing.
  return panel && panel.stoppable ? { ...panel, heard: heardIn(detail.activity) } : panel
}

function panelOf(detail: ComputerPanelInput, now: number): ComputerPanelView | null {
  const { task, messages, approvals, activity } = detail
  if (task.status === 'stopped') return null

  // The current turn: everything since the user's latest message.
  let from = 0
  let start = 0
  for (let i = messages.length - 1; i >= 0; i--) {
    if (messages[i]!.message.role === 'user') {
      from = i + 1
      start = messages[i]!.createdAt
      break
    }
  }
  const turn = messages.slice(from)
  const calls = turn.flatMap((m) =>
    m.message.role === 'assistant' ? (m.message.toolCalls ?? []) : []
  )
  const pending = approvals.filter((a) => a.status === 'pending')
  const computerActivity = activity.filter((a) => a.at >= start && isComputerTool(a.tool))
  const uses =
    calls.some((c) => isComputerTool(c.name)) ||
    computerActivity.length > 0 ||
    pending.some((a) => isComputerTool(a.tool))
  if (!uses) return null

  const lastDone = computerActivity.reduce<(typeof computerActivity)[number] | null>(
    (latest, a) => (!latest || a.at >= latest.at ? a : latest),
    null
  )

  if (task.status === 'done') {
    const until = task.updatedAt + DONE_SHOWS_MS
    return now < until ? view('done', null, until) : null
  }
  if (task.status === 'error') {
    const until = task.updatedAt + ERROR_SHOWS_MS
    return now < until ? view('error', task.note, until) : null
  }

  // A card of this task waits: the newest one says what for.
  const card = pending.reduce<(typeof pending)[number] | null>(
    (latest, a) => (!latest || a.createdAt >= latest.createdAt ? a : latest),
    null
  )
  if (card) return view('paused', card.summary)
  if (task.status === 'waiting') return view('paused', task.note ?? 'Answer in this chat to go on.')

  // Running. A computer call without its result yet: it is acting now.
  const answered = new Set(
    turn.flatMap((m) => (m.message.role === 'tool' ? [m.message.callId] : []))
  )
  const last = [...turn].reverse().find((m) => m.message.role === 'assistant')
  const open =
    last && last.message.role === 'assistant'
      ? (last.message.toolCalls ?? []).filter((c) => isComputerTool(c.name) && !answered.has(c.id))
      : []
  if (open.length > 0) {
    const call = open[0]!
    // The activity line for this call, when the engine has logged it already.
    const said = lastDone && lastDone.tool === call.name && lastDone.at >= last!.createdAt
    return view('working', said ? lastDone.summary : toolWords(call.name))
  }
  return view('thinking', lastDone ? `Last: ${lastDone.summary}` : 'Planning the next step')
}

/** The timing table's columns (decisions §100.9), in the order the clocks run. */
export const TIMING_COLUMNS: { clock: ComputerClock; words: string }[] = [
  { clock: 'picture', words: 'Picture age' },
  { clock: 'sending', words: 'Sending' },
  { clock: 'firstWord', words: 'First word' },
  { clock: 'running', words: 'Running' },
  { clock: 'app', words: 'App' },
  { clock: 'nextPicture', words: 'Next picture' }
]

/** A time for the table: `—` when it couldn't be read, seconds past ten of them. */
export function timingWords(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '—'
  if (ms >= 10_000) return `${(ms / 1000).toFixed(1)} s`
  return `${Math.round(ms)} ms`
}

export interface TimingTable {
  rows: { key: string; command: string; cells: string[] }[]
  /** The middle value of each clock. */
  middle: string[]
}

/** The latest task's timing log as the panel shows it; null when it has none. */
export function timingTable(rows: ComputerTiming[]): TimingTable | null {
  if (!rows.length) return null
  const middle = TIMING_COLUMNS.map(({ clock }) => {
    const v = rows
      .map((r) => r.ms[clock])
      .filter((x): x is number => typeof x === 'number')
      .sort((a, b) => a - b)
    return timingWords(v.length ? v[Math.floor(v.length / 2)] : null)
  })
  return {
    rows: rows.map((r) => ({
      key: `${r.turn}.${r.n}.${r.at}`,
      command: `${r.turn}.${r.n} ${r.command}`,
      cells: TIMING_COLUMNS.map(({ clock }) => timingWords(r.ms[clock]))
    })),
    middle
  }
}
