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

/** Why the helper can't be used on this laptop, or null when it can. */
export function helperProblem(path: string | null | undefined): string | null {
  if (process.platform !== 'win32')
    return 'Using desktop apps works on Windows only for now. Tell the user; do not try again.'
  if (!path || !existsSync(path))
    return "This copy of Titan117 doesn't have the part that uses desktop apps. Tell the user; do not try again."
  return null
}

/** Why the helper didn't start, in words for the user. */
export function startProblem(error: NodeJS.ErrnoException): Error {
  return new PermissionError(
    /UNKNOWN|EPERM|EACCES/.test(String(error.code))
      ? "Windows didn't let the part that uses desktop apps start (an unsigned program may be blocked on this laptop). Tell the user; do not try again."
      : `The part that uses desktop apps didn't start: ${error.message}`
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
