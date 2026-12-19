/**
 * Environments (decisions §102.2): a named set of folders a chat works in, like a workspace.
 *
 * An environment never allows anything: its folders are folders the user already allowed
 * through the folder dialog, and a task in an environment may use only those. So choosing
 * one narrows where a task may work, and removing a folder from the allowed list takes it
 * out of every environment at once. Kept on this laptop only.
 */
import type { Environment } from './protocol'

export const MAX_ENVIRONMENTS = 30
export const MAX_ENVIRONMENT_FOLDERS = 20
const ID = /^env_[a-z0-9]{6,24}$/

export class EnvironmentError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'EnvironmentError'
  }
}

export function isEnvironmentId(value: unknown): value is string {
  return typeof value === 'string' && ID.test(value)
}

export function newEnvironmentId(): string {
  const bytes = new Uint8Array(8)
  globalThis.crypto.getRandomValues(bytes)
  return `env_${[...bytes].map((b) => (b % 36).toString(36)).join('')}`
}

/** Saved environments, whatever was left there: anything that doesn't read is dropped. */
export function readEnvironments(raw: unknown): Environment[] {
  if (!Array.isArray(raw)) return []
  const out: Environment[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const { id, name, folders } = item as Record<string, unknown>
    if (!isEnvironmentId(id) || seen.has(id)) continue
    if (typeof name !== 'string' || !name.trim() || !Array.isArray(folders)) continue
    seen.add(id)
    out.push({
      id,
      name: name.trim().slice(0, 60),
      folders: [...new Set(folders.filter((f): f is string => typeof f === 'string' && !!f))].slice(
        0,
        MAX_ENVIRONMENT_FOLDERS
      )
    })
    if (out.length >= MAX_ENVIRONMENTS) break
  }
  return out
}

/**
 * A new or changed environment from the window: a name, and one or more folders, each of
 * which must already be allowed. Throws with a sentence the user can act on.
 */
export function checkEnvironment(
  input: unknown,
  allowed: string[]
): { name: string; folders: string[] } {
  const { name, folders } = (input ?? {}) as Record<string, unknown>
  if (typeof name !== 'string' || !name.trim())
    throw new EnvironmentError('Give the environment a name.')
  if (!Array.isArray(folders) || !folders.every((f) => typeof f === 'string'))
    throw new EnvironmentError('Choose the folders for this environment.')
  const chosen = [...new Set(folders as string[])]
  if (!chosen.length) throw new EnvironmentError('Choose at least one folder.')
  if (chosen.length > MAX_ENVIRONMENT_FOLDERS)
    throw new EnvironmentError(`An environment holds up to ${MAX_ENVIRONMENT_FOLDERS} folders.`)
  const stranger = chosen.find((f) => !allowed.includes(f))
  if (stranger !== undefined)
    throw new EnvironmentError(
      'An environment can hold only folders you already allowed. Allow the folder first.'
    )
  return { name: name.trim().slice(0, 60), folders: chosen }
}

/**
 * The folders a task in this environment may use now: those of its folders that are still
 * allowed, in the environment's order (the first is what "." means). Never one that isn't.
 */
export function environmentFolders(environment: Environment, allowed: string[]): string[] {
  return environment.folders.filter((f) => allowed.includes(f))
}

/**
 * Where a task may work: every allowed folder without an environment; with one, only its
 * folders that are still allowed. An environment that is gone, or whose folders were all
 * taken off the allowed list, leaves nothing: the task can't use files until the user picks
 * another, rather than quietly getting every folder back.
 */
export function narrowFolders(
  allowed: string[],
  environmentId: string | null | undefined,
  environments: Environment[]
): string[] {
  if (!environmentId) return allowed
  const environment = environments.find((e) => e.id === environmentId)
  return environment ? environmentFolders(environment, allowed) : []
}
