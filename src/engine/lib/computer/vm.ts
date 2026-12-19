/**
 * Computer use in a virtual machine (feature 8.7; decisions §89.13): Windows
 * Sandbox, a fresh Windows that is gone when it closes. Our helper is mapped
 * into it read-only and started at sign-in; commands and answers travel as
 * small files in one folder both sides see (`wsb exec` returns no output).
 * Clipboard, microphone, camera and printers are off, Protected Client is on,
 * the virtual GPU is off, and the network is off unless the user switched it
 * on for this task. One at a time. Inside it only paying, ordering and deleting ask (§91.7).
 *
 * What the virtual machine writes into the exchange folder is untrusted: only
 * numbered files of a sane size are read, as JSON, and never followed anywhere.
 */
import { spawn } from 'child_process'
import { existsSync } from 'fs'
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'fs/promises'
import { join, win32 } from 'path'
import { PermissionError } from '../folders'
import { NO_DESKTOP, type ComputerHelper, type HelperEvent } from './helper'
import type { ComputerSettings } from './levels'
import { createComputerHost, type ComputerAccess, type ComputerHost } from './service'

// The virtual machine is Windows: its paths are Windows paths wherever this code runs.
const { basename, dirname } = win32

const IN_VM = 'C:\\Titan117'
const VM_DESKTOP = 'C:\\Users\\WDAGUtilityAccount\\Desktop'
/** A screenshot as JSON is a few megabytes; nothing the helper says is larger than this. */
const MAX_ANSWER = 40 * 1024 * 1024
const NUMBERED = /^\d{8}\.json$/

export const SANDBOX_OFF =
  'Windows Sandbox is off on this laptop (it needs Windows Pro, Enterprise or Education). To switch it on: Start → “Turn Windows features on or off” → tick “Windows Sandbox” → OK → restart. Tell the user; do not try again.'

const xml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

export interface VmFolder {
  /** The folder on the laptop. */
  host: string
  /** Its name on the virtual machine's desktop. */
  name: string
}

/** Names for the shared folders on the VM's desktop: plain, and no two alike. */
export function vmFolders(hosts: string[]): VmFolder[] {
  const taken = new Set<string>()
  return hosts.map((host) => {
    const base =
      basename(host)
        .replace(/[^\p{L}\p{N} ._-]/gu, '')
        .replace(/^[ .]+|[ .]+$/g, '')
        .slice(0, 60) || 'Folder'
    let name = base
    for (let n = 2; taken.has(name.toLowerCase()); n++) name = `${base} ${n}`
    taken.add(name.toLowerCase())
    return { host, name }
  })
}

/** The `.wsb` file for one task's virtual machine. */
export function vmConfig(input: {
  /** The folder our helper is in: mapped read-only. */
  helperDir: string
  helper: string
  /** The folder for commands and answers: the only one the VM can write to. */
  exchangeDir: string
  folders: VmFolder[]
  network: boolean
}): string {
  const mapped = (host: string, inside: string, readOnly: boolean): string[] => [
    '    <MappedFolder>',
    `      <HostFolder>${xml(host)}</HostFolder>`,
    `      <SandboxFolder>${xml(inside)}</SandboxFolder>`,
    `      <ReadOnly>${readOnly}</ReadOnly>`,
    '    </MappedFolder>'
  ]
  return [
    '<Configuration>',
    `  <Networking>${input.network ? 'Enable' : 'Disable'}</Networking>`,
    '  <VGpu>Disable</VGpu>',
    '  <ProtectedClient>Enable</ProtectedClient>',
    '  <ClipboardRedirection>Disable</ClipboardRedirection>',
    '  <PrinterRedirection>Disable</PrinterRedirection>',
    '  <AudioInput>Disable</AudioInput>',
    '  <VideoInput>Disable</VideoInput>',
    '  <MemoryInMB>4096</MemoryInMB>',
    '  <MappedFolders>',
    ...mapped(input.helperDir, `${IN_VM}\\helper`, true),
    ...mapped(input.exchangeDir, `${IN_VM}\\exchange`, false),
    // The user's chosen folders: looked at, never changed.
    ...input.folders.flatMap((f) => mapped(f.host, `${VM_DESKTOP}\\${f.name}`, true)),
    '  </MappedFolders>',
    '  <LogonCommand>',
    `    <Command>${xml(`"${IN_VM}\\helper\\${input.helper}" --exchange "${IN_VM}\\exchange"`)}</Command>`,
    '  </LogonCommand>',
    '</Configuration>',
    ''
  ].join('\r\n')
}

/** Where Windows keeps Windows Sandbox's program. */
export function sandboxProgram(windowsDir = process.env['SystemRoot'] ?? 'C:\\Windows'): string {
  return join(windowsDir, 'System32', 'WindowsSandbox.exe')
}

/**
 * The helper on the other side of a folder: each command is a numbered file
 * in `in`, each answer and event a numbered file in `out`.
 */
export function createExchangeHelper(
  dir: string,
  options: { pollMs?: number; timeoutMs?: number; firstTimeoutMs?: number } = {}
): ComputerHelper {
  const pollMs = options.pollMs ?? 50
  const timeoutMs = options.timeoutMs ?? 60_000
  const waiting = new Map<
    number,
    { resolve(v: unknown): void; reject(e: Error): void; timer: NodeJS.Timeout }
  >()
  const listeners: ((event: HelperEvent) => void)[] = []
  let next = 0
  let closed = false
  let timer: NodeJS.Timeout | null = null
  let reading = false
  const inDir = join(dir, 'in')
  const outDir = join(dir, 'out')

  function take(message: Record<string, unknown>): void {
    if (typeof message['event'] === 'string') {
      for (const listener of listeners) listener(message as unknown as HelperEvent)
      return
    }
    const id = Number(message['id'])
    const pending = waiting.get(id)
    if (!pending) return
    waiting.delete(id)
    clearTimeout(pending.timer)
    if (message['ok'] === true) pending.resolve(message)
    else if (message['refused'] === true)
      pending.reject(new PermissionError(String(message['error'] ?? 'Refused.').slice(0, 500)))
    else pending.reject(new Error(String(message['error'] ?? 'It failed.').slice(0, 500)))
  }

  async function read(): Promise<void> {
    if (reading || closed) return
    reading = true
    try {
      const names = (await readdir(outDir).catch(() => [] as string[]))
        .filter((n) => NUMBERED.test(n))
        .sort()
      for (const name of names) {
        const file = join(outDir, name)
        try {
          const info = await stat(file)
          // Only a plain file of a sane size; anything else is thrown away unread.
          if (info.isFile() && info.size <= MAX_ANSWER) {
            const message: unknown = JSON.parse(await readFile(file, 'utf8'))
            if (message && typeof message === 'object' && !Array.isArray(message))
              take(message as Record<string, unknown>)
          }
        } catch {
          // Not JSON, or gone: skipped.
        }
        await rm(file, { force: true }).catch(() => undefined)
      }
    } finally {
      reading = false
    }
  }

  function watch(): void {
    if (timer || closed) return
    timer = setInterval(() => void read(), pollMs)
    timer.unref?.()
  }

  return {
    async call<T>(cmd: string, args: Record<string, unknown> = {}): Promise<T> {
      if (closed) throw new Error('The virtual machine is closed.')
      const id = ++next
      const name = String(id).padStart(8, '0')
      await mkdir(inDir, { recursive: true })
      await mkdir(outDir, { recursive: true })
      if (closed) throw new Error('The virtual machine is closed.')
      const answer = new Promise<T>((resolve, reject) => {
        const limit = setTimeout(
          () => {
            if (waiting.delete(id))
              reject(
                new Error(
                  'The virtual machine didn’t answer. Its window may be closed, minimized or still starting.'
                )
              )
            // The first answer waits for a fresh Windows to start and sign in.
          },
          id === 1 ? (options.firstTimeoutMs ?? timeoutMs) : timeoutMs
        )
        limit.unref?.()
        waiting.set(id, { resolve: resolve as (v: unknown) => void, reject, timer: limit })
      })
      // `close()` may reject it while the request is still being written below, before
      // anyone awaits it. Marked as handled here; the caller still gets the rejection.
      answer.catch(() => undefined)
      try {
        // Whole or not at all: written beside, then renamed.
        const beside = join(inDir, `${name}.tmp`)
        await writeFile(beside, JSON.stringify({ id, cmd, ...args }), 'utf8')
        await rename(beside, join(inDir, `${name}.json`))
      } catch (error) {
        const pending = waiting.get(id)
        if (pending) {
          waiting.delete(id)
          clearTimeout(pending.timer)
        }
        throw closed ? new Error('The virtual machine is closed.') : error
      }
      watch()
      return answer
    },
    onEvent(listener) {
      listeners.push(listener)
      watch()
    },
    close() {
      closed = true
      if (timer) clearInterval(timer)
      timer = null
      for (const w of waiting.values()) {
        clearTimeout(w.timer)
        w.reject(new Error('The virtual machine is closed.'))
      }
      waiting.clear()
    }
  }
}

export interface VmState {
  taskId: string
  network: boolean
  folders: VmFolder[]
  startedAt: number
}

export interface ComputerVm {
  /** Opens the virtual machine for a task and waits for our helper inside it. */
  start(taskId: string, options: { folders: string[]; network: boolean }): Promise<VmState>
  /** Closes it; everything in it is gone. */
  stop(taskId: string): Promise<boolean>
  state(): VmState | null
  /** Computer use inside it, for the task that opened it. */
  host(): ComputerHost | null
}

export function createComputerVm(deps: {
  /** Our helper program, or null where there is none. */
  helperPath(): string | null
  settings(): ComputerSettings
  /** A folder of ours for the `.wsb` file and the exchange folder. */
  workDir: string
  onStop?(taskId: string): void
  program?: string
  launch?(program: string, wsb: string): void
  /** The other side of the exchange folder (tests). */
  connect?(exchangeDir: string): ComputerHelper
  /** How long a fresh Windows may take to start and sign in. */
  bootMs?: number
}): ComputerVm {
  let running: {
    state: VmState
    helper: ComputerHelper
    host: ComputerHost
    exchange: string
  } | null = null
  let starting = false
  let count = 0

  async function close(): Promise<void> {
    const was = running
    running = null
    if (!was) return
    await was.host.release(was.state.taskId).catch(() => undefined)
    // Its Windows shuts down, which closes Windows Sandbox and wipes it.
    await Promise.race([
      was.helper.call('shutdown').catch(() => undefined),
      new Promise((done) => setTimeout(done, 3000))
    ])
    was.helper.close()
    await rm(was.exchange, { recursive: true, force: true }).catch(() => undefined)
  }

  return {
    state: () => running?.state ?? null,
    host: () => running?.host ?? null,

    async start(taskId, options) {
      if (process.platform !== 'win32' && !deps.launch)
        throw new PermissionError(
          'The virtual machine works on Windows only for now. Tell the user; do not try again.'
        )
      if (running || starting)
        throw new PermissionError(
          running?.state.taskId === taskId
            ? 'The virtual machine is already open for this task.'
            : 'Another task has the virtual machine open. Only one can run at a time; try again when it is closed.'
        )
      const program = deps.program ?? sandboxProgram()
      if (!deps.launch && !existsSync(program)) throw new PermissionError(SANDBOX_OFF)
      const helperPath = deps.helperPath()
      if (!helperPath || (!deps.connect && !existsSync(helperPath)))
        throw new PermissionError(
          `${NO_DESKTOP}: the part that uses desktop apps is missing from it (installing Titan117 again puts it back).`
        )
      starting = true
      const exchange = join(deps.workDir, `exchange-${Date.now()}-${++count}`)
      let helper: ComputerHelper | null = null
      try {
        await rm(deps.workDir, { recursive: true, force: true })
        await mkdir(join(exchange, 'in'), { recursive: true })
        await mkdir(join(exchange, 'out'), { recursive: true })
        const folders = vmFolders(options.folders)
        const wsb = join(deps.workDir, 'titan117-computer.wsb')
        await writeFile(
          wsb,
          vmConfig({
            helperDir: dirname(helperPath),
            helper: basename(helperPath),
            exchangeDir: exchange,
            folders,
            network: options.network
          })
        )
        ;(
          deps.launch ??
          ((p, file) =>
            spawn(p, [file], { detached: true, stdio: 'ignore', windowsHide: false }).unref())
        )(program, wsb)
        const bootMs = deps.bootMs ?? 180_000
        helper =
          deps.connect?.(exchange) ?? createExchangeHelper(exchange, { firstTimeoutMs: bootMs })
        const hello = await helper.call<{ version?: number; vm?: boolean }>('hello').catch(() => {
          throw new PermissionError(
            'Windows Sandbox didn’t start in time, or was closed. Tell the user; they can try again.'
          )
        })
        if (hello.vm !== true)
          throw new PermissionError('The virtual machine answered in a way Titan117 doesn’t know.')
        const inside = helper
        const host = createComputerHost({
          helper: () => inside,
          problem: () => null,
          settings: deps.settings,
          // Titan117 isn't in the virtual machine; our helper there is still never used.
          own: () => [`${IN_VM}\\helper\\${basename(helperPath)}`],
          onStop: (id) => deps.onStop?.(id),
          vm: true
        })
        const state: VmState = { taskId, network: options.network, folders, startedAt: Date.now() }
        running = { state, helper: inside, host, exchange }
        return state
      } catch (error) {
        helper?.close()
        await rm(exchange, { recursive: true, force: true }).catch(() => undefined)
        throw error
      } finally {
        starting = false
      }
    },

    async stop(taskId) {
      if (running?.state.taskId !== taskId) return false
      await close()
      return true
    }
  }
}

/**
 * One front for both: a task's computer use goes to the virtual machine while
 * it has one open, and to the desktop otherwise.
 */
export function withVm(desktop: ComputerHost, vm: ComputerVm): ComputerHost {
  return {
    ...desktop,
    forTask(taskId, ask, says) {
      const onDesktop = desktop.forTask(taskId, ask, says)
      let inVm: { host: ComputerHost; access: ComputerAccess } | null = null
      const current = (): ComputerAccess => {
        const host = vm.state()?.taskId === taskId ? vm.host() : null
        if (!host) return onDesktop
        if (inVm?.host !== host) inVm = { host, access: host.forTask(taskId, ask, says) }
        return inVm.access
      }
      const access: Record<string, unknown> = {}
      for (const name of Object.keys(onDesktop))
        access[name] = (...args: unknown[]) => {
          const now = current() as unknown as Record<string, (...a: unknown[]) => unknown>
          return now[name](...args)
        }
      return {
        ...(access as unknown as ComputerAccess),
        async vmStart(options) {
          const state = await vm.start(taskId, options)
          // No plan card inside it (§89.3): the session begins with the machine.
          await vm.host()!.forTask(taskId, ask, says).plan('In the virtual machine', [])
          return state
        },
        vmStop: () => vm.stop(taskId)
      }
    },
    async release(taskId, how) {
      await vm.stop(taskId)
      await desktop.release(taskId, how)
    }
  }
}
