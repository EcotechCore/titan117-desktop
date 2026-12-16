/**
 * Browser profiles (decisions §82). Titan keeps the original folder
 * `browser-profile`. Every other agent is `own` (one folder for that agent)
 * or a named profile such as "client sites". The choice is the `browser:`
 * line on the agent file and is fixed for a task the first time that task
 * opens the browser.
 *
 * A profile is a folder. This module never reads, writes or copies cookies,
 * and wiping one folder does not touch another. Saved-login lookups are
 * per profile. The six choke-point files are left for a later pass: see
 * browser-profiles.hooks.md.
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { DatabaseSync } from 'node:sqlite'
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync
} from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'

export const DEFAULT_PROFILE_ID = 'default'
export const DEFAULT_PROFILE_DIR = 'browser-profile'
export const PROFILES_DIR = 'browser-profiles'

const NAMED_WORD = /^(own|default)$/i
const PROFILE_ID = /^(?:default|own-[a-z][a-z0-9-]{0,40}|named-[a-z0-9-]{1,40})$/
const LOGIN_SPLIT = '|'

export interface ProfileAgent {
  id: string
  name: string
  /** The `browser:` line, or null when the file does not set one. */
  header: string | null
}

export interface ResolvedProfile {
  id: string
  kind: 'default' | 'own' | 'named'
  label: string
  /** The named profile's own words, such as "client sites". */
  name: string | null
}

export interface ListedProfile {
  id: string
  label: string
  kind: 'default' | 'own' | 'named'
  bytes: number
  agents: string[]
  dir: string
}

export type WipeResult = { ok: true } | { ok: false; problem: string }

/** Same slug as an agent file name (`agents.ts`). */
export function agentSlug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

export function isTitan(nameOrId: string): boolean {
  const key = nameOrId.trim().toLowerCase()
  return key === 'titan'
}

export function isProfileId(id: string): boolean {
  return PROFILE_ID.test(id)
}

export function profileForAgent(
  agent: { name: string },
  header: string | null | undefined
): ResolvedProfile {
  if (isTitan(agent.name))
    return { id: DEFAULT_PROFILE_ID, kind: 'default', label: 'Default (Titan)', name: null }
  const named = namedName(header)
  if (named) {
    const id = `named-${agentSlug(named)}`
    return isProfileId(id)
      ? { id, kind: 'named', label: named, name: named }
      : ownProfile(agent.name)
  }
  return ownProfile(agent.name)
}

function ownProfile(name: string): ResolvedProfile {
  const slug = agentSlug(name)
  const id = `own-${slug}`
  return {
    id: isProfileId(id) ? id : 'own-agent',
    kind: 'own',
    label: name.trim() || 'Own profile',
    name: null
  }
}

/** A named profile's words, or null when the line means "own" (or is Titan's). */
function namedName(header: string | null | undefined): string | null {
  const raw = String(header ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40)
  if (!raw || NAMED_WORD.test(raw)) return null
  if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{0,39}$/u.test(raw)) return null
  if (!/\p{L}/u.test(raw)) return null
  return raw
}

/** The `browser:` line from an agent file, or null when it has none. */
export function browserHeaderFromText(text: string): string | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (!match) return null
  for (const line of match[1].split(/\r?\n/)) {
    const at = line.indexOf(':')
    if (at > 0 && line.slice(0, at).trim() === 'browser') {
      const value = line.slice(at + 1).trim()
      return value || null
    }
  }
  return null
}

/**
 * The header captured while an agent file is parsed. Listing files must not
 * capture, or a save would keep the old line. `undefined` means nothing was
 * edited; `null` means the edit had no `browser:` line.
 */
const pendingHeaders = new Map<string, string | null>()
let suppressCapture = 0

export function withoutBrowserCapture<T>(fn: () => T): T {
  suppressCapture += 1
  try {
    return fn()
  } finally {
    suppressCapture -= 1
  }
}

export function captureBrowserHeader(agentId: string, raw: string | undefined): void {
  if (suppressCapture) return
  pendingHeaders.set(agentId, raw?.trim() ? raw.trim() : null)
}

export function peekBrowserHeader(agentId: string): string | null | undefined {
  return pendingHeaders.has(agentId) ? pendingHeaders.get(agentId)! : undefined
}

export function consumeBrowserHeader(agentId: string): string | null | undefined {
  if (!pendingHeaders.has(agentId)) return undefined
  const value = pendingHeaders.get(agentId)!
  pendingHeaders.delete(agentId)
  return value
}

/** The `browser:` line of a user's agent file. Built-in agents have no file. */
export function readAgentHeader(
  agentsDir: string,
  agentName: string,
  builtInIds: ReadonlySet<string>
): string | null {
  const id = agentSlug(agentName)
  if (!id || builtInIds.has(id) || isTitan(agentName)) return null
  const file = join(agentsDir, `${id}.md`)
  if (!existsSync(file)) return null
  try {
    return browserHeaderFromText(readFileSync(file, 'utf8'))
  } catch {
    return null
  }
}

export type TaskAgent = string | 'missing' | 'unreadable'

/** The agent name stored on a task, from the laptop's database. Read only. */
export function agentFromTaskDb(dataDir: string, taskId: string): TaskAgent {
  const file = join(dataDir, 'titan117.db')
  if (!existsSync(file)) return 'missing'
  let db: DatabaseSync | null = null
  try {
    db = new DatabaseSync(file, { readOnly: true })
    const row = db.prepare('select agent from tasks where id = ?').get(taskId) as
      { agent?: unknown } | undefined
    return typeof row?.agent === 'string' && row.agent.trim() ? row.agent : 'missing'
  } catch {
    return 'unreadable'
  } finally {
    db?.close()
  }
}

export function profileDirectory(dataDir: string, profileId: string): string | null {
  if (!isProfileId(profileId)) return null
  const root = resolve(dataDir)
  const dir =
    profileId === DEFAULT_PROFILE_ID
      ? join(root, DEFAULT_PROFILE_DIR)
      : join(root, PROFILES_DIR, profileId)
  const resolved = resolve(dir)
  const rel = relative(root, resolved)
  if (rel.startsWith('..') || isAbsolute(rel) || rel.split(sep).includes('..')) return null
  return resolved
}

interface Registry {
  named: { id: string; name: string }[]
}

function registryFile(dataDir: string): string {
  return join(dataDir, PROFILES_DIR, 'profiles.json')
}

function readRegistry(dataDir: string): Registry {
  try {
    const parsed = JSON.parse(readFileSync(registryFile(dataDir), 'utf8')) as {
      named?: { id?: unknown; name?: unknown }[]
    }
    const named = (Array.isArray(parsed.named) ? parsed.named : []).flatMap((row) => {
      const id = String(row.id ?? '')
      const name = namedName(String(row.name ?? ''))
      return isProfileId(id) && id.startsWith('named-') && name ? [{ id, name }] : []
    })
    return { named }
  } catch {
    return { named: [] }
  }
}

/** Remember a named profile's words so Settings can show them after a restart. */
export function rememberNamed(dataDir: string, name: string): string | null {
  const clean = namedName(name)
  if (!clean) return null
  const id = `named-${agentSlug(clean)}`
  if (!isProfileId(id)) return null
  const registry = readRegistry(dataDir)
  if (!registry.named.some((row) => row.id === id)) {
    registry.named.push({ id, name: clean })
    registry.named.sort((a, b) => a.name.localeCompare(b.name))
    const file = registryFile(dataDir)
    mkdirSync(join(dataDir, PROFILES_DIR), { recursive: true })
    writeFileSync(file, `${JSON.stringify(registry, null, 2)}\n`, 'utf8')
  }
  return id
}

function directoryBytes(dir: string, limit = 200_000): number {
  if (!existsSync(dir)) return 0
  let total = 0
  let seen = 0
  const stack = [dir]
  while (stack.length && seen < limit) {
    const current = stack.pop()!
    let entries: import('node:fs').Dirent[]
    try {
      entries = readdirSync(current, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (++seen > limit) break
      const path = join(current, entry.name)
      try {
        if (entry.isSymbolicLink()) continue
        if (entry.isDirectory()) stack.push(path)
        else if (entry.isFile()) total += statSync(path).size
      } catch {
        // Gone while we were counting.
      }
    }
  }
  return total
}

export function listBrowserProfiles(
  dataDir: string,
  agents: ProfileAgent[],
  options: { onDiskOnly?: boolean } = {}
): ListedProfile[] {
  const registry = readRegistry(dataDir)
  const byId = new Map<string, ListedProfile>()
  const add = (profile: ResolvedProfile, agentName?: string): void => {
    const dir = profileDirectory(dataDir, profile.id)
    if (!dir) return
    const current = byId.get(profile.id)
    if (current) {
      if (agentName && !current.agents.includes(agentName)) current.agents.push(agentName)
      return
    }
    byId.set(profile.id, {
      id: profile.id,
      label: profile.label,
      kind: profile.kind,
      bytes: directoryBytes(dir),
      agents: agentName ? [agentName] : [],
      dir
    })
  }
  add({ id: DEFAULT_PROFILE_ID, kind: 'default', label: 'Default (Titan)', name: null })
  for (const agent of agents) add(profileForAgent(agent, agent.header), agent.name)
  for (const row of registry.named) {
    if (!byId.has(row.id)) add({ id: row.id, kind: 'named', label: row.name, name: row.name })
  }
  const root = join(resolve(dataDir), PROFILES_DIR)
  if (existsSync(root)) {
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.isSymbolicLink() || !isProfileId(entry.name)) continue
      if (byId.has(entry.name)) continue
      const kind = entry.name.startsWith('named-') ? 'named' : 'own'
      const known = registry.named.find((row) => row.id === entry.name)
      add({
        id: entry.name,
        kind,
        label: known?.name ?? (kind === 'named' ? entry.name.slice(6) : entry.name.slice(4)),
        name: known?.name ?? null
      })
    }
  }
  const list = [...byId.values()].sort((a, b) => a.label.localeCompare(b.label))
  return options.onDiskOnly ? list.filter((profile) => existsSync(profile.dir)) : list
}

/** Delete one profile's folder. Never a path outside the data folder, never another profile. */
export function wipeBrowserProfile(dataDir: string, profileId: string): WipeResult {
  const dir = profileDirectory(dataDir, profileId)
  if (!dir) return { ok: false, problem: 'That is not a browser profile on this laptop.' }
  if (existsSync(dir)) {
    let info: ReturnType<typeof lstatSync>
    try {
      info = lstatSync(dir)
    } catch {
      return { ok: false, problem: 'That profile’s folder could not be read.' }
    }
    if (info.isSymbolicLink() || !info.isDirectory())
      return { ok: false, problem: 'That profile’s folder is a link, so it was left in place.' }
    try {
      rmSync(dir, { recursive: true, force: false })
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT')
        return {
          ok: false,
          problem:
            'This profile is open in the browser. Finish those tasks, or restart Titan117, then wipe it.'
        }
    }
  }
  if (profileId.startsWith('named-')) {
    const registry = readRegistry(dataDir)
    const named = registry.named.filter((row) => row.id !== profileId)
    if (named.length !== registry.named.length) {
      const file = registryFile(dataDir)
      if (named.length) writeFileSync(file, `${JSON.stringify({ named }, null, 2)}\n`, 'utf8')
      else rmSync(file, { force: true })
    }
  }
  return { ok: true }
}

/** Which profile a recording just stopped on, so the store can stamp the file. */
let stoppedRecording: { profileId: string; url: string; at: number } | null = null

export function noteStoppedRecording(profileId: string, url: string): void {
  if (!isProfileId(profileId)) return
  stoppedRecording = { profileId, url, at: Date.now() }
}

/** The profile to stamp on a recording saved in the next few seconds, once. */
export function profileForNewRecording(url: string): string | null {
  const pending = stoppedRecording
  if (!pending) return null
  const fresh = Date.now() - pending.at < 10_000 && pending.url === url
  if (fresh || Date.now() - pending.at >= 10_000) stoppedRecording = null
  return fresh ? pending.profileId : null
}

const loginProfile = new AsyncLocalStorage<string>()

export function currentLoginProfile(): string {
  const current = loginProfile.getStore()
  return current && isProfileId(current) ? current : DEFAULT_PROFILE_ID
}

export function runWithLoginProfile<T>(profileId: string, fn: () => T): T {
  return loginProfile.run(isProfileId(profileId) ? profileId : DEFAULT_PROFILE_ID, fn)
}

export function encodeLoginKey(profileId: string, site: string): string {
  return profileId === DEFAULT_PROFILE_ID ? site : `${profileId}${LOGIN_SPLIT}${site}`
}

export function decodeLoginKey(key: string): { profileId: string; site: string } {
  const at = key.indexOf(LOGIN_SPLIT)
  if (at <= 0) return { profileId: DEFAULT_PROFILE_ID, site: key }
  const profileId = key.slice(0, at)
  if (!isProfileId(profileId) || profileId === DEFAULT_PROFILE_ID)
    return { profileId: DEFAULT_PROFILE_ID, site: key }
  return { profileId, site: key.slice(at + 1) }
}

export function lookupLogin<T>(
  logins: Record<string, T>,
  site: string,
  profileId = currentLoginProfile()
): T | null {
  const host = String(site ?? '').toLowerCase()
  const rows = Object.entries(logins)
    .map(([key, login]) => ({ ...decodeLoginKey(key), login }))
    .filter((row) => row.profileId === profileId)
  const exact = rows.find((row) => row.site === host)
  if (exact) return exact.login
  const parent = rows.find((row) => host.endsWith(`.${row.site}`))
  return parent?.login ?? null
}
