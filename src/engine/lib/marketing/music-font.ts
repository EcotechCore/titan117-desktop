/**
 * A mood's notes played through a sound font, and the shelf's files
 * (decisions §117.9).
 *
 * The notes are ours (`arrange` in `shared/music-moods.ts`). The instruments
 * are a sound font file on the laptop, played by SpessaSynth (Apache 2.0,
 * SOURCES.md) here in the engine: the same place the beds are made, so the
 * video and the editor's preview get the same sound and no browser is needed.
 * Nothing is fetched: a sound font or a track is used when its file is in one
 * of the music folders, and when it is not the caller plays a bed instead.
 *
 * No FFmpeg (decisions §62): the synth writes samples, and they go to the
 * mixer as every other music does.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { CH, cleanShelf, type Arrangement, type ShelfTrack } from '../../../shared/music-moods'
import { AUDIO_RATE } from '../../../shared/video'

/** The sound fonts we look for, the one we name to the owner first; then any other in the folder. */
export const FONT_NAMES = ['MuseScore_General.sf3', 'MuseScore_General.sf2', 'FluidR3_GM.sf2']
const FONT_FILE = /\.(sf2|sf3)$/i
/** A sound font is at most this large: the full FluidR3 is about 140 MB. */
export const MAX_FONT_BYTES = 260_000_000
/** The shelf's list, in a music folder. */
export const SHELF_LIST = 'shelf.json'
/** The shelf's sound files, under a music folder. */
export const SHELF_DIR = 'shelf'

/** The sound font in the music folders, or null: the first of the names we know, then any. */
export function findFont(dirs: string[]): string | null {
  for (const dir of dirs)
    for (const name of FONT_NAMES) {
      const path = join(dir, name)
      if (isFile(path)) return path
    }
  for (const dir of dirs) {
    let names: string[]
    try {
      names = readdirSync(dir)
    } catch {
      continue
    }
    const other = names.filter((n) => FONT_FILE.test(n)).sort()[0]
    if (other && isFile(join(dir, other))) return join(dir, other)
  }
  return null
}

function isFile(path: string): boolean {
  try {
    const stat = statSync(path)
    return stat.isFile() && stat.size > 1000 && stat.size <= MAX_FONT_BYTES
  } catch {
    return false
  }
}

export interface ShelfEntry extends ShelfTrack {
  /** Where its file is, when it is on the laptop. */
  path: string | null
}

/**
 * The shelf as the laptop has it: every track of the lists in the music
 * folders (the first folder that names a track wins), each with its file's
 * path when the file is there.
 */
export function readShelf(dirs: string[]): ShelfEntry[] {
  const out: ShelfEntry[] = []
  const seen = new Set<string>()
  for (const dir of dirs) {
    let tracks: ShelfTrack[]
    try {
      tracks = cleanShelf(JSON.parse(readFileSync(join(dir, SHELF_LIST), 'utf8')))
    } catch {
      continue
    }
    for (const track of tracks) {
      if (seen.has(track.id)) continue
      seen.add(track.id)
      // The file may be in any music folder: the list ships with the app, the files may come later.
      const path =
        dirs.map((d) => join(d, SHELF_DIR, track.file)).find((p) => existsSync(p)) ?? null
      out.push({ ...track, path })
    }
  }
  return out
}

/** A sound font as the synth holds it, kept while the file doesn't change: reading 40 MB takes a moment. */
let held: { key: string; bank: unknown } | null = null

/** For tests: forget the sound font that was read. */
export function forgetFont(): void {
  held = null
}

/**
 * The notes, played: one channel at `AUDIO_RATE`, `seconds` long, its loudest
 * moment just under full as our beds are. Throws when the sound font can't be
 * read, so the caller can play a bed instead.
 */
export async function playNotes(
  notes: Arrangement,
  seconds: number,
  fontPath: string,
  signal?: AbortSignal
): Promise<Float32Array> {
  const synthCore = await import('spessasynth_core')
  const stat = statSync(fontPath)
  const key = `${fontPath}|${stat.size}|${stat.mtimeMs}`
  if (!held || held.key !== key) {
    const bytes = readFileSync(fontPath)
    // A copy of exactly the file's bytes: a Node buffer may share its memory with others.
    const data = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
    held = { key, bank: synthCore.SoundBankLoader.fromArrayBuffer(data as ArrayBuffer) }
  }
  const synth = new synthCore.SpessaSynthProcessor(AUDIO_RATE, { eventsEnabled: false })
  synth.soundBankManager.addSoundBank(
    held.bank as Parameters<typeof synth.soundBankManager.addSoundBank>[0],
    'main'
  )
  // A compressed sound font (.sf3) is ready a moment later.
  await synth.ready

  for (const [channel, program] of notes.programs) synth.programChange(channel, program)
  type Controller = Parameters<typeof synth.controllerChange>[1]
  // A little room on the instruments that hold notes; the drums and the bass stay dry.
  for (const [channel, depth] of [
    [CH.pad, 70],
    [CH.keys, 40],
    [CH.lead, 50],
    [CH.drums, 12],
    [CH.bass, 0]
  ])
    synth.controllerChange(channel, 91 as Controller, depth)

  const length = Math.max(0, Math.round(seconds * AUDIO_RATE))
  const left = new Float32Array(length)
  const right = new Float32Array(length)
  // What to press and what to let go, in order.
  const moves: { at: number; on: boolean; ch: number; note: number; vel: number }[] = []
  for (const e of notes.events) {
    moves.push({ at: e.at, on: true, ch: e.ch, note: e.note, vel: e.vel })
    moves.push({ at: e.at + e.lasts, on: false, ch: e.ch, note: e.note, vel: 0 })
  }
  // A note let go and struck again at the same moment: let go first.
  moves.sort((a, b) => a.at - b.at || Number(a.on) - Number(b.on))

  const BLOCK = 128
  let next = 0
  for (let done = 0; done < length; done += BLOCK) {
    const now = done / AUDIO_RATE
    while (next < moves.length && moves[next].at <= now + 1e-9) {
      const m = moves[next++]
      if (m.on) synth.noteOn(m.ch, m.note, m.vel)
      else synth.noteOff(m.ch, m.note)
    }
    synth.process(left, right, done, Math.min(BLOCK, length - done))
    // Now and then the engine gets to do its other work, and a stopped task stops here.
    if (done % (BLOCK * 2000) === 0) {
      if (signal?.aborted) throw new Error('Stopped.')
      await new Promise<void>((resolve) => setImmediate(resolve))
    }
  }

  const out = new Float32Array(length)
  let peak = 0
  for (let i = 0; i < length; i++) {
    out[i] = (left[i] + right[i]) / 2
    peak = Math.max(peak, Math.abs(out[i]))
  }
  // A sound font that plays nothing for these instruments is no music: the caller falls back.
  if (!(peak > 0.0005)) throw new Error('The sound font played nothing.')
  const gain = 0.9 / peak
  for (let i = 0; i < length; i++) out[i] *= gain
  return out
}
