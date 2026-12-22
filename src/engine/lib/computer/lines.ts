/**
 * Lines run while the model writes (decisions §90.6). In a computer-use task
 * the model may answer with plain lines, one command each:
 *
 *     click #12            click 640 400 right        click #3 double
 *     type "March totals"  type #4 "March totals"
 *     key ctrl+s           key down x3
 *     scroll #3 down 3     scroll 640 400 up
 *     drag 100 200 300 400
 *     wait 1               screenshot                 done "Saved the sheet"
 *
 * and, since decisions §100.11 and §100.13:
 *
 *     move #12             move 640 400
 *     hold shift           release shift              hold mouse [left|right]   release mouse
 *     inspect X Y W H      focus #4                   open "Outlook"            find "Save"
 *
 * Nothing runs here. Each line becomes the matching `computer_*` call, and the
 * runtime sends that call through the permission layer like any other. The
 * lines are the model's text, so they are data: the reader is strict, and a
 * line it can't read stops the turn instead of being guessed at.
 *
 *   - at most 6 lines a turn;
 *   - a refused or failed line, or any card, stops the turn: the lines after
 *     it are not run, and the model is told which ran;
 *   - a line the stream repeats (a retried reply) runs once (`StreamGuard`);
 *   - a reply that starts with ordinary words is an answer, not commands:
 *     nothing in it runs.
 *
 * The idea, and `StreamGuard`, come from freefall (MIT; see SOURCES.md):
 * `src/freefall/commands.py` and `src/freefall/brain/stream_guard.py`.
 */
import type { ComputerLines, ToolCall } from '../../../shared/protocol'

/** How many lines one reply may run (decisions §90.6). */
export const MAX_LINES = 6

export type LineCall = Pick<ToolCall, 'name' | 'input'>

export type ParsedLine =
  | { kind: 'blank' }
  | { kind: 'command'; raw: string; call: LineCall }
  | { kind: 'done'; raw: string; summary: string }
  | { kind: 'unreadable'; raw: string; why: string }

/** Where a piece of the reply sits, when the provider can say: its place in the reply and which attempt. */
export interface TextAt {
  offset: number
  attempt: number
}

type Token = string | { text: string }

/** Words and "quoted text". Null when a quote is left open or stuck to a word. */
function tokens(line: string): Token[] | null {
  const out: Token[] = []
  let i = 0
  while (i < line.length) {
    if (/\s/.test(line[i])) {
      i++
      continue
    }
    if (line[i] === '"') {
      let j = i + 1
      while (j < line.length && line[j] !== '"') j += line[j] === '\\' ? 2 : 1
      if (j >= line.length) return null
      let text: unknown
      try {
        text = JSON.parse(line.slice(i, j + 1))
      } catch {
        return null
      }
      if (typeof text !== 'string') return null
      i = j + 1
      if (i < line.length && !/\s/.test(line[i])) return null
      out.push({ text })
      continue
    }
    let j = i
    while (j < line.length && !/\s/.test(line[j])) j++
    const word = line.slice(i, j)
    if (word.includes('"')) return null
    out.push(word)
    i = j
  }
  return out
}

const whole = (word: Token | undefined, max: number): number | null => {
  if (typeof word !== 'string' || !/^\d{1,6}$/.test(word)) return null
  const n = Number(word)
  return n <= max ? n : null
}

/** `#12`, or two numbers: where a click or a scroll lands. The rest of the words come back. */
function target(words: Token[]): { at: Record<string, number>; rest: Token[] } | null {
  const first = words[0]
  if (typeof first === 'string' && /^#\d{1,4}$/.test(first)) {
    const control = Number(first.slice(1))
    return control >= 1 ? { at: { control }, rest: words.slice(1) } : null
  }
  const x = whole(words[0], 100_000)
  const y = whole(words[1], 100_000)
  return x === null || y === null ? null : { at: { x, y }, rest: words.slice(2) }
}

const DIRECTIONS = new Set(['up', 'down', 'left', 'right'])

/** One line of the model's reply. Never throws: what can't be read says why. */
export function parseLine(raw: string): ParsedLine {
  const line = raw.trim()
  if (!line) return { kind: 'blank' }
  // A code fence around the lines says nothing.
  if (/^```[A-Za-z0-9_-]*$/.test(line)) return { kind: 'blank' }
  const no = (why: string): ParsedLine => ({ kind: 'unreadable', raw: line, why })
  const read = tokens(line)
  if (!read || !read.length) return no('a quote is left open')
  const [first, ...rest] = read
  if (typeof first !== 'string') return no('it does not start with a command')
  const command = (name: string, input: Record<string, unknown>): ParsedLine => ({
    kind: 'command',
    raw: line,
    call: { name, input }
  })
  switch (first.toLowerCase()) {
    case 'click': {
      const where = target(rest)
      if (!where) return no('click needs #N or X Y')
      const input: Record<string, unknown> = { ...where.at }
      for (const word of where.rest) {
        if (typeof word !== 'string') return no('click takes no text')
        const w = word.toLowerCase()
        if ((w === 'left' || w === 'right' || w === 'middle') && !('button' in input))
          input['button'] = w
        else if ((w === 'double' || w === 'triple') && !('clicks' in input))
          input['clicks'] = w === 'double' ? 2 : 3
        else return no(`"${word}" is not a way to click`)
      }
      return command('computer_click', input)
    }
    case 'type': {
      const control =
        typeof rest[0] === 'string' && /^#\d{1,4}$/.test(rest[0]) ? Number(rest[0].slice(1)) : null
      const text = rest[control === null ? 0 : 1]
      if (rest.length !== (control === null ? 1 : 2) || !text || typeof text === 'string')
        return no('type needs "text", or #N "text"')
      if (control === 0) return no('there is no control #0')
      return command('computer_type', { ...(control === null ? {} : { control }), text: text.text })
    }
    case 'key': {
      const keys = rest[0]
      if (typeof keys !== 'string' || !/^[A-Za-z0-9_]+(\+[A-Za-z0-9_]+)*$/.test(keys))
        return no('key needs one key or keys joined with +')
      if (rest.length === 1) return command('computer_key', { keys })
      const times = rest[1]
      if (rest.length !== 2 || typeof times !== 'string' || !/^x\d{1,3}$/i.test(times))
        return no('after the key only xN may follow')
      const repeat = Number(times.slice(1))
      if (repeat < 1 || repeat > 100) return no('a key is pressed 1 to 100 times')
      return command('computer_key', { keys, repeat })
    }
    case 'scroll': {
      const where = target(rest)
      const direction = where?.rest[0]
      if (!where || typeof direction !== 'string' || !DIRECTIONS.has(direction.toLowerCase()))
        return no('scroll needs #N or X Y, then up, down, left or right')
      if (where.rest.length === 1)
        return command('computer_scroll', { ...where.at, direction: direction.toLowerCase() })
      const amount = whole(where.rest[1], 20)
      if (where.rest.length !== 2 || amount === null || amount < 1)
        return no('scroll takes 1 to 20 steps')
      return command('computer_scroll', {
        ...where.at,
        direction: direction.toLowerCase(),
        amount
      })
    }
    case 'drag': {
      const n = rest.map((word) => whole(word, 100_000))
      if (rest.length !== 4 || n.some((each) => each === null)) return no('drag needs X1 Y1 X2 Y2')
      return command('computer_drag', { from_x: n[0], from_y: n[1], to_x: n[2], to_y: n[3] })
    }
    case 'wait': {
      const s = rest[0]
      if (rest.length !== 1 || typeof s !== 'string' || !/^\d{1,2}(\.\d)?$/.test(s))
        return no('wait needs a number of seconds')
      if (Number(s) > 30) return no('a wait lasts 30 seconds at most')
      return command('computer_wait', { seconds: Number(s) })
    }
    case 'screenshot':
      return rest.length ? no('screenshot takes nothing') : command('computer_look', {})
    case 'move': {
      const where = target(rest)
      if (!where || where.rest.length) return no('move needs #N or X Y')
      return command('computer_move', where.at)
    }
    case 'hold':
    case 'release': {
      const release = first.toLowerCase() === 'release'
      const what = rest[0]
      if (typeof what !== 'string') return no(`${first.toLowerCase()} needs a key, or mouse`)
      if (what.toLowerCase() === 'mouse') {
        const button = rest[1]
        if (rest.length > 2 || (button !== undefined && typeof button !== 'string'))
          return no(`${first.toLowerCase()} mouse takes left or right`)
        const b = typeof button === 'string' ? button.toLowerCase() : 'left'
        if (b !== 'left' && b !== 'right')
          return no(`${first.toLowerCase()} mouse takes left or right`)
        return command('computer_hold', {
          mouse: b,
          ...(release ? { release: true } : {})
        })
      }
      if (rest.length !== 1 || !/^(?:ctrl|alt|shift)$/i.test(what))
        return no(`${first.toLowerCase()} takes ctrl, alt or shift, or mouse`)
      return command('computer_hold', {
        key: what.toLowerCase(),
        ...(release ? { release: true } : {})
      })
    }
    case 'inspect': {
      const n = rest.map((word) => whole(word, 100_000))
      if (rest.length !== 4 || n.some((each) => each === null))
        return no('inspect needs X Y W H from the latest picture')
      if (n[2]! < 1 || n[3]! < 1) return no('inspect needs a width and a height')
      return command('computer_inspect', { x: n[0], y: n[1], w: n[2], h: n[3] })
    }
    case 'focus': {
      const where = target(rest)
      if (!where || !('control' in where.at) || where.rest.length) return no('focus needs #N')
      return command('computer_focus', where.at)
    }
    case 'select':
    case 'choose': {
      const where = target(rest)
      const said = where?.rest[0]
      if (
        !where ||
        !('control' in where.at) ||
        where.rest.length !== 1 ||
        said === undefined ||
        typeof said === 'string' ||
        !said.text.trim()
      )
        return no('select needs #N and one "quoted" item')
      return command('computer_select', { control: where.at.control, item: said.text })
    }
    case 'open':
    case 'find': {
      const said = rest[0]
      if (rest.length !== 1 || typeof said === 'string' || !said.text.trim())
        return no(`${first.toLowerCase()} needs one "quoted" name`)
      return first.toLowerCase() === 'open'
        ? command('computer_open_app', { app: said.text })
        : command('computer_find', { what: said.text })
    }
    case 'done': {
      if (rest.length === 0) return { kind: 'done', raw: line, summary: '' }
      const said = rest[0]
      if (rest.length !== 1 || typeof said === 'string')
        return no('done takes nothing, or one "summary"')
      return { kind: 'done', raw: line, summary: said.text }
    }
    default:
      return no('it is not one of the commands')
  }
}

/** Chunks waiting for a gap; beyond this the stream is broken. */
const MAX_PENDING = 256

/**
 * Each part of the reply once, in order. A provider that retries a reply, or
 * hands a chunk over twice or out of order, says where each piece sits
 * (`TextAt`); the guard passes on only text that is new, and says so
 * (`diverged`) when a new attempt disagrees with lines that already ran.
 * Pieces without a place pass through: the model may write the same line
 * twice on purpose.
 *
 * Translated from freefall's `brain/stream_guard.py` (MIT).
 */
export class StreamGuard {
  /** What was passed on: the reply as the line reader sees it. */
  text = ''
  /** Why the stream can't be trusted any more, or null. */
  diverged: string | null = null
  private attempt = 0
  /** This attempt's text, whole from its start. */
  private got = ''
  /** Pieces that arrived ahead of a gap, by their place. */
  private pending = new Map<number, string>()

  /** The new text to pass on ("" when the piece adds nothing yet). */
  feed(chunk: string, at?: TextAt): string {
    if (this.diverged !== null) return ''
    if (!at) {
      this.got += chunk
      return this.emit()
    }
    // A late piece of an attempt that was replaced.
    if (at.attempt < this.attempt) return ''
    if (at.attempt > this.attempt) {
      this.attempt = at.attempt
      this.got = ''
      this.pending.clear()
    }
    const o = at.offset
    if (!Number.isInteger(o) || o < 0) return this.stop('a piece of the reply had no place')
    const end = o + chunk.length
    const have = this.got.length
    if (end <= have) {
      if (this.got.slice(o, end) !== chunk)
        return this.stop('the same part of the reply arrived with different text')
      return ''
    }
    if (o > have) {
      const waiting = this.pending.get(o)
      if (waiting !== undefined && waiting !== chunk)
        return this.stop('the same part of the reply arrived with different text')
      if (waiting !== undefined) return ''
      if (this.pending.size >= MAX_PENDING) return this.stop('too many pieces out of order')
      this.pending.set(o, chunk)
      return ''
    }
    if (this.got.slice(o) !== chunk.slice(0, have - o))
      return this.stop('the same part of the reply arrived with different text')
    this.got += chunk.slice(have - o)
    this.drain()
    return this.emit()
  }

  private drain(): void {
    while (this.pending.size) {
      const have = this.got.length
      const ready = [...this.pending.keys()].filter((o) => o <= have).sort((a, b) => a - b)
      if (!ready.length) return
      for (const o of ready) {
        const s = this.pending.get(o)!
        this.pending.delete(o)
        const overlap = this.got.length - o
        if (overlap >= s.length) {
          if (this.got.slice(o, o + s.length) !== s) {
            this.stop('the same part of the reply arrived with different text')
            return
          }
          continue
        }
        if (this.got.slice(o) !== s.slice(0, overlap)) {
          this.stop('the same part of the reply arrived with different text')
          return
        }
        this.got += s.slice(overlap)
      }
    }
  }

  /** The part of this attempt beyond what was already passed on, once it agrees with all of that. */
  private emit(): string {
    if (this.diverged !== null) return ''
    const n = this.text.length
    if (this.got.length <= n) {
      if (this.text.slice(0, this.got.length) !== this.got)
        return this.stop('the reply started over with different lines')
      return ''
    }
    if (this.got.slice(0, n) !== this.text)
      return this.stop('the reply started over with different lines')
    const fresh = this.got.slice(n)
    this.text = this.got
    return fresh
  }

  private stop(why: string): string {
    this.diverged = why
    this.pending.clear()
    return ''
  }
}

export interface LineEntry {
  /** The line's place in the reply, counted from 1 among its lines that aren't empty. */
  n: number
  raw: string
  call?: LineCall
  /**
   * `ran`: it went to the permission layer (which may have refused it). `done`: the model's
   * own "done". `unreadable`: it couldn't be read, and stopped the turn. `over`: past the
   * most one reply may run. `not-run`: it came after the turn had stopped.
   */
  state: 'ran' | 'done' | 'unreadable' | 'over' | 'not-run'
}

export interface LineReport {
  /**
   * `lines`: the reply was commands. `prose`: it began with ordinary words, so nothing ran.
   * `none`: it was empty.
   */
  mode: 'lines' | 'prose' | 'none'
  entries: LineEntry[]
  /** The model wrote `done`: its summary ("" when it gave none). */
  done: string | null
  /** Why the lines after some point weren't run, or null when every line ran. */
  stopped: string | null
  /** A reply of ordinary words that also holds lines that read as commands: none of them ran. */
  mixed: boolean
}

export interface LineTurn {
  /** A piece of the reply as it arrives. Complete lines start running at once, in order. */
  feed(text: string, at?: TextAt): void
  /**
   * The reply is over. `text`: all of it, as the provider gives it at the end. `cutOff`: it
   * was cut short, so its last line may be half a line and is never run.
   */
  end(text: string, cutOff?: boolean): Promise<LineReport>
  /** Whether any line was handed over to run so far. */
  readonly started: boolean
}

/**
 * Reads one reply as it streams and hands each command to `run`, one at a
 * time and in order. `run` answers whether the turn goes on: false after a
 * refusal, a failure, a card, or when the task was stopped.
 */
export function createLineTurn(deps: {
  run(call: LineCall, entry: LineEntry): Promise<boolean>
  max?: number
  /** Told when a line is complete and read, before it runs (the speed test times it). */
  onLine?(entry: LineEntry): void
}): LineTurn {
  const max = deps.max ?? MAX_LINES
  const guard = new StreamGuard()
  const entries: LineEntry[] = []
  let buffer = ''
  let mode: LineReport['mode'] = 'none'
  let mixed = false
  let done: string | null = null
  let stopped: string | null = null
  let commands = 0
  let started = false
  let chain: Promise<void> = Promise.resolve()

  function take(raw: string): void {
    const parsed = parseLine(raw)
    if (parsed.kind === 'blank') return
    if (mode === 'none') mode = parsed.kind === 'unreadable' ? 'prose' : 'lines'
    if (mode === 'prose') {
      if (parsed.kind !== 'unreadable') mixed = true
      return
    }
    const entry: LineEntry = {
      n: entries.length + 1,
      raw: parsed.raw,
      state: 'not-run',
      ...(parsed.kind === 'command' ? { call: parsed.call } : {})
    }
    entries.push(entry)
    started = true
    deps.onLine?.(entry)
    // In order, one at a time: a line waits for the one before it to end.
    chain = chain.then(async () => {
      if (stopped !== null) return
      if (parsed.kind === 'unreadable') {
        entry.state = 'unreadable'
        stopped = `line ${entry.n} can't be read as a command (${parsed.why})`
        return
      }
      if (parsed.kind === 'done') {
        entry.state = 'done'
        done = parsed.summary
        stopped = 'you wrote done'
        return
      }
      if (++commands > max) {
        entry.state = 'over'
        stopped = `one reply runs at most ${max} lines`
        return
      }
      entry.state = 'ran'
      const go = await deps.run(parsed.call, entry).catch(() => false)
      if (!go) stopped = `line ${entry.n} did not go through`
    })
  }

  function read(fresh: string): void {
    buffer += fresh
    let newline: number
    while ((newline = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, newline)
      buffer = buffer.slice(newline + 1)
      take(line)
    }
  }

  function distrust(): void {
    const why = guard.diverged
    if (why === null) return
    buffer = ''
    chain = chain.then(() => {
      stopped ??= `${why}, after some had already run`
    })
  }

  return {
    get started() {
      return started
    },
    feed(text, at) {
      read(guard.feed(text, at))
      distrust()
    },
    async end(text, cutOff = false) {
      if (guard.diverged === null) {
        // What the provider never streamed (it gives the whole reply only at the end).
        if (text.startsWith(guard.text)) read(text.slice(guard.text.length))
        else if (guard.text.trim() !== text.trim()) {
          buffer = ''
          chain = chain.then(() => {
            stopped ??= 'the reply ended differently from how it was streamed'
          })
        }
      }
      distrust()
      const last = buffer
      buffer = ''
      if (last.trim()) {
        if (!cutOff) take(last)
        else if (mode === 'lines')
          chain = chain.then(() => {
            stopped ??= 'the reply was cut short, so its last line was not run'
          })
      }
      await chain
      return { mode, entries, done, stopped, mixed }
    }
  }
}

const SAID: Record<LineEntry['state'], string> = {
  ran: 'ran (its result is above)',
  done: 'done',
  unreadable: "couldn't be read as a command; nothing was done for it",
  over: 'not run',
  'not-run': 'not run'
}

/** What the model is told about its lines: which ran, which didn't, and why it stopped. */
export function lineSummary(report: LineReport): string {
  if (report.mode !== 'lines')
    return 'Nothing was run: your reply mixed ordinary words with command lines. Write command lines only (nothing else in the reply), or a plain answer with no command lines.'
  const lines = report.entries.map((e) => `${e.n}. ${e.raw.slice(0, 120)}: ${SAID[e.state]}`)
  return [
    'Your lines:',
    ...lines,
    ...(report.stopped && report.done === null
      ? [
          `The turn stopped there: ${report.stopped}. Lines marked "not run" did nothing; look at the screen before writing them again.`
        ]
      : [])
  ].join('\n')
}

/** Added to the instructions of a computer-use task whose model may write lines. */
export const LINES_RULES = [
  'Desktop apps, the fast way: once your plan is approved, you may answer with command lines instead of tool calls. Each line runs the moment you finish writing it.',
  'A reply of command lines holds nothing else: one command per line, no other words, no numbering, no code fences, and no tool calls in the same reply. At most 6 lines, then stop: you are shown the screen and the numbered controls again.',
  'The commands:',
  '  click #N                     (a control by its number in the latest list)',
  '  click X Y [right|middle] [double|triple]   (a point in the latest picture)',
  '  type "text"                  (types where the cursor is)',
  '  type #N "text"               (puts the text in control N, replacing what it holds)',
  '  key ctrl+s                   (one key or a shortcut; add x3 to press it 3 times)',
  '  scroll #N down 3             (or: scroll X Y up|down|left|right [steps])',
  '  drag X1 Y1 X2 Y2',
  '  wait 1                       (seconds)',
  '  move #N                      (or: move X Y; moves the pointer, nothing is clicked)',
  '  hold shift                   (or ctrl, alt; hold mouse [left|right]; then release shift, release mouse. Everything held is let go when your reply ends)',
  '  inspect X Y W H              (a close-up of that part of the latest picture, at full size)',
  '  focus #N                     (puts the keyboard in control N; never a password field)',
  '  select #N "item"             (chooses that item in list or drop-down N, also far down or closed: use it instead of scrolling or opening)',
  '  open "name"                  (one of the task\'s apps, a folder, a web address, or a mailto: draft)',
  '  find "words"                 (finds controls by their name in the task\'s windows and numbers them)',
  '  screenshot                   (look again now)',
  '  done "what you did"          (the task is finished)',
  'Prefer #N over points: it is exact. A control that changed since the list was read is refused; read the new list and try again. When the control you want has no number, find "its name" first; when find finds nothing, inspect the area, then use a point.',
  'If a line is refused or fails, or the user is asked something, the lines after it are not run and you are told which ran. A line that is not exactly one of the commands stops the turn.',
  'To say something to the user, or when you are finished, write a plain answer with no command lines (or done "…").',
  'When your lines finish the task and each one says by itself that it worked (a field filled, a button pressed), end the same reply with done "what you did": a line that fails stops the reply before done, so done is reached only when every line before it worked. When you need to see the result to answer, leave done out and you are shown the screen.'
].join('\n')

/** How a task's model is told to work in desktop apps: by lines, or by tool calls only. */
export type LinesChoice = ComputerLines

/**
 * Whether a computer-use step may be answered with lines (decisions §90.6).
 * Lines are plain text, so they work with every model. By default they are on
 * wherever our own tools are used, and off for Claude on the user's Anthropic
 * key, which keeps Claude's own computer toolset until a real desktop was
 * timed (§90.7). The user's choice in Settings wins.
 */
export function linesFor(source: string, usesToolset: boolean, choice: LinesChoice): boolean {
  if (choice === 'lines') return true
  if (choice === 'tools') return false
  return !(source === 'anthropic' && usesToolset)
}
