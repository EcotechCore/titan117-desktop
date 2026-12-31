// The Video maker's five steps (decisions §111.4, §111.9): the script the user
// approves once, the video that may then be built without asking again, the
// voice step, and the four looks. No browser and no model.
import { describe, expect, it } from 'vitest'

import { openDb } from '../src/engine/lib/db'
import { cleanMarketingBrand } from '../src/engine/lib/marketing/brand'
import { sceneDocument } from '../src/engine/lib/marketing/scene-host'
import {
  MAX_BUILDS,
  MAX_SCRIPTS,
  SCRIPT_HOURS,
  cleanScript,
  describeScript,
  overLimit,
  pruneScripts,
  sayingSeconds,
  scriptBrief,
  scriptMismatch,
  type VideoScript
} from '../src/engine/lib/marketing/script'
import { createMarketing } from '../src/engine/lib/marketing/service'
import { checkVideo, sceneLook, timeline } from '../src/engine/lib/marketing/video'
import {
  LOOK_STYLES,
  MAX_SCENES,
  VIDEO_STYLES,
  buildJob,
  lookColours,
  styleOf,
  styleVars,
  type VideoLook
} from '../src/shared/video'

const LINES = [
  { say: 'Your AI team works on your own laptop.', shows: 'the home page, in a browser frame' },
  { say: 'It writes, plans and builds.', shows: 'three points' },
  { say: 'Download Titan117 today.', shows: 'the call to action and the address' }
]
const SCRIPT = {
  title: 'Titan117 in thirty seconds',
  idea: 'For small companies: an AI team that works on your own laptop.',
  lines: LINES,
  formats: ['landscape', 'portrait']
}
const HOUR = 3_600_000

/** A second of silence as the system voice gives it. */
function wav(seconds: number): Buffer {
  const rate = 16_000
  const data = Buffer.alloc(44 + Math.round(rate * seconds) * 2)
  data.write('RIFF', 0, 'ascii')
  data.writeUInt32LE(data.length - 8, 4)
  data.write('WAVEfmt ', 8, 'ascii')
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(1, 22)
  data.writeUInt32LE(rate, 24)
  data.writeUInt32LE(rate * 2, 28)
  data.writeUInt16LE(2, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36, 'ascii')
  data.writeUInt32LE(data.length - 44, 40)
  return data
}

describe('the script', () => {
  it('is an idea, where it goes, and one line a scene with what it shows', () => {
    const script = cleanScript({ ...SCRIPT, look: 'bold', folder: 'videos/launch' })
    expect(script).toEqual({
      title: 'Titan117 in thirty seconds',
      idea: SCRIPT.idea,
      style: 'bold',
      formats: ['landscape', 'portrait'],
      voiceover: true,
      folder: 'videos/launch',
      lines: LINES
    })
    // The look is the brand kit's unless the script names one.
    expect(cleanScript(SCRIPT, 'calm').style).toBe('calm')
    expect(cleanScript(SCRIPT).style).toBe('clear')
    expect(cleanScript({ ...SCRIPT, formats: [], voiceover: false })).toMatchObject({
      formats: ['landscape'],
      voiceover: false
    })
  })

  it('is sent back with what to change when it isn’t one', () => {
    const bad =
      (patch: object): (() => unknown) =>
      () =>
        cleanScript({ ...SCRIPT, ...patch })
    expect(bad({ title: ' ' })).toThrow(/"title"/)
    expect(bad({ idea: '' })).toThrow(/"idea" in one line/)
    expect(bad({ lines: [LINES[0]] })).toThrow(/2 to \d+ lines/)
    expect(bad({ lines: Array(MAX_SCENES + 1).fill(LINES[0]) })).toThrow(/lines, one a scene/)
    expect(bad({ lines: [LINES[0], { say: '', shows: 'x' }] })).toThrow(/Line 2 has no "say"/)
    expect(bad({ lines: [LINES[0], { say: 'Hello there.' }] })).toThrow(/Line 2 has no "shows"/)
    expect(bad({ formats: ['cinema'] })).toThrow(/isn’t a shape/)
    expect(bad({ look: 'neon' })).toThrow(/isn’t a look/)
    const long = { say: Array(120).fill('word').join(' '), shows: 'a wall of text' }
    expect(bad({ lines: Array(6).fill(long) })).toThrow(/seconds to say; a video is at most/)
  })

  it('is shown to the user whole, with what approving allows', () => {
    const text = describeScript(cleanScript(SCRIPT), 'videos')
    expect(text).toContain('“Titan117 in thirty seconds”: For small companies')
    expect(text).toContain('1. “Your AI team works on your own laptop.” · shows: the home page')
    expect(text).toContain('3. “Download Titan117 today.”')
    expect(text).toContain('landscape, portrait, the Clear look, read aloud')
    expect(text).toContain('save it in videos without asking again. A different script asks again.')
  })

  it('counts how long a line takes when there is no voice to measure it', () => {
    expect(sayingSeconds('Download Titan117 today.')).toBeCloseTo(1.6, 1)
    expect(sayingSeconds(Array(26).fill('word').join(' '))).toBeCloseTo(10.4, 1)
  })
})

describe('a length the user gave (decisions §112.2)', () => {
  const short = [
    { say: 'Your AI team.', shows: 'the headline lands word by word' },
    { say: 'On your own laptop.', shows: 'a laptop card switches on' },
    { say: 'Local is free.', shows: 'the price counts down to 0' }
  ]

  it('is kept with the script and shown to the user', () => {
    const script = cleanScript({ ...SCRIPT, lines: short, seconds: 15 })
    expect(script.limit).toBe(15)
    expect(describeScript(script, 'videos')).toContain('(at most 15)')
    expect(cleanScript(SCRIPT).limit).toBeUndefined()
  })

  it('sends back a script that says too much, with how much to cut', () => {
    expect(() => cleanScript({ ...SCRIPT, seconds: 6 })).toThrow(/asked for at most 6.*Say less/s)
    expect(() => cleanScript({ ...SCRIPT, seconds: 2 })).toThrow(/5 to 180/)
    expect(() => cleanScript({ ...SCRIPT, seconds: 'soon' })).toThrow(/5 to 180/)
  })

  it('counts each scene as its line with the voice’s lead and tail', () => {
    // Three lines of 3.8 s are 4.65 s scenes: 13.95 s fits 15, and four don’t.
    expect(overLimit(15, [3.8, 3.8, 3.8])).toBeNull()
    expect(overLimit(15, [3.8, 3.8, 3.8, 3.8])).toMatch(/would be 18\.\d seconds/)
    expect(overLimit(undefined, [60, 60])).toBeNull()
  })

  it('is checked again with the real voice, before the script is kept', async () => {
    const marketing = createMarketing({
      db: openDb(':memory:'),
      // A slow voice: every line takes 5 seconds.
      speech: { synthesize: async () => wav(5) }
    })
    await expect(
      marketing.scripts.approve({ ...SCRIPT, lines: short, seconds: 15 }, 'task-1', 'videos')
    ).rejects.toThrow(/asked for at most 15/)
    expect(marketing.scripts.get('anything', 'task-1')).toBeNull()
  })
})

describe('a video built from an approved script', () => {
  const approved: VideoScript = {
    ...cleanScript(SCRIPT),
    id: 'script_0123456789',
    task: 'task_1',
    folder: 'videos',
    seconds: [3, 2, 2],
    measured: false,
    approvedAt: 0,
    builds: 0
  }
  const video = {
    title: 'Titan117 in thirty seconds',
    formats: ['portrait', 'landscape'],
    folder: 'videos',
    voiceover: true,
    scenes: [
      { kind: 'image', image: 'marketing/site/home.png', say: LINES[0].say },
      { kind: 'points', points: ['Writes', 'Plans', 'Builds'], say: `  ${LINES[1].say} ` },
      { kind: 'outro', heading: 'Download Titan117', say: LINES[2].say }
    ]
  }
  const why = (patch: object, script = approved, now = HOUR): string | null =>
    scriptMismatch(script, { ...video, ...patch }, now)

  it('is the approved one when it says each line, in those shapes, in that place', () => {
    expect(why({})).toBeNull()
    // How a scene looks is the agent's work: a designed scene instead of a layout is the same script.
    const designed = video.scenes.map((s, i) =>
      i === 1 ? { kind: 'page', html: '<h1>Three things</h1>', say: s.say } : s
    )
    expect(why({ scenes: designed })).toBeNull()
  })

  it('is still the approved one when a line is said over two scenes, every word in order', () => {
    // The review asks for a split of a long scene (decisions §117.2): no word changes.
    const words = LINES[1].say.split(' ')
    const half = Math.ceil(words.length / 2)
    const split = [
      video.scenes[0],
      { ...video.scenes[1], say: words.slice(0, half).join(' ') },
      { part: 'word-rise', fill: {}, say: words.slice(half).join(' ') },
      // A scene that says nothing between two lines adds no words.
      { kind: 'title', heading: 'A breath' },
      video.scenes[2]
    ]
    expect(why({ scenes: split })).toBeNull()
    // A word dropped, added or moved is a different script.
    const dropped = split.map((s, i) =>
      i === 2 ? { ...s, say: words.slice(half + 1).join(' ') } : s
    )
    expect(why({ scenes: dropped })).not.toBeNull()
    const swapped = [split[0], split[2], split[1], split[3], split[4]]
    expect(why({ scenes: swapped })).not.toBeNull()
    const added = split.map((s, i) => (i === 3 ? { ...s, say: 'Free forever.' } : s))
    expect(why({ scenes: added })).not.toBeNull()
  })

  it('is not when anything the user read has changed', () => {
    expect(why({ title: 'Another video' })).toMatch(/title isn’t the approved one/)
    expect(why({ folder: 'Desktop' })).toMatch(/saved somewhere else/)
    expect(why({ formats: ['landscape'] })).toMatch(/shapes aren’t the approved ones/)
    expect(why({ formats: ['landscape', 'portrait', 'square'] })).toMatch(/shapes/)
    expect(why({ voiceover: false })).toMatch(/voiceover is on in the approved script/)
    const reworded = video.scenes.map((s, i) =>
      i === 1 ? { ...s, say: 'It does everything.' } : s
    )
    expect(why({ scenes: reworded })).toMatch(/line 2 says “It does everything.”/)
    expect(why({ scenes: video.scenes.slice(0, 2) })).toMatch(
      /line 3 of the approved script .* is missing/
    )
    const more = [
      ...video.scenes,
      { kind: 'title', heading: 'Buy now', say: 'Half price this week.' }
    ]
    expect(why({ scenes: more })).toMatch(/“Half price this week.”\) isn’t in the approved script/)
    expect(why({ scenes: 'none' })).toMatch(/line 1 .* is missing/)
  })

  it('is good for a day and a few builds only', () => {
    expect(why({}, approved, SCRIPT_HOURS * HOUR + 1)).toMatch(/more than 24 hours ago/)
    expect(why({}, { ...approved, builds: MAX_BUILDS })).toMatch(/already built from this approval/)
    const old = { ...approved, id: 'old', approvedAt: 0 }
    const many = Array.from({ length: MAX_SCRIPTS + 3 }, (_, i) => ({
      ...approved,
      id: `s${i}`,
      approvedAt: 20 * HOUR + i
    }))
    const kept = pruneScripts([old, ...many], 30 * HOUR)
    expect(kept).toHaveLength(MAX_SCRIPTS)
    expect(kept[0].id).toBe(`s${MAX_SCRIPTS + 2}`)
    expect(kept.some((s) => s.id === 'old')).toBe(false)
  })

  it('tells the agent what to build: each line, its length, the look and the next calls', () => {
    const brief = scriptBrief({
      ...approved,
      style: 'lively',
      measured: true,
      folder: 'videos/launch'
    })
    expect(brief).toContain('approved the script (script_0123456789)')
    expect(brief).toContain('measured with this laptop’s voice')
    expect(brief).toContain(
      '1. 3.9 s · “Your AI team works on your own laptop.” · shows: the home page'
    )
    // The lengths are the scenes’, voice and the time around it, and their sum is said.
    expect(brief).toMatch(/That is \d+\.\d s in all/)
    expect(scriptBrief({ ...approved, measured: true, limit: 15 })).toContain(
      'give promo_video "seconds": 15'
    )
    expect(brief).toContain('Lively: round cards')
    expect(brief).toContain('var(--move) (0.4s)')
    expect(brief).toContain('"formats": landscape, portrait')
    expect(brief).toContain('"script": "script_0123456789"')
    expect(brief).toContain('"folder": "videos/launch", "look": "lively" and "voiceover": true')
  })
})

describe('keeping an approved script', () => {
  it('measures each line with the voice, and is good in the chat it was approved in', async () => {
    let read = 0
    const clock = { now: 1_000_000 }
    const marketing = createMarketing({
      db: openDb(':memory:'),
      now: () => clock.now,
      speech: {
        synthesize: async (text) => {
          read++
          return wav(text.length / 10)
        }
      }
    })
    const script = await marketing.scripts.approve(SCRIPT, 'task_1', 'videos')
    expect(script.id).toMatch(/^script_[a-f0-9]{10}$/)
    expect(script.measured).toBe(true)
    expect(read).toBe(3)
    // 38 letters at ten a second; a short line still gets two seconds.
    expect(script.seconds).toEqual([3.8, 2.8, 2.4])
    expect(marketing.scripts.get(script.id, 'task_1')).toEqual(script)
    // Another chat can't build from it, and a made-up id is nothing.
    expect(marketing.scripts.get(script.id, 'task_2')).toBeNull()
    expect(marketing.scripts.get('script_ffffffffff', 'task_1')).toBeNull()

    marketing.scripts.built(script.id)
    expect(marketing.scripts.get(script.id, 'task_1')!.builds).toBe(1)
    clock.now += SCRIPT_HOURS * HOUR + 1
    expect(marketing.scripts.get(script.id, 'task_1')).toBeNull()
  })

  it('counts words when there is no voice, or the voice fails', async () => {
    const silent = createMarketing({ db: openDb(':memory:') })
    const counted = await silent.scripts.approve(SCRIPT, 'task_1', 'videos')
    expect(counted.measured).toBe(false)
    expect(counted.seconds).toEqual(LINES.map((l) => Math.max(2, sayingSeconds(l.say))))

    const broken = createMarketing({
      db: openDb(':memory:'),
      speech: {
        synthesize: async () => {
          throw new Error('no voice installed')
        }
      }
    })
    expect((await broken.scripts.approve(SCRIPT, 'task_1', 'videos')).measured).toBe(false)
    // A script with the voiceover off is never read aloud.
    let read = 0
    const quiet = createMarketing({
      db: openDb(':memory:'),
      speech: { synthesize: async () => (read++, wav(1)) }
    })
    await quiet.scripts.approve({ ...SCRIPT, voiceover: false }, 'task_1', 'videos')
    expect(read).toBe(0)
    await expect(
      silent.scripts.approve({ ...SCRIPT, idea: '' }, 'task_1', 'videos')
    ).rejects.toThrow(/"idea"/)
  })

  it('takes the brand kit’s look when the script names none', async () => {
    const marketing = createMarketing({ db: openDb(':memory:') })
    marketing.brand.save({ name: 'Titan117', videoLook: 'bold' })
    expect((await marketing.scripts.approve(SCRIPT, 't', 'videos')).style).toBe('bold')
    expect(
      (await marketing.scripts.approve({ ...SCRIPT, look: 'calm' }, 't', 'videos')).style
    ).toBe('calm')
  })
})

describe('the four looks', () => {
  const LOOK: VideoLook = { primary: '#2f7cf6', accent: '#2fb4f0', font: '', name: 'T', logo: '' }

  it('each keep to the motion rules', () => {
    expect(LOOK_STYLES).toEqual(['clear', 'bold', 'calm', 'lively'])
    for (const style of LOOK_STYLES) {
      const s = VIDEO_STYLES[style]
      // A move lasts 0.3 to 0.6 s, leaving is quicker than arriving, words arrive 60 to 120 ms apart.
      expect(s.move, style).toBeGreaterThanOrEqual(0.3)
      expect(s.move, style).toBeLessThanOrEqual(0.6)
      expect(s.out, style).toBeLessThan(s.move)
      expect(s.stagger, style).toBeGreaterThanOrEqual(0.06)
      expect(s.stagger, style).toBeLessThanOrEqual(0.12)
      expect(s.rules.startsWith(`${s.label}:`), style).toBe(true)
    }
    expect(styleOf('lively')).toBe('lively')
    expect(styleOf('neon')).toBe('clear')
    expect(styleOf(undefined)).toBe('clear')
  })

  it('give a video its grounds and its heading weight, and a designed scene its moves', () => {
    const grounds = LOOK_STYLES.map((style) => lookColours({ ...LOOK, style }).dark)
    expect(new Set(grounds).size).toBe(4)
    expect(lookColours(LOOK)).toEqual(lookColours({ ...LOOK, style: 'clear' }))
    expect(styleVars('bold')).toMatchObject({
      '--move': '0.3s',
      '--out': '0.2s',
      '--stagger': '0.06s',
      '--ease': 'cubic-bezier(.16,1,.3,1)',
      '--radius': '0.4vmin',
      '--heading-weight': '900'
    })
    const spec = checkVideo({
      scenes: [{ kind: 'title', heading: 'Hello' }],
      look: { ...LOOK, style: 'bold' }
    })
    const timed = timeline(spec, [null])
    const job = buildJob(spec, timed, { images: new Map(), logo: '', audio: '' })
    expect(job.headingWeight).toBe(900)
    expect(job.colours.dark).toBe(lookColours({ ...LOOK, style: 'bold' }).dark)

    const page = sceneDocument('<h1>Hi</h1>', {
      width: 1920,
      height: 1080,
      seconds: 4,
      fps: 30,
      images: [],
      look: {
        ...sceneLook({ ...LOOK, style: 'lively' }, ''),
        vars: { ...styleVars('lively'), 'x;}body{': 'red', '--bad': 'url(https://x.example/a)' }
      }
    })
    expect(page).toContain('--move:0.4s')
    expect(page).toContain('--ease:cubic-bezier(.34,1.56,.64,1)')
    expect(page).toContain('--radius:3vmin')
    // A name that isn't a variable is left out, and a value can't carry an address.
    expect(page).not.toContain('x;}body{')
    expect(page).not.toContain('https://')
  })

  it('are kept by the brand kit and by each video', () => {
    expect(cleanMarketingBrand({ videoLook: 'calm' }).videoLook).toBe('calm')
    expect(cleanMarketingBrand({ videoLook: 'neon' }).videoLook).toBe('clear')
    const scenes = [{ kind: 'title', heading: 'Hello' }]
    expect(checkVideo({ scenes }, { style: 'lively' }).look.style).toBe('lively')
    expect(checkVideo({ scenes, look: { style: 'bold' } }, { style: 'lively' }).look.style).toBe(
      'bold'
    )
    expect(checkVideo({ scenes }).look.style).toBe('clear')
  })
})
