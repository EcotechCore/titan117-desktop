// Music by mood and the shelf of public-domain tracks (decisions §117.9).
// Written on 31 Dec 2026 and not run that day, on the owner's word: no suite was run.
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { readMusic } from '../src/engine/lib/marketing/music'
import { findFont, readShelf } from '../src/engine/lib/marketing/music-font'
import { readyCall, scriptMood, type VideoScript } from '../src/engine/lib/marketing/script'
import { MUSIC_BED_IDS, beatOfMusic, musicOf, musicText } from '../src/shared/music'
import {
  CH,
  MUSIC_MOODS,
  MUSIC_MOOD_IDS,
  arrange,
  chordOf,
  cleanShelf,
  fitTrack,
  moodFor,
  pickShelf,
  type ShelfTrack
} from '../src/shared/music-moods'

const RATE = 48_000
const made: string[] = []
const folder = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'titan117-music-'))
  made.push(dir)
  return dir
}
afterEach(() => {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true })
})

describe('the moods', () => {
  it('are a dozen, none with a bed’s name, each a whole score', () => {
    expect(MUSIC_MOOD_IDS.length).toBe(12)
    for (const id of MUSIC_MOOD_IDS) {
      expect(MUSIC_BED_IDS, id).not.toContain(id)
      const score = MUSIC_MOODS[id]
      expect(score.id).toBe(id)
      expect(score.bpm).toBeGreaterThanOrEqual(60)
      expect(score.bpm).toBeLessThanOrEqual(140)
      expect(score.bars.length).toBeGreaterThanOrEqual(4)
      expect(MUSIC_BED_IDS).toContain(score.fallback)
      for (const steps of [score.bass, score.keys.steps, score.lead.steps, score.drums.kick])
        for (const s of steps) expect(s >= 0 && s <= 15, `${id} step ${s}`).toBe(true)
      for (const program of Object.values(score.voices))
        expect(program >= 0 && program <= 127).toBe(true)
    }
  })

  it('are named by "music", and the old four names keep their meaning', () => {
    expect(musicOf('warm')).toEqual({ kind: 'mood', id: 'warm' })
    expect(musicOf('Lo-Fi')).toEqual({ kind: 'mood', id: 'lofi' })
    expect(musicOf('bright')).toEqual({ kind: 'bed', id: 'bright' })
    expect(musicOf('auto', 'calm')).toEqual({ kind: 'bed', id: 'soft' })
    expect(musicOf('shelf')).toEqual({ kind: 'shelf', id: null })
    expect(musicOf('shelf:holiznacc0-bubbles')).toEqual({
      kind: 'shelf',
      id: 'holiznacc0-bubbles'
    })
    expect(musicOf('shelf:../x')).toEqual({ kind: 'none' })
    expect(musicText(musicOf('Lo-Fi'))).toBe('lofi')
    expect(musicText(musicOf('shelf:holiznacc0-bubbles'))).toBe('shelf:holiznacc0-bubbles')
    expect(musicText(musicOf('nothing'))).toBeUndefined()
    // A mood's beat is known without hearing it, whoever plays it.
    expect(beatOfMusic('warm')).toEqual({ bpm: MUSIC_MOODS.warm.bpm, first: 0 })
    expect(beatOfMusic('shelf')).toBeNull()
  })

  it('are picked from a script’s own words, else from its look', () => {
    expect(moodFor('clear')).toBe('sunny')
    expect(moodFor('calm')).toBe('calm')
    expect(moodFor('bold', 'A family bakery: fresh bread every morning.')).toBe('warm')
    expect(moodFor('clear', 'Our app gives your team an AI agent.')).toBe('tech')
    // One word is not enough to leave the look's own mood.
    expect(moodFor('calm', 'A new way to rest.')).toBe('calm')
    const script = {
      id: 'script_0123456789',
      task: 't',
      title: 'Ana’s Bakery promo',
      idea: 'A family bakery with fresh bread.',
      style: 'clear',
      formats: ['landscape'],
      voiceover: true,
      folder: 'videos',
      lines: [{ say: 'Warm bread at eight.', shows: 'the home page' }],
      seconds: [2],
      measured: false,
      approvedAt: 0,
      builds: 0
    } as unknown as VideoScript
    expect(scriptMood(script)).toBe('warm')
    const sent = JSON.parse(readyCall(script).slice('promo_video '.length)) as { music: string }
    expect(sent.music).toBe('warm')
  })
})

describe('a mood arranged for a video', () => {
  it('is the same every time, and nothing sounds after the landing', () => {
    for (const id of MUSIC_MOOD_IDS) {
      const a = arrange(MUSIC_MOODS[id], 31.4, [4, 9, 17.5, 24])
      const b = arrange(MUSIC_MOODS[id], 31.4, [4, 9, 17.5, 24])
      expect(a).toEqual(b)
      expect(a.events.length, id).toBeGreaterThan(20)
      // The last chord is struck with time to ring, and every note is over before the last frame.
      const ring = Math.max(1.4, (60 / a.bpm) * 2)
      expect(a.marks.land).toBeLessThanOrEqual(31.4 - ring + 1e-6)
      expect(a.marks.land).toBeGreaterThan(31.4 - ring - (60 / a.bpm) * 2 - 1e-6)
      for (const e of a.events) {
        expect(e.at).toBeLessThanOrEqual(a.marks.land + 1e-6)
        expect(e.at + e.lasts, `${id} note end`).toBeLessThanOrEqual(31.4 + 1e-6)
        expect(e.vel >= 1 && e.vel <= 127).toBe(true)
      }
      // It lands on the home chord.
      const home = chordOf({ ...MUSIC_MOODS[id], sevenths: false }, 1)
      const last = a.events.filter((e) => Math.abs(e.at - a.marks.land) < 1e-6 && e.ch === CH.pad)
      expect(last.map((e) => e.note).sort((x, y) => x - y)).toEqual(home)
    }
  })

  it('starts thin, fills in, and lifts at the scene change nearest past the middle', () => {
    const score = MUSIC_MOODS.sunny
    const bar = (60 / score.bpm) * 4
    const out = arrange(score, 40, [6, 14, 23.2, 33])
    // Two thin bars at the start of a long video: no bass, no drums.
    expect(out.marks.body).toBeCloseTo(2 * bar, 6)
    const early = out.events.filter((e) => e.at < out.marks.body - 1e-6)
    expect(early.some((e) => e.ch === CH.pad)).toBe(true)
    expect(early.some((e) => e.ch === CH.bass || e.ch === CH.drums || e.ch === CH.lead)).toBe(false)
    // The lift is on a bar line, at the change of scene nearest to 58% of the video.
    expect(out.marks.lift).not.toBeNull()
    expect(Math.abs(out.marks.lift! - 23.2)).toBeLessThanOrEqual(bar / 2 + 1e-6)
    expect(out.marks.lift! / bar).toBeCloseTo(Math.round(out.marks.lift! / bar), 6)
    // The lead plays only from the lift on.
    const lead = out.events.filter((e) => e.ch === CH.lead && e.at < out.marks.land - 1e-6)
    expect(lead.length).toBeGreaterThan(0)
    expect(Math.min(...lead.map((e) => e.at))).toBeGreaterThanOrEqual(out.marks.lift! - 1e-6)
  })

  it('still makes music for a very short video, and none for no time at all', () => {
    const short = arrange(MUSIC_MOODS.calm, 6)
    expect(short.marks.body).toBe(0)
    expect(short.events.length).toBeGreaterThan(4)
    expect(arrange(MUSIC_MOODS.calm, 0.5).events).toEqual([])
  })

  it('is played by a bed at the mood’s own tempo where the laptop has no sound font', async () => {
    const dir = folder()
    expect(findFont([dir])).toBeNull()
    const music = await readMusic('warm', 'clear', 8, async () => Buffer.alloc(0), {
      musicDirs: [dir]
    })
    expect(music).not.toBeNull()
    expect(music!.beat).toEqual({ bpm: MUSIC_MOODS.warm.bpm, first: 0 })
    expect(music!.label).toMatch(/^Warm \(made by the app, its simple sound\)$/)
    expect(music!.samples.length).toBe(Math.round(8.5 * RATE))
    let peak = 0
    for (const v of music!.samples) peak = Math.max(peak, Math.abs(v))
    expect(peak).toBeGreaterThan(0.5)
    // Asked to wait, it makes nothing until the video's length is known.
    const later = await readMusic('warm', 'clear', 8, async () => Buffer.alloc(0), {
      musicDirs: [dir],
      later: true
    })
    expect(later!.samples.length).toBe(0)
    expect((await later!.fit!(5, [2])).length).toBe(Math.round(5.5 * RATE))
  })
})

const track = (over: Partial<ShelfTrack>): ShelfTrack => ({
  id: 'a',
  title: 'A',
  author: 'Someone',
  source: 'https://example.org/a',
  licence: 'CC0 1.0',
  checked: '2026-12-31',
  file: 'a.mp3',
  moods: ['calm'],
  ...over
})

describe('the shelf', () => {
  it('ships a list where every track names its page, its licence and the day it was read', () => {
    const raw = JSON.parse(
      readFileSync(join(__dirname, '..', 'resources', 'music', 'shelf.json'), 'utf8')
    )
    const tracks = cleanShelf(raw)
    expect(tracks.length).toBe(raw.tracks.length)
    expect(tracks.length).toBeGreaterThanOrEqual(10)
    const provenance = readFileSync(
      join(__dirname, '..', 'resources', 'music', 'PROVENANCE.md'),
      'utf8'
    )
    for (const t of tracks) {
      expect(t.licence).toBe('CC0 1.0')
      expect(t.source.startsWith('https://freemusicarchive.org/music/holiznacc0/')).toBe(true)
      expect(provenance).toContain(t.source)
      expect(provenance).toContain(t.file)
      // Nobody of ours has listened yet.
      expect(t.heard).toBeUndefined()
    }
  })

  it('keeps only open licences, plain file names and whole entries', () => {
    const kept = cleanShelf({
      tracks: [
        track({}),
        track({ id: 'b', licence: 'CC BY 4.0' }),
        track({ id: 'c', file: '../c.mp3' }),
        track({ id: 'd', source: 'http://example.org/d' }),
        track({ id: 'e', checked: 'yesterday' }),
        track({ id: 'a', title: 'Twice' }),
        track({ id: 'f', licence: 'Public domain', moods: ['nope'], loop: [1, 2] })
      ]
    })
    expect(kept.map((t) => t.id)).toEqual(['a', 'f'])
    // An unknown mood falls back to calm; a loop under two seconds is dropped.
    expect(kept[1].moods).toEqual(['calm'])
    expect(kept[1].loop).toBeUndefined()
    expect(cleanShelf(null)).toEqual([])
  })

  it('picks by mood first, then the shortest track that plays through', () => {
    const tracks = [
      track({ id: 'calm-long', seconds: 200 }),
      track({ id: 'calm-near', seconds: 45 }),
      track({ id: 'calm-short', seconds: 12 }),
      track({ id: 'warm-own', moods: ['warm'], seconds: 20 }),
      track({ id: 'suits-warm', moods: ['calm', 'warm'], seconds: 60 })
    ]
    expect(pickShelf(tracks, 'calm', 30)!.id).toBe('calm-near')
    // Its own mood wins over one it only suits, even where it must repeat.
    expect(pickShelf(tracks, 'warm', 30)!.id).toBe('warm-own')
    // No track of the mood: still a track, and the same one every time.
    expect(pickShelf(tracks, 'bold', 30)!.id).toBe(pickShelf(tracks, 'bold', 30)!.id)
    expect(pickShelf([], 'calm', 30)).toBeNull()
  })

  it('cuts a long track and repeats a short one between its loop points, with no jump', () => {
    const long = Float32Array.from({ length: RATE * 3 }, (_, i) => Math.sin(i / 40))
    const cut = fitTrack(long, 2, RATE)
    expect(cut.length).toBe(RATE * 2)
    expect(cut[RATE]).toBeCloseTo(long[RATE], 6)
    const short = new Float32Array(RATE * 2).fill(0.5)
    const looped = fitTrack(short, 7, RATE, [0.5, 2])
    expect(looped.length).toBe(RATE * 7)
    // Filled to the end, and no sample jumps where a repeat joins.
    expect(looped[looped.length - 1]).toBeCloseTo(0.5, 5)
    let jump = 0
    for (let i = 1; i < looped.length; i++)
      jump = Math.max(jump, Math.abs(looped[i] - looped[i - 1]))
    expect(jump).toBeLessThan(0.01)
    expect(fitTrack(new Float32Array(0), 3, RATE).length).toBe(RATE * 3)
  })

  it('is read from the music folders, and a track with no file is listed but not played', async () => {
    const dir = folder()
    writeFileSync(
      join(dir, 'shelf.json'),
      JSON.stringify({
        tracks: [
          track({ id: 'here', file: 'here.wav' }),
          track({ id: 'gone', file: 'gone.mp3', moods: ['warm'] })
        ]
      })
    )
    mkdirSync(join(dir, 'shelf'))
    // A one-second WAV: 16-bit, one channel, 48 kHz.
    const n = RATE * 2
    const wav = Buffer.alloc(44 + n * 2)
    wav.write('RIFF', 0)
    wav.writeUInt32LE(36 + n * 2, 4)
    wav.write('WAVEfmt ', 8)
    wav.writeUInt32LE(16, 16)
    wav.writeUInt16LE(1, 20)
    wav.writeUInt16LE(1, 22)
    wav.writeUInt32LE(RATE, 24)
    wav.writeUInt32LE(RATE * 2, 28)
    wav.writeUInt16LE(2, 32)
    wav.writeUInt16LE(16, 34)
    wav.write('data', 36)
    wav.writeUInt32LE(n * 2, 40)
    for (let i = 0; i < n; i++) wav.writeInt16LE(Math.round(Math.sin(i / 30) * 12000), 44 + i * 2)
    writeFileSync(join(dir, 'shelf', 'here.wav'), wav)

    const shelf = readShelf([dir])
    expect(shelf.map((t) => [t.id, !!t.path])).toEqual([
      ['here', true],
      ['gone', false]
    ])
    const none = async (): Promise<Buffer> => Buffer.alloc(0)
    const played = await readMusic('shelf:here', 'clear', 5, none, { musicDirs: [dir] })
    expect(played!.label).toBe('A by Someone (CC0 1.0)')
    expect(played!.credit).toContain('https://example.org/a')
    // Shorter than the video: repeated to fit, a little past its end.
    expect((await played!.fit!(5, [])).length).toBe(Math.round(5.3 * RATE))
    // A track whose file isn't here: its mood, made by the app, and the label says so.
    const instead = await readMusic('shelf:gone', 'clear', 5, none, { musicDirs: [dir] })
    expect(instead!.label).toMatch(/^Warm \(made by the app.*isn’t on this laptop$/)
    // "shelf" alone takes the track that is here.
    const auto = await readMusic('shelf', 'calm', 5, none, { musicDirs: [dir] })
    expect(auto!.label).toBe('A by Someone (CC0 1.0)')
  })
})
