/**
 * The editor's side of designed scenes (decisions §111.6): a frame of a
 * scene's page for the preview, and "fix this scene".
 *
 * The preview keeps one boxed browser page open for the scene being looked
 * at, so moving the playhead costs one screenshot, and closes it when the
 * editor goes quiet.
 *
 * A fix is the user pointing at one scene (a moment, a part of the frame,
 * their words) and an agent handing back that one scene changed. The agent
 * only proposes: nothing in the video changes until the user, seeing old and
 * new side by side, keeps it.
 */
import { createHash, randomBytes } from 'crypto'
import type { Browser } from 'playwright-core'

import { launchLocalBrowser } from './brand'
import {
  openStage,
  type SceneLook,
  type SceneStage,
  type StageScene,
  type TextBox
} from './scene-host'
import {
  FPS,
  VIDEO_FORMATS,
  type Scene,
  type SceneEdit,
  type VideoFix,
  type VideoProject
} from '../../../shared/video'

export type { VideoFix } from '../../../shared/video'

export interface SceneFrame {
  /** A base64 JPEG. */
  jpeg: string
  /** The text the scene shows at that moment, when asked for. */
  boxes?: TextBox[]
}

export interface ScenePreview {
  frame(request: {
    /** Says which page this is: a new key opens it afresh. */
    key: string
    scene(): Promise<StageScene>
    width: number
    height: number
    look(): Promise<SceneLook>
    edits: SceneEdit[]
    t: number
    scale: number
    text: boolean
  }): Promise<SceneFrame>
  close(): Promise<void>
}

/** What says two requests are for the same page. */
export function previewKey(parts: unknown): string {
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 24)
}

export function createScenePreview(deps: {
  launch?: () => Promise<Browser>
  /** Everything is closed after this long with no one asking (default 45 s). */
  idleMs?: number
  /** How many scenes stay open at once (default 3: the one being edited, and an old and a new one side by side). */
  keep?: number
}): ScenePreview {
  let browser: Browser | null = null
  /** Open scenes by their key, the one used longest ago first. */
  const open = new Map<string, SceneStage>()
  let idle: NodeJS.Timeout | null = null
  let queue: Promise<unknown> = Promise.resolve()

  const shut = async (): Promise<void> => {
    const was = browser
    browser = null
    open.clear()
    if (was) await was.close().catch(() => undefined)
  }
  const drop = async (key: string): Promise<void> => {
    const stage = open.get(key)
    open.delete(key)
    await stage?.close()
  }
  const rest = (): void => {
    if (idle) clearTimeout(idle)
    idle = setTimeout(() => void (queue = queue.then(shut, shut)), deps.idleMs ?? 45_000)
    idle.unref?.()
  }

  return {
    frame(request) {
      const work = async (): Promise<SceneFrame> => {
        let stage = open.get(request.key)
        if (stage) {
          // Used now: it goes to the back of the line.
          open.delete(request.key)
          open.set(request.key, stage)
        } else {
          const scene = await request.scene()
          const look = await request.look()
          if (browser && !browser.isConnected()) await shut()
          browser ??= await (deps.launch ?? launchLocalBrowser)()
          while (open.size >= (deps.keep ?? 3)) await drop(open.keys().next().value as string)
          stage = await openStage(
            browser,
            new Map([[0, scene]]),
            { width: request.width, height: request.height, fps: FPS, look },
            { keep: true }
          )
          open.set(request.key, stage)
        }
        try {
          stage.setEdits(0, request.edits)
          const boxes = request.text
            ? [...(await stage.text(0, request.t)), ...(await stage.pieces(0, request.t))]
            : undefined
          const jpeg = await stage.shot(0, request.t, request.scale)
          return { jpeg, boxes }
        } catch (error) {
          // A page that threw or hung is not kept for the next frame.
          await drop(request.key)
          throw error
        } finally {
          rest()
        }
      }
      const result = queue.then(work, work)
      queue = result.catch(() => undefined)
      return result
    },
    async close() {
      if (idle) clearTimeout(idle)
      await (queue = queue.then(shut, shut))
    }
  }
}

// ---------------------------------------------------------------- fixes

export const MAX_FIXES = 30
const KEEP_MS = 7 * 86_400_000

export function fixId(): string {
  return `fix_${randomBytes(5).toString('hex')}`
}

/** Fixes that are still worth keeping: the newest, and none older than a week. */
export function pruneFixes(fixes: VideoFix[], now: number): VideoFix[] {
  return fixes
    .filter((f) => now - f.createdAt < KEEP_MS)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, MAX_FIXES)
}

const pct = (v: number): string => `${Math.round(v * 100)}%`
const secs = (t: number): string => `${t.toFixed(1)} s`

/** A scene in a few words, for saying what comes before and after. */
export function sceneLine(scene: Scene): string {
  const words =
    scene.kind === 'points'
      ? scene.heading || scene.points[0]
      : scene.kind === 'quote'
        ? scene.text
        : scene.heading || ('text' in scene ? scene.text : '')
  return `${scene.kind}${words ? ` “${words.slice(0, 60)}”` : ''}, ${scene.seconds} s`
}

/** The text a box on the frame points at: what is shown there, largest first. */
export function pointedText(
  boxes: TextBox[],
  box: [number, number, number, number] | null,
  frame: { width: number; height: number }
): TextBox[] {
  const shown = boxes.filter((b) => b.opacity > 0.3)
  if (!box) return shown.slice(0, 8)
  const [x, y, w, h] = [
    box[0] * frame.width,
    box[1] * frame.height,
    box[2] * frame.width,
    box[3] * frame.height
  ]
  return shown
    .filter(({ box: [bx, by, bw, bh] }) => bx < x + w && bx + bw > x && by < y + h && by + bh > y)
    .sort((a, b) => b.size - a.size)
    .slice(0, 8)
}

/**
 * What the Video maker is asked. The user's own words are theirs; everything
 * the scene holds is data. The fix's id is how the agent hands its scene back.
 */
export function fixRequest(fix: VideoFix, project: VideoProject, pointed: TextBox[]): string {
  const n = fix.scene
  const where = [
    `scene ${n + 1} of ${project.scenes.length} (${sceneLine(fix.before)})`,
    fix.range
      ? `from ${secs(fix.range[0])} to ${secs(fix.range[1])} into it`
      : `at ${secs(fix.at)} into it`,
    fix.box
      ? `in the part of the frame from ${pct(fix.box[0])} to ${pct(fix.box[0] + fix.box[2])} across and ${pct(fix.box[1])} to ${pct(fix.box[1] + fix.box[3])} down`
      : '',
    fix.element ? `the ${fix.element.tag} “${fix.element.words.slice(0, 80)}”` : '',
    fix.code ? `the selected code from character ${fix.code.start} to ${fix.code.end}` : ''
  ]
    .filter(Boolean)
    .join(', ')
  const lines = [
    `Fix one scene of the video “${fix.title}” (fix ${fix.id}).`,
    '',
    `What I want changed: ${fix.words}`,
    '',
    `Where: ${where}.`
  ]
  if (pointed.length)
    lines.push(
      `What is shown there${fix.box ? '' : ' at that moment'}:`,
      ...pointed.map((b) => `- ${b.tag} “${b.text.slice(0, 100)}” (${Math.round(b.size)} px)`)
    )
  if (fix.code && fix.before.kind === 'page') {
    const html = fix.before.html
    const from = Math.max(0, fix.code.start - 200)
    const to = Math.min(html.length, fix.code.end + 200)
    lines.push(
      '',
      'Rewrite only this selection. Leave the rest of the scene as it is.',
      'The selected code:',
      '```html',
      fix.code.text,
      '```',
      'The HTML around it:',
      '```html',
      html.slice(from, to),
      '```'
    )
  } else if (fix.element || fix.box) {
    lines.push('', 'Change only what I pointed at. Leave the rest of the scene as it is.')
  }
  lines.push(
    `The video is made as: ${fix.formats.join(', ')} (${fix.formats.map((f) => `${VIDEO_FORMATS[f].width}×${VIDEO_FORMATS[f].height}`).join(', ')}).`,
    `Before it: ${n > 0 ? sceneLine(project.scenes[n - 1]) : 'nothing, it opens the video'}. After it: ${n < project.scenes.length - 1 ? sceneLine(project.scenes[n + 1]) : 'nothing, it ends the video'}.`,
    '',
    'The scene now, as data:',
    '```json',
    JSON.stringify({ ...fix.before, edits: undefined }, null, 1),
    '```',
    '',
    `Change only this scene, as little as my words need, and hand it back with video_fix_propose (fix "${fix.id}"). ${fix.before.kind === 'page' ? 'It is a designed scene: check your version with video_check in each shape first.' : 'Keep its kind unless what I ask can’t be done in it; then make it a designed scene ("kind":"page") and check it with video_check first.'} I will see the old and the new side by side in the editor and choose; nothing changes until then.`
  )
  return lines.join('\n')
}
