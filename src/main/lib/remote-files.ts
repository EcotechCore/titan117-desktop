/**
 * Getting the user's own files from a paired phone or browser (decisions §75;
 * security.md A1). Off by default, switched on only on this laptop. Nothing
 * here is reachable by an agent, a model or a chat: only remote.ts calls it,
 * for a command sealed by a paired device that carries Convex's proof of a
 * second factor.
 *
 * - **One choice** of where: the usual folders, everything in the user folder
 *   (and drives picked), or chosen folders; with a "leave out" list.
 * - **Ids, never paths:** a search gives ids that work ten minutes, on the
 *   device that asked. The file is checked again when it is read: where it
 *   really is (links followed), and that it may be fetched.
 * - **Secret files** (passwords, keys, .env) have their own switch, are never
 *   in an ordinary search, and need a second factor each, for that file.
 * - Windows, programs, Titan117's own folders, other apps' logins and
 *   browsers' stores can't be fetched at all.
 */
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, promises as fs, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, parse, relative, sep } from 'node:path'

import { isCredentialPath, isInsideFolder, realFolder } from '../../engine/lib/folders'
import {
  FETCH_MAX_FILE_BYTES,
  FETCH_MAX_SECRET_BYTES,
  FILE_PARTS_AT_ONCE,
  FILE_PART_BYTES,
  type FilesProof,
  type RemoteCommand,
  type RemoteEvent,
  type RemoteFile
} from '../../shared/remote-protocol'
import type { FetchedFile, RemoteFilesSettings, RemoteFilesView } from '../../shared/remote-views'

const FOUND_MS = 10 * 60_000
const BUFFER_MS = 3 * 60_000
const SEARCH_MS = 5_000
const SEARCH_ENTRIES = 150_000
const SEARCH_RESULTS = 40
export const FILES_PER_DAY = 100
const BYTES_PER_DAY = 300 * 1024 * 1024
export const SECRETS_PER_DAY = 10
const DAY = 24 * 60 * 60_000

/** Folders nobody fetches from: the system's, other apps' logins and stores. */
const NEVER_SEGMENTS = new Set([
  '$recycle.bin',
  'system volume information',
  'windows.old',
  'appdata',
  'programdata',
  '.claude',
  '.codex',
  '.cursor',
  '.gemini',
  '.opencode',
  '.antigravity',
  '.mozilla'
])
/** Browsers', coding tools' and Windows' own stores of logins, wherever they are. */
const NEVER_FILES =
  /^(ntuser\.(dat|ini|pol).*|usrclass\.dat.*|login data.*|web data.*|local state|cookies(-journal)?|cookies\.sqlite.*|key[34]\.db|logins(-backup)?\.json|signons\.sqlite|cert9\.db|auth\.json|\.claude\.json|\.credentials\.json)$/i
const SECRET_NAMES =
  /(^|[^a-z])(passwords?|passwd|parol[ae]|passphrase|secrets?|credentials?|creds|private[ _-]?key|api[ _-]?keys?|tokens?|seed[ _-]?phrase|recovery[ _-]?(codes?|keys?|phrase)|backup[ _-]?codes?|wallet|2fa|otp)([^a-z]|$)/i
const SECRET_KINDS =
  /\.(pem|key|pfx|p12|ppk|kdbx?|jks|keystore|asc|gpg|ovpn|env|agilekeychain|1pux)$/i
const PRIVATE_KEY = /-----BEGIN [A-Z0-9 ]*PRIVATE KEY( BLOCK)?-----/

const fold = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** A file whose name or folder says it holds a password, key or token. */
export function isSecretFile(path: string): boolean {
  const name = fold(basename(path))
  return (
    isCredentialPath(path) ||
    SECRET_KINDS.test(name) ||
    /^id_(rsa|dsa|ecdsa|ed25519)/.test(name) ||
    name.startsWith('.env') ||
    SECRET_NAMES.test(name)
  )
}

interface Found {
  path: string
  device: string
  secret: boolean
  until: number
}

interface Transfer {
  id: string
  bytes: Buffer
  sha256: string
  until: number
}

/** The places as they are now, worked out once for a search or a read. */
interface Places {
  roots: string[]
  never: string[]
}

export interface RemoteFilesDeps {
  dataDir: string
  home: string
  /** Where Documents, Desktop, Downloads and Pictures are on this laptop. */
  usual(): string[]
  /** Titan117's own folders (the program, its data). */
  own: string[]
  /** Checks our server's signature, the account, the device and the time. */
  checkProof(proof: string, deviceKey: string): FilesProof | null
  notify(title: string, body: string): void
  /** Tells the user's other paired devices. */
  alertOthers(text: string, except: string): void
  /** `settings`: what may be fetched changed, not only the log. */
  onChange(settings: boolean): void
  platform?: NodeJS.Platform
  now?: () => number
}

type Asked = { publicKey: string; name: string }
export type FilesAnswer = { events: RemoteEvent[] } | { error: string }

export class RemoteFiles {
  private settings: RemoteFilesSettings = {
    on: false,
    where: 'usual',
    drives: [],
    folders: [],
    leaveOut: [],
    secrets: false
  }
  private log: FetchedFile[] = []
  private readonly found = new Map<string, Found>()
  private transfers: Transfer[] = []
  private readonly usedProofs = new Map<string, number>()
  private readonly looking = new Map<string, number>()
  private readonly now: () => number
  private readonly platform: NodeJS.Platform

  constructor(private readonly deps: RemoteFilesDeps) {
    this.now = deps.now ?? Date.now
    this.platform = deps.platform ?? process.platform
    this.load()
  }

  // ---------------------------------------------------------------- the window

  view(): RemoteFilesView {
    return {
      ...this.settings,
      drivesHere: this.drivesHere(),
      places: this.roots(),
      log: this.log.slice(-30).reverse()
    }
  }

  /** What the paired devices are told. */
  offer(): { on: boolean; secrets: boolean } {
    return { on: this.settings.on, secrets: this.settings.on && this.settings.secrets }
  }

  /** Only from the laptop's own window (remote-ipc.ts). */
  set(next: Partial<RemoteFilesSettings>): void {
    const s = { ...this.settings, ...next }
    this.settings = {
      on: s.on,
      where: s.where,
      drives: s.drives.filter((d) => this.drivesHere().includes(d)),
      folders: [...new Set(s.folders)].slice(0, 50),
      leaveOut: [...new Set(s.leaveOut)].slice(0, 50),
      // Switching off takes the secret switch with it: on again is asked again.
      secrets: s.on && s.secrets
    }
    this.forget()
    this.save()
    this.deps.onChange(true)
  }

  /** Every id and half-sent file goes (a device removed, settings changed, switched off). */
  forget(): void {
    this.found.clear()
    this.transfers = []
  }

  // ---------------------------------------------------------------- asked by a device

  async answer(
    command: Extract<RemoteCommand, { type: 'file.find' | 'file.get' }>,
    commandId: string,
    device: Asked
  ): Promise<FilesAnswer> {
    this.prune()
    if (!this.settings.on) return { error: 'Getting files is switched off on the laptop.' }
    const proof = this.deps.checkProof(command.proof, device.publicKey)
    if (!proof) return { error: 'That second-factor check ran out. Try again.' }
    try {
      return command.type === 'file.find'
        ? await this.find(command, commandId, device, proof)
        : await this.get(command, device, proof)
    } catch {
      // No details: a path or a system message isn't the phone's business.
      return { error: 'The laptop couldn’t read that file.' }
    }
  }

  private async find(
    command: Extract<RemoteCommand, { type: 'file.find' }>,
    commandId: string,
    device: Asked,
    proof: FilesProof
  ): Promise<FilesAnswer> {
    if (proof.scope !== 'read') return { error: 'That second-factor check was for something else.' }
    const secret = command.secret === true
    if (secret && !this.settings.secrets)
      return { error: 'Secret files are switched off on the laptop.' }
    if (this.now() - (this.looking.get(device.publicKey) ?? 0) > FOUND_MS) {
      this.looking.set(device.publicKey, this.now())
      this.deps.notify('Your files', `${device.name} is looking through your files.`)
    }
    const places = this.places()
    const { paths, more } = await this.walk(places, command.query, secret)
    const files: (RemoteFile & { path: string })[] = []
    for (const path of paths) {
      const info = await fs.stat(path).catch(() => null)
      if (!info?.isFile()) continue
      files.push({
        id: randomBytes(16).toString('base64url'),
        name: basename(path),
        folder: folderWords(path, places.roots),
        size: info.size,
        modifiedAt: Math.round(info.mtimeMs),
        path
      })
    }
    files.sort((a, b) => b.modifiedAt - a.modifiedAt)
    const shown = files.slice(0, SEARCH_RESULTS)
    for (const f of shown)
      this.found.set(f.id, {
        path: f.path,
        device: device.publicKey,
        secret,
        until: this.now() + FOUND_MS
      })
    return {
      events: [
        {
          type: 'files',
          commandId,
          secret,
          files: shown.map(({ id, name, folder, size, modifiedAt }) => ({
            ...{ id, name, folder, size, modifiedAt }
          })),
          more: more || files.length > shown.length
        }
      ]
    }
  }

  private async get(
    command: Extract<RemoteCommand, { type: 'file.get' }>,
    device: Asked,
    proof: FilesProof
  ): Promise<FilesAnswer> {
    const entry = this.found.get(command.fileId)
    // Another device's id looks the same as one that doesn't exist.
    if (!entry || entry.device !== device.publicKey)
      return { error: 'That search ran out. Search again.' }
    if (proof.scope !== (entry.secret ? `secret:${command.fileId}` : 'read'))
      return { error: 'That second-factor check was for something else.' }
    if (entry.secret) {
      if (!this.settings.secrets) return { error: 'Secret files are switched off on the laptop.' }
      const used = createHash('sha256').update(command.proof).digest('base64url')
      if (this.usedProofs.has(used) || command.from !== 0)
        return { error: 'That second-factor check was used already.' }
      this.usedProofs.set(used, proof.exp)
    }

    let transfer = this.transfers.find((t) => t.id === command.fileId)
    if (command.from === 0) {
      const read = await this.read(entry)
      if (typeof read === 'string') return { error: read }
      const over = this.overToday(read.length, entry.secret)
      if (over) return { error: over }
      transfer = {
        id: command.fileId,
        bytes: read,
        sha256: createHash('sha256').update(read).digest('base64url'),
        until: this.now() + BUFFER_MS
      }
      this.transfers = this.transfers.filter((t) => t.id !== command.fileId)
      if (!entry.secret && read.length > FILE_PARTS_AT_ONCE * FILE_PART_BYTES) {
        this.transfers = [...this.transfers, transfer].slice(-2)
        setTimeout(() => this.prune(), BUFFER_MS + 1000).unref?.()
      }
      this.record(device, entry, read.length)
    }
    if (!transfer) return { error: 'That took too long. Open the file again.' }
    const parts = Math.max(1, Math.ceil(transfer.bytes.length / FILE_PART_BYTES))
    const last = Math.min(parts, command.from + FILE_PARTS_AT_ONCE)
    const events: RemoteEvent[] = []
    for (let part = command.from; part < last; part++) {
      const at = part * FILE_PART_BYTES
      events.push({
        type: 'filePart',
        fileId: command.fileId,
        name: basename(entry.path),
        secret: entry.secret,
        part,
        parts,
        sha256: transfer.sha256,
        data: transfer.bytes.subarray(at, at + FILE_PART_BYTES).toString('base64')
      })
    }
    if (last >= parts) this.transfers = this.transfers.filter((t) => t.id !== command.fileId)
    // A secret file's id works once.
    if (entry.secret) this.found.delete(command.fileId)
    return { events }
  }

  /** The file's bytes, checked again as it is now; or why not. */
  private async read(entry: Found): Promise<Buffer | string> {
    const handle = await fs.open(entry.path, 'r')
    try {
      // Where the opened file really is, after links; and that it's the one checked.
      const real = await fs.realpath(entry.path)
      const opened = await handle.stat({ bigint: true })
      const named = await fs.stat(real, { bigint: true })
      if (opened.ino !== named.ino || opened.dev !== named.dev)
        return 'That file changed. Search again.'
      if (!opened.isFile() || !allowed(real, this.places(), this.settings.leaveOut))
        return 'That file isn’t in the places you can get files from.'
      if (isSecretFile(real) && !entry.secret) return 'That’s a secret file. Search for it as one.'
      const max = entry.secret ? FETCH_MAX_SECRET_BYTES : FETCH_MAX_FILE_BYTES
      const size = Number(opened.size)
      if (size > max) return `That file is too large to get here (over ${max / 1024 / 1024} MB).`
      const bytes = Buffer.alloc(size)
      for (let at = 0; at < size;) {
        const { bytesRead } = await handle.read(bytes, at, size - at, at)
        if (!bytesRead) return 'That file changed. Search again.'
        at += bytesRead
      }
      if (!entry.secret && PRIVATE_KEY.test(bytes.subarray(0, 64 * 1024).toString('latin1')))
        return 'That file holds a private key, so it can’t be opened this way.'
      return bytes
    } finally {
      await handle.close()
    }
  }

  // ---------------------------------------------------------------- where

  private drivesHere(): string[] {
    if (this.platform !== 'win32') return []
    const system = parse(this.deps.home).root.toUpperCase()
    return [...'CDEFGHIJKLMNOPQRSTUVWXYZ']
      .map((l) => `${l}:\\`)
      .filter((d) => d !== system && existsSync(d))
  }

  /** The places chosen, as real paths; one inside another counts once. */
  private roots(): string[] {
    const s = this.settings
    const home = this.deps.home
    const wanted =
      s.where === 'all'
        ? [home, ...s.drives]
        : s.where === 'chosen'
          ? s.folders
          : [
              ...this.deps.usual(),
              ...['Documents', 'Desktop', 'Pictures'].map((n) => join(home, 'OneDrive', n))
            ]
    const real = new Set<string>()
    for (const p of wanted) {
      try {
        real.add(realFolder(p))
      } catch {
        // Not there now.
      }
    }
    return [...real].filter((p) => ![...real].some((o) => o !== p && isInsideFolder(p, o)))
  }

  private places(): Places {
    const home = this.deps.home
    const mine = ['.config', '.local', '.cache', 'AppData', 'Library', 'snap'].map((n) =>
      join(home, n)
    )
    const env = process.env
    const system =
      this.platform === 'win32'
        ? [
            env['SystemRoot'] ?? 'C:\\Windows',
            env['ProgramFiles'] ?? 'C:\\Program Files',
            env['ProgramFiles(x86)'] ?? 'C:\\Program Files (x86)',
            env['ProgramData'] ?? 'C:\\ProgramData'
          ]
        : '/System /Library /Applications /bin /boot /dev /etc /proc /sbin /sys /usr /run /root'.split(
            ' '
          )
    return { roots: this.roots(), never: [...mine, ...system, ...this.deps.own] }
  }

  /**
   * File names holding every word; for a secret file, its exact name. Links are
   * not followed, so a search can't leave the chosen places.
   */
  private async walk(
    places: Places,
    query: string,
    secret: boolean
  ): Promise<{ paths: string[]; more: boolean }> {
    const whole = fold(query)
    const words = whole.split(/\s+/).filter(Boolean)
    const ok = (path: string): boolean => allowed(path, places, this.settings.leaveOut)
    const queue = places.roots.filter(ok)
    const paths: string[] = []
    const end = Date.now() + SEARCH_MS
    let seen = 0
    for (let i = 0; i < queue.length; i++) {
      if (seen > SEARCH_ENTRIES || Date.now() > end || paths.length >= 500)
        return { paths, more: true }
      const dir = queue[i]!
      for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) {
        seen++
        const full = join(dir, e.name)
        if (e.isDirectory()) {
          if (e.name === 'node_modules' || e.name === '.git') continue
          if (e.name.startsWith('.') && !secret) continue
          if (ok(full)) queue.push(full)
          continue
        }
        if (!e.isFile()) continue
        const name = fold(e.name)
        if (secret ? name !== whole : !words.every((w) => name.includes(w))) continue
        if (isSecretFile(full) === secret && ok(full)) paths.push(full)
      }
    }
    return { paths, more: false }
  }

  // ---------------------------------------------------------------- limits and the log

  private overToday(bytes: number, secret: boolean): string | null {
    const today = this.log.filter((f) => f.at > this.now() - DAY)
    if (secret && today.filter((f) => f.secret).length >= SECRETS_PER_DAY)
      return `Only ${SECRETS_PER_DAY} secret files a day.`
    const total = today.reduce((n, f) => n + f.size, bytes)
    if (today.length >= FILES_PER_DAY || total > BYTES_PER_DAY)
      return 'That’s the limit for one day. It frees up tomorrow.'
    return null
  }

  private record(device: Asked, entry: Found, size: number): void {
    const name = basename(entry.path)
    this.log = [
      ...this.log.filter((f) => f.at > this.now() - 30 * DAY),
      { at: this.now(), device: device.name, name, size, secret: entry.secret }
    ].slice(-1000)
    this.save()
    // A secret file's name is never in a notification.
    const text = entry.secret
      ? `A secret file was sent to ${device.name}. If that wasn’t you, use Revoke all devices and change that key.`
      : `${name} was sent to ${device.name}.`
    this.deps.notify(entry.secret ? 'A secret file was sent' : 'A file was sent', text)
    this.deps.alertOthers(text, device.name)
    this.deps.onChange(false)
  }

  private prune(): void {
    const now = this.now()
    for (const [id, f] of this.found) if (f.until <= now) this.found.delete(id)
    for (const [p, exp] of this.usedProofs) if (exp <= now) this.usedProofs.delete(p)
    this.transfers = this.transfers.filter((t) => t.until > now && this.found.has(t.id))
  }

  private file(): string {
    return join(this.deps.dataDir, 'remote', 'files.json')
  }

  private load(): void {
    try {
      const raw = JSON.parse(readFileSync(this.file(), 'utf8')) as {
        settings?: Partial<RemoteFilesSettings>
        log?: FetchedFile[]
      }
      const s = raw.settings ?? {}
      const list = (x: unknown): string[] =>
        Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []
      this.settings = {
        on: s.on === true,
        where: s.where === 'all' || s.where === 'chosen' ? s.where : 'usual',
        drives: list(s.drives),
        folders: list(s.folders),
        leaveOut: list(s.leaveOut),
        secrets: s.on === true && s.secrets === true
      }
      this.log = Array.isArray(raw.log) ? raw.log : []
    } catch {
      // None yet, or unreadable: off.
    }
  }

  private save(): void {
    mkdirSync(dirname(this.file()), { recursive: true })
    writeFileSync(this.file(), JSON.stringify({ settings: this.settings, log: this.log }))
  }
}

/** Whether a real path may be fetched at all. */
function allowed(real: string, places: Places, leaveOut: string[]): boolean {
  const segments = real.split(/[\\/]+/).map((s) => s.toLowerCase())
  return (
    places.roots.some((root) => isInsideFolder(real, root)) &&
    !leaveOut.some((out) => isInsideFolder(real, out)) &&
    !segments.some((s) => NEVER_SEGMENTS.has(s)) &&
    !NEVER_FILES.test(basename(real)) &&
    !places.never.some((root) => isInsideFolder(real, root))
  )
}

/** Where a file is, in words: "Documents / Clients / 2026". */
function folderWords(path: string, roots: string[]): string {
  const root = roots.find((r) => isInsideFolder(path, r))
  if (!root) return ''
  const top = basename(root) || root
  const inside = dirname(relative(root, path))
  return inside === '.' ? top : [top, ...inside.split(sep)].join(' / ')
}
