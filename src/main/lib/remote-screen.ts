/**
 * Pictures for a paired phone or browser (decisions §78; security.md A1): the
 * laptop's screen, and the apps Titan built at the sizes the user picks.
 * Nothing here is reachable by an agent, a model or a chat: only remote.ts
 * calls it, for a command sealed by a paired device.
 *
 * - **The screen** is off by default, switched on only on this laptop, and
 *   each picture needs Convex's screen proof (one second factor covers ten
 *   minutes). Every one gives a quiet notification here. A locked laptop
 *   sends nothing.
 * - **An app's preview** shows only that app, opened in the laptop's browser
 *   at the size asked for. It comes with remote control; no proof.
 * - **Kept on this laptop only**, in `<data>/screenshots/<date>/`, with a line
 *   in a 30-day log. On the way the picture is sealed parts that our server
 *   can't read and forgets once read (§75.3).
 * - No daily limit: one request at a time per device.
 */
import { createHash, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  FILE_PART_BYTES,
  type RemoteApp,
  type RemoteCommand,
  type RemoteEvent,
  type RemoteScreen as ScreenInfo,
  type ScreenProof
} from '../../shared/remote-protocol'
import type { RemoteScreenView, SeenPicture } from '../../shared/remote-views'

const DAY = 24 * 60 * 60_000
const LOG_DAYS = 30
/** A picture in at most this many sealed parts (about 3.8 MB). */
export const PICTURE_MAX_PARTS = 8

export interface LaptopApp {
  folder: string
  title: string
  kind: string
}

export interface RemoteScreenDeps {
  dataDir: string
  /** The laptop's screens now, main one included; ids are "1", "2"… */
  screens(): ScreenInfo[]
  /** A JPEG of one screen, at most PICTURE_MAX_WIDTH wide; null when nothing could be taken. */
  capture(screenId: string): Promise<{ jpeg: Buffer; width: number; height: number } | null>
  /** The session is locked (nothing to show, and nothing should be). */
  locked(): boolean
  /** The apps Titan built in the allowed folders. */
  apps(): Promise<LaptopApp[]>
  /** A JPEG of an app's preview at a size. */
  appPicture(folder: string, width: number, height: number): Promise<Buffer>
  /** Checks our server's signature, the account, the device and the time. */
  checkProof(proof: string, deviceKey: string): ScreenProof | null
  notify(title: string, body: string): void
  /** `settings`: the switch changed, not only the log. */
  onChange(settings: boolean): void
  now?: () => number
}

type Asked = { publicKey: string; name: string }
type ScreenCommand = Extract<
  RemoteCommand,
  { type: 'screen.list' | 'screen.capture' | 'app.picture' }
>
export type ScreenAnswer = { events: RemoteEvent[] } | { error: string }

/** An app's id on the wire: from its folder, never the folder itself. */
export function appId(folder: string): string {
  return createHash('sha256').update(folder.toLowerCase()).digest('base64url').slice(0, 22)
}

export class RemoteScreen {
  private on = false
  private log: SeenPicture[] = []
  private readonly busy = new Set<string>()
  private readonly now: () => number
  private readonly file: string

  constructor(private readonly deps: RemoteScreenDeps) {
    this.now = deps.now ?? Date.now
    this.file = join(deps.dataDir, 'remote', 'screen.json')
    this.load()
  }

  /** Where the pictures are kept. */
  folder(): string {
    return join(this.deps.dataDir, 'screenshots')
  }

  view(): RemoteScreenView {
    this.prune()
    return { on: this.on, folder: this.folder(), log: this.log.slice(-30).reverse() }
  }

  /** What the paired devices are told. */
  offer(): { on: boolean } {
    return { on: this.on }
  }

  /** Only from the laptop's own window (remote-ipc.ts). */
  set(on: boolean): void {
    if (on === this.on) return
    this.on = on
    this.save()
    this.deps.onChange(true)
  }

  async answer(command: ScreenCommand, commandId: string, device: Asked): Promise<ScreenAnswer> {
    if (command.type === 'screen.list') return this.list(commandId)
    // One at a time per device: a stuck page can't pile requests up.
    if (this.busy.has(device.publicKey))
      return { error: 'Still taking the last picture. Try again in a moment.' }
    this.busy.add(device.publicKey)
    try {
      return command.type === 'screen.capture'
        ? await this.screen(command, commandId, device)
        : await this.app(command, commandId, device)
    } catch {
      // No details: a path or a system message isn't the phone's business.
      return { error: 'The laptop couldn’t take that picture.' }
    } finally {
      this.busy.delete(device.publicKey)
    }
  }

  private async list(commandId: string): Promise<ScreenAnswer> {
    const apps = await this.deps.apps().catch(() => [])
    return {
      events: [
        {
          type: 'screens',
          commandId,
          on: this.on,
          screens: this.on ? this.deps.screens() : [],
          apps: apps.slice(0, 100).map((a): RemoteApp => ({
            id: appId(a.folder),
            title: a.title.slice(0, 120),
            kind: a.kind
          }))
        }
      ]
    }
  }

  private async screen(
    command: Extract<RemoteCommand, { type: 'screen.capture' }>,
    commandId: string,
    device: Asked
  ): Promise<ScreenAnswer> {
    if (!this.on) return { error: 'Seeing the screen is switched off on the laptop.' }
    if (!this.deps.checkProof(command.proof, device.publicKey))
      return { error: 'That second-factor check ran out. Try again.' }
    if (this.deps.locked()) return { error: 'The laptop is locked, so there’s nothing to see.' }
    const screens = this.deps.screens()
    const chosen = command.screen
      ? screens.find((s) => s.id === command.screen)
      : (screens.find((s) => s.main) ?? screens[0])
    if (!chosen) return { error: 'That screen isn’t connected any more.' }
    const shot = await this.deps.capture(chosen.id)
    if (!shot || shot.jpeg.length === 0) return { error: 'The laptop couldn’t take that picture.' }
    const label = screens.length > 1 ? chosen.name : 'Screen'
    this.deps.notify('Your screen', `Your screen was seen from ${device.name}.`)
    return this.send(commandId, 'screen', label, shot.jpeg, shot.width, shot.height, device)
  }

  private async app(
    command: Extract<RemoteCommand, { type: 'app.picture' }>,
    commandId: string,
    device: Asked
  ): Promise<ScreenAnswer> {
    const app = (await this.deps.apps()).find((a) => appId(a.folder) === command.app)
    if (!app) return { error: 'That app isn’t on the laptop any more.' }
    const jpeg = await this.deps.appPicture(app.folder, command.width, command.height)
    const label = `${app.title.slice(0, 80)}, ${command.width}×${command.height}`
    return this.send(commandId, 'app', label, jpeg, command.width, command.height, device)
  }

  /** Keeps the picture here, logs it, and cuts it into sealed parts' contents. */
  private send(
    commandId: string,
    kind: 'screen' | 'app',
    label: string,
    jpeg: Buffer,
    width: number,
    height: number,
    device: Asked
  ): ScreenAnswer {
    const parts = Math.max(1, Math.ceil(jpeg.length / FILE_PART_BYTES))
    if (parts > PICTURE_MAX_PARTS)
      return { error: 'That picture is too large to send. Try a smaller size.' }
    const takenAt = this.now()
    const name = this.keep(jpeg, kind, label, takenAt)
    this.log.push({ at: takenAt, device: device.name, kind, label, file: name })
    this.prune()
    this.save()
    this.deps.onChange(false)
    const pictureId = randomBytes(16).toString('base64url')
    const sha256 = createHash('sha256').update(jpeg).digest('base64url')
    const events: RemoteEvent[] = [
      { type: 'picture', commandId, pictureId, kind, label, width, height, takenAt }
    ]
    for (let part = 0; part < parts; part++) {
      const at = part * FILE_PART_BYTES
      events.push({
        type: 'filePart',
        fileId: pictureId,
        name: name.split('/').pop() ?? 'picture.jpg',
        secret: false,
        part,
        parts,
        sha256,
        data: jpeg.subarray(at, at + FILE_PART_BYTES).toString('base64')
      })
    }
    return { events }
  }

  /** Saves the picture in `screenshots/<date>/`; returns its path inside that folder. */
  private keep(jpeg: Buffer, kind: 'screen' | 'app', label: string, at: number): string {
    const d = new Date(at)
    const pad = (n: number): string => String(n).padStart(2, '0')
    const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
    const time = `${pad(d.getHours())}-${pad(d.getMinutes())}-${pad(d.getSeconds())}`
    const words =
      kind === 'screen'
        ? 'screen'
        : label
            .replace(/×/g, 'x')
            .replace(/[^\p{L}\p{N} x-]/gu, '')
            .trim()
            .replace(/\s+/g, '-')
            .slice(0, 60) || 'app'
    const dir = join(this.folder(), day)
    mkdirSync(dir, { recursive: true })
    let name = `${time}-${words}.jpg`
    for (let i = 2; existsSync(join(dir, name)); i++) name = `${time}-${words}-${i}.jpg`
    writeFileSync(join(dir, name), jpeg)
    return `${day}/${name}`
  }

  private prune(): void {
    const since = this.now() - LOG_DAYS * DAY
    this.log = this.log.filter((l) => l.at >= since).slice(-500)
  }

  private load(): void {
    try {
      const saved = JSON.parse(readFileSync(this.file, 'utf8')) as {
        on?: unknown
        log?: unknown
      }
      this.on = saved.on === true
      this.log = Array.isArray(saved.log) ? (saved.log as SeenPicture[]) : []
    } catch {
      // Never set: off.
    }
  }

  private save(): void {
    mkdirSync(join(this.deps.dataDir, 'remote'), { recursive: true })
    writeFileSync(this.file, JSON.stringify({ on: this.on, log: this.log }))
  }
}
