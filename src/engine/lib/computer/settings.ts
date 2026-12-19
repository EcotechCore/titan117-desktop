/**
 * Settings → Computer use (decisions §89.4, §89.8): the user's own changes to
 * what desktop apps may be used. Only the laptop's own window reaches this,
 * through the local API: no tool writes it, so an agent can't, and no remote
 * command does, so a phone, a browser or a chat can't.
 *
 *   - a view-only app may be raised to full, one app at a time, after its warning;
 *   - any app may be added to Never; our own Never list and Titan117 itself stay;
 *   - what one computer-use task may spend before it stops and asks;
 *   - the model a computer-use task runs on (§89.7): the default, or the user's pick;
 *   - how it acts (§90.6), whether a reply goes on after a yes (§90.13), and the small
 *     model's quick checks (§90.9).
 */
import {
  COMPUTER_MODEL_OF_TASK,
  type ComputerOverlayMode,
  type ComputerSettingsState
} from '../../../shared/protocol'
import type { ComputerHost, OpenApp } from './service'
import { readSettings, stillThe, type AppChoice, type ComputerSettings } from './levels'
import { COMPUTER_DEFAULT_MODEL, COMPUTER_DEFAULT_NAME, isModelId } from './model'

export class ComputerSettingsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ComputerSettingsError'
  }
}

/** The most a user may set for one computer-use task. */
export const MAX_TASK_LIMIT_USD = 50

/** `stale`: raised apps whose program was replaced or signed by someone else since; the raise is off. */
export type ComputerSettingsView = ComputerSettingsState

export type ComputerSettingsChange =
  /** `confirmed`: the user read the warning and pressed the button under it. */
  | { action: 'raise'; path: string; confirmed: boolean }
  | { action: 'lower'; path: string }
  | { action: 'never'; path: string }
  | { action: 'allow'; path: string }
  | { action: 'limit'; usd: number }
  /** null: the default again. `COMPUTER_MODEL_OF_TASK`: the task's own. Otherwise a model's id. */
  | { action: 'model'; model: string | null }
  /** How the model acts in desktop apps (decisions §90.6): lines, tool calls, or our default. */
  | { action: 'lines'; lines: 'auto' | 'lines' | 'tools' }
  /** "Go on after I say yes" (decisions §90.13): the rest of a reply's lines run after a yes. */
  | { action: 'goOn'; on: boolean }
  /** The small model's quick checks (decisions §90.9): our default, or none. */
  | { action: 'checks'; checks: 'auto' | 'off' }
  /** Titan on the screen (decisions §92.3): while a task runs, always, or never. */
  | { action: 'overlay'; overlay: ComputerOverlayMode }
  /** Pointer tolerance (decisions §100.12): any move pauses, or only a deliberate one. */
  | { action: 'pointer'; pointer: 'standard' | 'assistive' }

export interface ComputerSettingsService {
  get(): ComputerSettings
  view(): Promise<ComputerSettingsView>
  change(change: ComputerSettingsChange): Promise<ComputerSettings>
}

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** What the window sent, checked. */
export function checkChange(body: unknown): ComputerSettingsChange {
  const from = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const action = from['action']
  if (action === 'limit') {
    const usd = Number(from['usd'])
    if (!Number.isFinite(usd) || usd < 0.1 || usd > MAX_TASK_LIMIT_USD)
      throw new ComputerSettingsError(
        `The limit for one task is between $0.10 and $${MAX_TASK_LIMIT_USD}.`
      )
    return { action, usd: Math.round(usd * 100) / 100 }
  }
  if (action === 'model') {
    const model = from['model']
    if (model === null || model === '') return { action, model: null }
    if (model !== COMPUTER_MODEL_OF_TASK && !isModelId(model))
      throw new ComputerSettingsError('Choose a model from the list.')
    return { action, model }
  }
  if (action === 'lines') {
    const lines = from['lines']
    if (lines !== 'auto' && lines !== 'lines' && lines !== 'tools')
      throw new ComputerSettingsError('Choose one of the three.')
    return { action, lines }
  }
  if (action === 'goOn') {
    if (typeof from['on'] !== 'boolean') throw new ComputerSettingsError('Say on or off.')
    return { action, on: from['on'] }
  }
  if (action === 'checks') {
    const checks = from['checks']
    if (checks !== 'auto' && checks !== 'off')
      throw new ComputerSettingsError('Choose one of the two.')
    return { action, checks }
  }
  if (action === 'overlay') {
    const overlay = from['overlay']
    if (overlay !== 'tasks' && overlay !== 'always' && overlay !== 'off')
      throw new ComputerSettingsError('Choose one of the three.')
    return { action, overlay }
  }
  if (action === 'pointer') {
    const pointer = from['pointer']
    if (pointer !== 'standard' && pointer !== 'assistive')
      throw new ComputerSettingsError('Choose one of the two.')
    return { action, pointer }
  }
  if (action !== 'raise' && action !== 'lower' && action !== 'never' && action !== 'allow')
    throw new ComputerSettingsError('Unknown change.')
  const path = from['path']
  if (typeof path !== 'string' || !path.trim() || path.length > 1024)
    throw new ComputerSettingsError('Name the program.')
  if (action === 'raise') return { action, path, confirmed: from['confirmed'] === true }
  return { action, path }
}

export function createComputerSettings(deps: {
  read(): unknown
  write(next: ComputerSettings): void
  host: ComputerHost
  problem(): string | null
  /** Whether the user's own Anthropic key is there: with it, the default is Claude Sonnet 5.5. */
  hasAnthropicKey?(): boolean
}): ComputerSettingsService {
  const get = (): ComputerSettings => readSettings(deps.read())
  const choice = (app: OpenApp): AppChoice => ({
    path: app.path,
    signer: app.signer,
    name: app.name
  })
  const defaultModel = (): ComputerSettingsView['defaultModel'] =>
    deps.hasAnthropicKey?.() ? { id: COMPUTER_DEFAULT_MODEL, name: COMPUTER_DEFAULT_NAME } : null

  return {
    get,

    async view() {
      const settings = get()
      const problem = deps.problem()
      if (problem) return { problem, settings, apps: [], stale: [], defaultModel: defaultModel() }
      try {
        const apps = await deps.host.openApps()
        const stale: string[] = []
        for (const raised of settings.raised) {
          const now = await deps.host.inspect(raised.path)
          if (
            now.builtIn !== 'view' ||
            !stillThe(raised, { path: now.path, signer: now.signer, original: '', product: '' })
          )
            stale.push(raised.path)
        }
        return { problem: null, settings, apps, stale, defaultModel: defaultModel() }
      } catch (error) {
        // The helper didn't start (Windows may block an unsigned build): the lists still show.
        return {
          problem: (error as Error).message,
          settings,
          apps: [],
          stale: [],
          defaultModel: defaultModel()
        }
      }
    },

    async change(change) {
      const settings = get()
      if (change.action === 'limit') {
        deps.write({ ...settings, taskLimitUsd: change.usd })
        return get()
      }
      if (change.action === 'model') {
        deps.write({ ...settings, model: change.model })
        return get()
      }
      if (change.action === 'lines') {
        deps.write({ ...settings, lines: change.lines })
        return get()
      }
      if (change.action === 'goOn') {
        deps.write({ ...settings, goOn: change.on })
        return get()
      }
      if (change.action === 'checks') {
        deps.write({ ...settings, checks: change.checks })
        return get()
      }
      if (change.action === 'overlay') {
        deps.write({ ...settings, overlay: change.overlay })
        // Shown or taken away at once, not at the next task.
        deps.host.overlay?.refresh()
        return get()
      }
      if (change.action === 'pointer') {
        // Read at the next pause, also in a task that runs now.
        deps.write({ ...settings, pointer: change.pointer })
        return get()
      }
      // Taking a change back needs nothing read: only the list gets shorter.
      if (change.action === 'lower') {
        deps.write({
          ...settings,
          raised: settings.raised.filter((c) => !same(c.path, change.path))
        })
        return get()
      }
      if (change.action === 'allow') {
        deps.write({ ...settings, never: settings.never.filter((c) => !same(c.path, change.path)) })
        return get()
      }
      const problem = deps.problem()
      if (problem) throw new ComputerSettingsError(problem)
      const app = await deps.host.inspect(change.path)
      if (change.action === 'never') {
        if (app.own) throw new ComputerSettingsError('Titan117 itself is never used already.')
        if (app.builtIn === 'never')
          throw new ComputerSettingsError(`${app.name} is never used already.`)
        deps.write({
          ...settings,
          never: [...settings.never.filter((c) => !same(c.path, app.path)), choice(app)],
          // An app can't be both raised and never.
          raised: settings.raised.filter((c) => !same(c.path, app.path))
        })
        return get()
      }
      // A raise: only a view-only app, never one on a Never list, and only after the warning.
      if (app.own || app.builtIn === 'never')
        throw new ComputerSettingsError(`${app.name} is never used, and that can't be changed.`)
      if (settings.never.some((c) => same(c.path, app.path)))
        throw new ComputerSettingsError(
          `${app.name} is on your Never list. Take it off that list first.`
        )
      if (app.builtIn !== 'view' || !app.raiseWarning)
        throw new ComputerSettingsError(
          app.builtIn === 'click'
            ? `${app.name} is click only (a code editor), and that can't be changed.`
            : `${app.name} already has full access.`
        )
      if (!change.confirmed)
        throw new ComputerSettingsError(`Read the warning first: ${app.raiseWarning}`)
      deps.write({
        ...settings,
        raised: [...settings.raised.filter((c) => !same(c.path, app.path)), choice(app)]
      })
      return get()
    }
  }
}
