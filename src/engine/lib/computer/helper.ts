/**
 * The engine's side of the computer-use helper (decisions §89.12): a small
 * signed program of our own in the install folder, started only from here.
 * One JSON command per line goes in, one JSON answer per line comes back;
 * what the helper refuses becomes a PermissionError, like any other refusal.
 */
import { spawn, type ChildProcess } from 'child_process'
import { existsSync } from 'fs'
import { createInterface } from 'readline'
import { PermissionError } from '../folders'

export interface HelperEvent {
  /**
   * `took-over`: the user used their own mouse or keyboard. `continue`: they pressed Continue
   * on the paused bar. `stop`: Esc twice or the bar's Stop. `locked` and `unlocked`: the
   * laptop's lock screen came up or went away. `recorded`: a step the user did while
   * recording in a desktop app (it carries the step). `record-stop`: the bar's "Stop and save".
   */
  event: 'took-over' | 'continue' | 'stop' | 'locked' | 'unlocked' | 'recorded' | 'record-stop'
  why: string
}

export interface ComputerHelper {
  call<T = Record<string, unknown>>(cmd: string, args?: Record<string, unknown>): Promise<T>
  onEvent(listener: (event: HelperEvent) => void): void
  close(): void
}

/**
 * How every "the desktop helper can't be used" sentence starts (decisions §99). The task
 * ends on that one sentence: it never goes on in another tool as if nothing was wrong.
 */
export const NO_DESKTOP = "Titan can't use your desktop apps from this copy"

/** The one sentence for the user out of a refusal, or null when it is about something else. */
export function cantUseDesktop(output: string): string | null {
  const at = output.indexOf(NO_DESKTOP)
  if (at < 0) return null
  const sentence = output.slice(at).split('\n')[0]!.trim()
  return sentence.endsWith('.') ? sentence : `${sentence}.`
}

/** Why the helper can't be used on this laptop, or null when it can. */
export function helperProblem(
  path: string | null | undefined,
  platform: NodeJS.Platform = process.platform
): string | null {
  if (platform !== 'win32')
    return `${NO_DESKTOP}: using desktop apps works on Windows only for now.`
  if (!path || !existsSync(path))
    return `${NO_DESKTOP}: the part that uses desktop apps is missing from it (installing Titan117 again puts it back).`
  return null
}

/** Why the helper didn't start, in words for the user. */
export function startProblem(error: NodeJS.ErrnoException): Error {
  return new PermissionError(
    /UNKNOWN|EPERM|EACCES/.test(String(error.code))
      ? `${NO_DESKTOP}: Windows didn't let the part that uses desktop apps start (an unsigned program may be blocked on this laptop).`
      : `${NO_DESKTOP}: the part that uses desktop apps didn't start (${String(error.message).replace(/\s+/g, ' ').slice(0, 160)}).`
  )
}

export function startHelper(path: string): ComputerHelper {
  let child: ChildProcess | null = null
  let next = 0
  const waiting = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>()
  const listeners: ((event: HelperEvent) => void)[] = []

  function fail(error: Error): void {
    for (const w of waiting.values()) w.reject(error)
    waiting.clear()
    child = null
  }

  function start(): ChildProcess {
    if (child) return child
    // No shell, no arguments, nothing from the environment it doesn't need.
    let started: ChildProcess
    try {
      started = spawn(path, [], {
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
        env: { SystemRoot: process.env['SystemRoot'] ?? 'C:\\Windows' }
      })
    } catch (error) {
      // Windows refuses some programs before they start at all (Smart App Control): spawn throws.
      throw startProblem(error as NodeJS.ErrnoException)
    }
    child = started
    started.on('error', (error) => fail(startProblem(error as NodeJS.ErrnoException)))
    started.on('exit', () => {
      if (child === started) fail(new Error('The part that uses desktop apps stopped.'))
    })
    createInterface({ input: started.stdout! }).on('line', (line) => {
      let message: Record<string, unknown>
      try {
        message = JSON.parse(line) as Record<string, unknown>
      } catch {
        return
      }
      if (typeof message['event'] === 'string') {
        for (const listener of listeners) listener(message as unknown as HelperEvent)
        return
      }
      const pending = waiting.get(Number(message['id']))
      if (!pending) return
      waiting.delete(Number(message['id']))
      if (message['ok'] === true) pending.resolve(message)
      else if (message['refused'] === true)
        pending.reject(new PermissionError(String(message['error'] ?? 'Refused.')))
      else pending.reject(new Error(String(message['error'] ?? 'It failed.')))
    })
    return started
  }

  return {
    call<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      return new Promise<T>((resolve, reject) => {
        let process: ChildProcess
        try {
          process = start()
        } catch (error) {
          return reject(error as Error)
        }
        const id = ++next
        waiting.set(id, { resolve: resolve as (v: unknown) => void, reject })
        process.stdin!.write(`${JSON.stringify({ id, cmd, ...args })}\n`, (error) => {
          if (error && waiting.delete(id)) reject(error)
        })
      })
    },
    onEvent(listener) {
      listeners.push(listener)
    },
    close() {
      // Closing its input makes it put the user's windows back and leave.
      child?.stdin?.end()
      child = null
    }
  }
}
