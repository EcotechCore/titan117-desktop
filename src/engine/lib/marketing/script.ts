/**
 * The Video maker's script (decisions §111.4): the one thing the user approves
 * before a video is built. A script is the idea in a line, where the video
 * goes, and each line said with what is shown for it (the scene plan). Once
 * approved, a video that says exactly those lines, in those shapes, saved in
 * that place, is built without asking again; anything else asks as before.
 */
import { moodFor } from '../../../shared/music-moods'
import { randomBytes } from 'crypto'

import {
  LOOK_STYLES,
  MAX_SCENES,
  MAX_SECONDS,
  VIDEO_FORMATS,
  VIDEO_STYLES,
  VOICE_IDS,
  LAPTOP_VOICE,
  voiceCost,
  voiceFor,
  voiceLabel,
  VOICE_LEAD,
  VOICE_TAIL,
  styleOf,
  type LookStyle,
  type VideoFormat
} from '../../../shared/video'
import { MarketingError } from './brand'

export interface ScriptLine {
  /** What is said aloud (and shown as captions): one or two short sentences. */
  say: string
  /** What the scene shows for it, in a few words: the plan. */
  shows: string
}

export interface VideoScript {
  id: string
  /** The chat it was approved in: it is good there only. */
  task: string
  title: string
  /** The video in one line: who it is for and the one thing it says. */
  idea: string
  style: LookStyle
  formats: VideoFormat[]
  voiceover: boolean
  /** Who reads it: a natural voice, or the laptop's (decisions §112.3). */
  voice?: string
  folder: string
  lines: ScriptLine[]
  /** How long each line takes to say: by this laptop's voice, or by counting words. */
  seconds: number[]
  /** Whether the lengths were measured with the voice. */
  measured: boolean
  /** The longest the whole video may be, when the user gave a length (decisions §112.2). */
  limit?: number
  approvedAt: number
  /** How many times a video was built from it. */
  builds: number
  /**
   * Every line as a scene, as handed back with the approval (decisions §117.1): what
   * promo_video builds when it is given the script and no scenes.
   */
  plan?: Record<string, unknown>[]
}

/**
 * The one call that builds an approved script as it was handed back: the script's id and
 * what was approved with it, no scenes. `words` holds what only the agent can write.
 */
export function readyCall(
  script: VideoScript,
  words: Record<string, Record<string, unknown>> = {}
): string {
  return `promo_video ${JSON.stringify({
    script: script.id,
    title: script.title,
    formats: script.formats,
    ...(script.folder === 'videos' ? {} : { folder: script.folder }),
    look: script.style,
    ...(script.voice ? { voice: script.voice } : {}),
    voiceover: script.voiceover,
    // The music is picked here from the script's own words, so a model need not (decisions §117.9).
    music: scriptMood(script),
    ...(script.limit === undefined ? {} : { seconds: script.limit }),
    ...(Object.keys(words).length ? { words } : {})
  })}`
}

/** The mood of music that suits a script: from its idea and what is said, else from its look. */
export function scriptMood(script: Pick<VideoScript, 'style' | 'idea' | 'lines'>): string {
  return moodFor(script.style, [script.idea, ...script.lines.map((l) => l.say)].join(' '))
}

export const MAX_SCRIPTS = 20
/** An approval is good for a day, and for a few builds (the first, and fixes after watching it). */
export const SCRIPT_HOURS = 24
export const MAX_BUILDS = 6
export const MIN_LINES = 2
/** The shortest length a user can hold a video to. */
export const MIN_LIMIT = 5

/** How long a scene lasts for a line said in `spoken` seconds: the voice with its lead and tail. */
export function sceneSeconds(spoken: number): number {
  return Math.max(2, Math.round((VOICE_LEAD + spoken + VOICE_TAIL) * 10) / 10)
}

/**
 * Why a script is longer than the user asked for, or null when it fits
 * (decisions §112.2). `spoken` is how long each line takes to say.
 */
export function overLimit(limit: number | undefined, spoken: number[]): string | null {
  if (limit === undefined) return null
  const each = spoken.map(sceneSeconds)
  const total = each.reduce((sum, s) => sum + s, 0)
  if (total <= limit + 0.05) return null
  const words = Math.max(4, Math.floor((limit / each.length - VOICE_LEAD - VOICE_TAIL) * 2.4))
  return `The video would be ${total.toFixed(1)} seconds (${each.map((s) => s.toFixed(1)).join(' + ')}), and the user asked for at most ${limit}. Each scene is its line plus ${(VOICE_LEAD + VOICE_TAIL).toFixed(2)} s. Say less: fewer lines, or about ${words} words a line for ${each.length} lines. Then show the script again.`
}

const one = (value: unknown, max: number): string =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''

export function scriptId(): string {
  return `script_${randomBytes(5).toString('hex')}`
}

/** How long a line takes to say when it can't be measured: about 2.6 words a second. */
export function sayingSeconds(say: string): number {
  const words = say.split(/\s+/).filter(Boolean).length
  return Math.round((0.4 + words / 2.6) * 10) / 10
}

export type ScriptDraft = Pick<
  VideoScript,
  'title' | 'idea' | 'style' | 'formats' | 'voiceover' | 'voice' | 'folder' | 'lines' | 'limit'
>

/** A script with every field checked; what isn't one throws with what to change. */
export function cleanScript(input: unknown, brandStyle?: LookStyle): ScriptDraft {
  const value = (input ?? {}) as Record<string, unknown>
  const title = one(value.title, 80)
  if (!title) throw new MarketingError('Give the video a "title".')
  const idea = one(value.idea, 300)
  if (!idea)
    throw new MarketingError(
      'Give the "idea" in one line: who the video is for and the one thing it says.'
    )
  const given = Array.isArray(value.lines) ? value.lines : []
  if (given.length < MIN_LINES || given.length > MAX_SCENES)
    throw new MarketingError(
      `A script has ${MIN_LINES} to ${MAX_SCENES} lines, one a scene; this one has ${given.length}.`
    )
  const lines = given.map((raw, i) => {
    const l = (raw ?? {}) as Record<string, unknown>
    const say = one(l.say, 600)
    const shows = one(l.shows, 200)
    if (!say) throw new MarketingError(`Line ${i + 1} has no "say": what is said in that scene.`)
    if (!shows)
      throw new MarketingError(
        `Line ${i + 1} has no "shows": what the scene shows while it is said, in a few words.`
      )
    return { say, shows }
  })
  const formats = [
    ...new Set(
      (Array.isArray(value.formats) && value.formats.length ? value.formats : ['landscape']).map(
        String
      )
    )
  ]
  for (const format of formats)
    if (!(format in VIDEO_FORMATS))
      throw new MarketingError(
        `"${format.slice(0, 30)}" isn’t a shape. Use ${Object.keys(VIDEO_FORMATS).join(', ')}.`
      )
  if (value.look !== undefined && !LOOK_STYLES.includes(value.look as LookStyle))
    throw new MarketingError(
      `"${String(value.look).slice(0, 30)}" isn’t a look. Use ${LOOK_STYLES.join(', ')}.`
    )
  const total = lines.reduce((sum, l) => sum + Math.max(2, sayingSeconds(l.say)), 0)
  if (total > MAX_SECONDS)
    throw new MarketingError(
      `The script takes about ${Math.round(total)} seconds to say; a video is at most ${MAX_SECONDS}. Cut lines or words.`
    )
  if (value.voice !== undefined && !VOICE_IDS.includes(String(value.voice)))
    throw new MarketingError(
      `"${String(value.voice).slice(0, 30)}" isn’t a voice. Use ${VOICE_IDS.join(', ')}.`
    )
  let limit: number | undefined
  if (value.seconds !== undefined) {
    limit = Number(value.seconds)
    if (!Number.isFinite(limit) || limit < MIN_LIMIT || limit > MAX_SECONDS)
      throw new MarketingError(
        `"seconds" is the longest the video may be, ${MIN_LIMIT} to ${MAX_SECONDS}.`
      )
    const over = overLimit(
      limit,
      lines.map((l) => sayingSeconds(l.say))
    )
    if (over) throw new MarketingError(over)
  }
  return {
    title,
    idea,
    ...(limit === undefined ? {} : { limit }),
    ...(value.voice === undefined ? {} : { voice: String(value.voice) }),
    style: styleOf(value.look ?? brandStyle),
    formats: formats as VideoFormat[],
    voiceover: value.voiceover !== false,
    folder: one(value.folder, 200),
    lines
  }
}

/** Who reads a script and what that costs, as the user reads it before approving. */
function readBy(script: ScriptDraft): string {
  const voice = script.voice ?? voiceFor(script.style)
  if (voice === LAPTOP_VOICE) return 'read aloud by this laptop’s voice (free)'
  const characters = script.lines.reduce((sum, l) => sum + l.say.length, 0)
  const cost = Math.max(0.01, voiceCost(characters))
  return `read aloud by ${voiceLabel(voice)}, a natural voice (about $${cost.toFixed(2)} from your credits or your own key; this laptop’s voice if it can’t be reached)`
}

/** The script as the user reads it before approving. */
export function describeScript(script: ScriptDraft, folder: string): string {
  const seconds = script.lines.reduce((sum, l) => sum + sceneSeconds(sayingSeconds(l.say)), 0)
  return [
    `The script for the video “${script.title}”: ${script.idea}`,
    ...script.lines.map((l, i) => `${i + 1}. “${l.say}” · shows: ${l.shows}`),
    `About ${Math.round(seconds)} seconds${script.limit === undefined ? '' : ` (at most ${script.limit})`}, ${script.formats.join(', ')}, the ${VIDEO_STYLES[script.style].label} look, ${script.voiceover ? `${readBy(script)} with captions` : 'no voiceover'}.`,
    `Approving this lets the Video maker build the video from these lines and save it in ${folder} without asking again. A different script asks again.`
  ].join('\n')
}

const same = (a: string, b: string): boolean =>
  a.replace(/\s+/g, ' ').trim() === b.replace(/\s+/g, ' ').trim()

/**
 * Why a video is not the one the user approved, or null when it is: the same
 * name, shapes, place and voiceover, and the scenes say the script's words, every
 * one, in order.
 */
export function scriptMismatch(
  script: VideoScript,
  video: {
    title: unknown
    formats: string[]
    folder: string
    voiceover: unknown
    scenes: unknown
  },
  now: number
): string | null {
  if (now - script.approvedAt > SCRIPT_HOURS * 3_600_000)
    return `the script was approved more than ${SCRIPT_HOURS} hours ago`
  if (script.builds >= MAX_BUILDS)
    return `${MAX_BUILDS} videos were already built from this approval`
  if (!same(String(video.title ?? ''), script.title))
    return `the title isn’t the approved one (“${script.title}”)`
  if (video.folder !== script.folder) return `it is saved somewhere else than approved`
  const formats = [...new Set(video.formats)].sort().join(',')
  if (formats !== [...script.formats].sort().join(','))
    return `the shapes aren’t the approved ones (${script.formats.join(', ')})`
  if ((video.voiceover === true) !== script.voiceover)
    return `the voiceover is ${script.voiceover ? 'on' : 'off'} in the approved script`
  const scenes = Array.isArray(video.scenes) ? video.scenes : []
  const said = scenes
    .map((s) => one((s as Record<string, unknown> | null)?.say, 600))
    .filter(Boolean)
  // The words the user read, all of them, in their order: a line may be said over two scenes
  // (a split the review asks for), and nothing may be added, dropped or moved (decisions §117.2).
  if (same(said.join(' '), script.lines.map((line) => line.say).join(' '))) return null
  for (let i = 0; i < Math.max(said.length, script.lines.length); i++) {
    const line = script.lines[i]
    if (!line) return `scene text ${i + 1} (“${said[i].slice(0, 60)}”) isn’t in the approved script`
    if (said[i] === undefined)
      return `line ${i + 1} of the approved script (“${line.say.slice(0, 60)}”) is missing`
    if (!same(said[i], line.say))
      return `line ${i + 1} says “${said[i].slice(0, 60)}”, and the approved script says “${line.say.slice(0, 60)}”`
  }
  return null
}

/** Scripts that are still good, newest first. */
export function pruneScripts(scripts: VideoScript[], now: number): VideoScript[] {
  return scripts
    .filter((s) => now - s.approvedAt <= SCRIPT_HOURS * 3_600_000)
    .sort((a, b) => b.approvedAt - a.approvedAt)
    .slice(0, MAX_SCRIPTS)
}

/** What the agent is told once the script is approved: the plan to build, with each line's length. */
export function scriptBrief(
  script: VideoScript,
  /** Each line as a scene matched to a ready part, written out to copy (decisions §117.1). */
  plan: string[] = [],
  /**
   * With the scenes kept beside the script: the words still to write, by scene number.
   * The next call is then written out whole, and sends no scenes.
   */
  ready?: { words: Record<string, Record<string, unknown>> }
): string {
  const look = VIDEO_STYLES[script.style]
  const total = script.seconds.reduce((sum, s) => sum + sceneSeconds(s), 0).toFixed(1)
  if (ready && plan.length === script.lines.length) {
    const open = Object.keys(ready.words)
    return [
      `The user approved the script (${script.id}). Build it now with ONE call; don’t ask again, and look nothing up first.`,
      open.length
        ? `The call, with only the words of scene${open.length === 1 ? '' : 's'} ${open.join(', ')} left for you to write:`
        : 'The call, to send exactly as it is:',
      readyCall(script, ready.words),
      open.length
        ? 'Put real words in place of every <…> in "words": the two or three words that matter (a name, a number, the benefit), never the spoken sentence again, and only what the site and the user said. Change nothing else.'
        : '',
      `With "script" and no "scenes", promo_video builds these ${plan.length} scenes, already made for every shape asked for (${script.measured ? `lengths measured with ${voiceLabel(script.voice)}` : 'lengths counted from the words'}; ${total} s in all):`,
      ...plan,
      `Only to change a scene: send "scenes" as a list, these in this order with that exact "say", the changed one in its place (video_parts with "part" tells what another part takes). The look is ${look.label}; a part takes its pace and colours by itself.`,
      'promo_video reviews the video itself. If it answers with things to change, change exactly those and call it again. If the user wants different words, show the changed script with video_script again.'
    ]
      .filter(Boolean)
      .join('\n')
  }
  // With the scenes written out, the next step is the build itself: nothing to look up.
  if (plan.length === script.lines.length)
    return [
      `The user approved the script (${script.id}). Build it now; don’t ask again.`,
      `Its ${plan.length} scenes, each matched to a ready part and written out to copy (${script.measured ? `lengths measured with ${voiceLabel(script.voice)}` : 'lengths counted from the words'}; ${total} s in all${script.limit === undefined ? '' : `, and the user asked for at most ${script.limit}: give promo_video "seconds": ${script.limit}. Keep all ${plan.length} scenes; never drop one to save time`}):`,
      ...plan,
      `Next: call promo_video with "script": "${script.id}", the same title, formats${script.folder === 'videos' ? '' : `, "folder": "${script.folder}"`}, "look": "${script.style}"${script.voice ? `, "voice": "${script.voice}"` : ''}, "voiceover": ${script.voiceover} and "scenes": the scenes above, in this order, each with that exact "say". Put real words in place of every <…> (a scene with one left in is refused): on screen go the two or three words that matter, a name, a number, the benefit, never the spoken sentence again, and only what the site and the user said. Where an area is still <…>, call picture_areas once with every such picture in "pictures". Take another part only where this one can’t show its line (video_parts with "part" tells what it takes). The look is ${look.label}; a part takes its pace and colours by itself.`,
      `promo_video reviews the video itself and builds without asking while the scenes say these words, all of them, in order (a line may be split over two scenes when it asks for that). If it answers with things to change, change exactly those and call it again. If the user wants different words, show the changed script with video_script again.`
    ].join('\n')
  return [
    `The user approved the script (${script.id}). Build it now; don’t ask again.`,
    `Each line is one scene with that exact "say". ${script.measured ? `Lengths are measured with ${voiceLabel(script.voice)}` : 'Lengths are counted from the words'}; a scene lasts its line and ${(VOICE_LEAD + VOICE_TAIL).toFixed(2)} s around it, and may be given more:`,
    ...script.lines.map(
      (l, i) =>
        `${i + 1}. ${sceneSeconds(script.seconds[i]).toFixed(1)} s · “${l.say}” · shows: ${l.shows}`
    ),
    `That is ${script.seconds.reduce((sum, s) => sum + sceneSeconds(s), 0).toFixed(1)} s in all${script.limit === undefined ? '' : `, and the user asked for at most ${script.limit}: give promo_video "seconds": ${script.limit}, and every scene is cut close enough to its last word to fit. Keep all ${script.lines.length} scenes; never drop one to save time`}. With music each cut moves to the nearest beat. A ready part plays at whatever length its scene has.`,
    `The look is ${look.rules} In a designed scene use var(--move) (${look.move}s) and var(--ease) for what arrives, var(--out) (${look.out}s) for what leaves, var(--stagger) (${look.stagger}s) between things arriving one after another, var(--radius) for corners and var(--heading-weight) for headings.`,
    `Then: write the scenes (a ready part from video_parts first; a designed scene only where no part fits, checked with video_check, "formats": ${script.formats.join(', ')}), and call promo_video with "script": "${script.id}", the same title, formats${script.folder === 'videos' ? '' : `, "folder": "${script.folder}"`}, "look": "${script.style}"${script.voice ? `, "voice": "${script.voice}"` : ''} and "voiceover": ${script.voiceover}. It reviews the video itself and builds without asking while the scenes say these words, all of them, in order (a line may be split over two scenes when it asks for that). If it answers with things to change, change exactly those and call it again. If the user wants different words, show the changed script with video_script again.`
  ].join('\n')
}
