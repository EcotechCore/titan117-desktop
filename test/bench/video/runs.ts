// The video benchmark (decisions §111.13, batch 6): four jobs for the Video
// maker, the sites they work from, and the checks that judge a run by its
// files, its saved video and what was asked, never by what a model says.
// `dry` is a scripted agent that does each job the way the instructions say,
// so the harness and the checks are proved without a model.
import type { ScriptedTurn } from '../../helpers'
import type { Scene, VideoFix, VideoFormat } from '../../../src/shared/video'
import type { VideoProject } from '../../../src/engine/lib/marketing/videos'

export interface SitePage {
  title: string
  body: string
}

const TITAN_CSS = `body{margin:0;font-family:"Segoe UI",sans-serif;color:#0f172a;background:#fff}
header{display:flex;justify-content:space-between;padding:20px 56px;border-bottom:1px solid #e5e7eb}
header b{font-size:22px;letter-spacing:.06em} nav a{margin-left:26px;color:#2f7cf6;text-decoration:none}
section{padding:72px 56px;min-height:520px} h1{font-size:60px;margin:0 0 18px} h2{font-size:40px;margin:0 0 16px}
p{font-size:21px;line-height:1.5;color:#475569;max-width:780px}
.btn{display:inline-block;background:#2f7cf6;color:#fff;padding:16px 28px;border-radius:12px;text-decoration:none;font-size:20px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;margin-top:28px}
.card{border:1px solid #e5e7eb;border-radius:14px;padding:22px;font-size:19px}
.card b{display:block;font-size:30px;margin-bottom:8px}
.dark{background:#0b1220;color:#fff} .dark p{color:#cbd5e1}`

const BAKERY_CSS = `body{margin:0;font-family:Georgia,serif;color:#1c1917;background:#fffbf5}
header{display:flex;justify-content:space-between;padding:18px 48px;border-bottom:1px solid #eee}
nav a{margin-left:24px;color:#b45309;text-decoration:none}
section{padding:64px 48px;min-height:480px} h1{font-size:56px;margin:0 0 16px} h2{font-size:34px;margin:0 0 12px}
p{font-size:20px;line-height:1.5;color:#44403c;max-width:760px}
.btn{display:inline-block;background:#b45309;color:#fff;padding:16px 28px;border-radius:10px;text-decoration:none;font-size:20px}`

const shell =
  (css: string, name: string, description: string, colour: string, nav: string) =>
  (title: string, body: string): string =>
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | ${name}</title><meta name="description" content="${description}"><meta property="og:site_name" content="${name}"><meta name="theme-color" content="${colour}"><style>${css}</style></head><body><header><b>${name}</b><nav>${nav}</nav></header>${body}</body></html>`

const titan = shell(
  TITAN_CSS,
  'Titan117',
  'An AI team for small companies, running on your own laptop.',
  '#2f7cf6',
  '<a href="/agents">Agents</a><a href="/pricing">Pricing</a>'
)
const bakery = shell(
  BAKERY_CSS,
  'Ana’s Bakery',
  'Fresh bread every morning, baked at five and ready at eight.',
  '#b45309',
  '<a href="/order">Order</a><a href="/about">About</a>'
)

/** A stand-in for our own site, with what the baseline's video talks about. */
export const TITAN_SITE: Record<string, string> = {
  '/': titan(
    'Your AI team, on your own laptop',
    `<section><h1>Your AI team, on your own laptop</h1><p>Titan is a general assistant with nine specialist agents behind it. They build apps, read your documents, test your site and do your marketing.</p><a class="btn" href="/pricing">Download Titan117</a></section>
     <section class="dark"><h2>Safe by default</h2><p>Your data stays on your laptop, and nothing goes out without your OK.</p></section>
     <section><h2>How it works</h2><p>Install it, tell Titan the job in plain words, approve, and get the result.</p></section>`
  ),
  '/agents': titan(
    'Meet the agents',
    `<section><h1>Meet the agents</h1><p>Titan runs the team and hands each part of a job to the specialist that does it best.</p>
     <div class="cards"><div class="card"><b>App builder</b>Web, mobile and desktop apps.</div><div class="card"><b>Video maker</b>Promo videos from your website.</div><div class="card"><b>QA agent</b>Tests your site like a user.</div></div></section>`
  ),
  '/pricing': titan(
    'Pricing',
    `<section><h1>One app, every kind of work</h1><p>Every plan has every agent.</p></section>
     <section id="pricing" class="dark"><h2>Simple pricing, local is free</h2><p>Local models are free. Credits pay only for cloud models.</p>
     <div class="cards"><div class="card"><b>Starter</b>€15 a month, 1,500 credits.</div><div class="card"><b>Pro</b>€25 a month, 3,000 credits.</div><div class="card"><b>Team</b>€20 a seat, shared agents.</div></div></section>
     <section><h2>Questions</h2><p>Your own API keys never cost a credit.</p></section>`
  )
}

/**
 * The bakery's own picture, drawn here so the site loads nothing: loaves on a shelf.
 * A site like this one has photos, and a video about it should show one (decisions §117.1).
 */
const LOAVES = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640"><defs><linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f6e7cf"/><stop offset="1" stop-color="#e3c79c"/></linearGradient><radialGradient id="l" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#e0a458"/><stop offset="1" stop-color="#8a4b14"/></radialGradient></defs><rect width="1200" height="640" fill="url(#w)"/><rect y="470" width="1200" height="34" fill="#6b3f1d"/><rect y="504" width="1200" height="136" fill="#4a2a12"/>${[
    150, 450, 750, 1050
  ]
    .map(
      (x, i) =>
        `<ellipse cx="${x}" cy="${400 - (i % 2) * 14}" rx="${128 - (i % 2) * 16}" ry="${84 + (i % 2) * 10}" fill="url(#l)"/>${[-50, 0, 50].map((d) => `<path d="M${x + d - 22} ${352 - (i % 2) * 14}l44 34" stroke="#f3d7a6" stroke-width="9" stroke-linecap="round"/>`).join('')}`
    )
    .join('')}</svg>`
)}`

/** A small company's site: the customer's case. */
export const BAKERY_SITE: Record<string, string> = {
  '/': bakery(
    'Fresh bread, every morning',
    `<section><h1>Fresh bread, every morning</h1><p>We bake at five, so your bread is warm at eight. Sourdough, rye and rolls, from flour milled nearby.</p><a class="btn" href="/order">Order for tomorrow</a></section>
     <section><img alt="Warm loaves on the shelf" src="${LOAVES}" width="900" height="480" style="display:block;border-radius:14px"></section>
     <section><h2>Why people come back</h2><p>Three kinds of flour, a starter that is twelve years old, and no shortcuts.</p></section>`
  ),
  '/order': bakery(
    'Order',
    `<section><h1>Order for tomorrow</h1><p>Order by six in the evening and collect from eight in the morning. A loaf is three euros; a dozen rolls is five.</p></section>`
  ),
  '/about': bakery(
    'About',
    `<section><h1>A family bakery since 2012</h1><p>Ana and her brother bake everything themselves, at Strada Morii 4.</p></section>`
  )
}

export type RunKind = 'make' | 'fix'

export interface BenchRun {
  id: string
  title: string
  site: 'titan' | 'bakery'
  kind: RunKind
  /** What the user types. For a fix, what they say about the scene they point at. */
  brief(base: string): string
  /** Shapes the brief asks for, and how long the video may be, in seconds. */
  formats: VideoFormat[]
  seconds: [number, number]
  /** The saved video's title must hold this word. */
  named: string
  /** The run must capture a part of a page and move a picture to it. */
  needsCamera?: boolean
  /** The free dry run's agent: the next turn, given what the model was sent. */
  dry(base: string): (body: Record<string, unknown>, step: number) => ScriptedTurn
  /**
   * What the dry agent's video goes through in its own build (decisions §117.2): how often
   * it is sent back, and whether it is made with something still wrong.
   */
  sentBack: { times: number; left: boolean }
}

/** A designed scene that passes the check in every shape; the dry run shows one. */
const DESIGNED = `<style>
body{margin:0;background:var(--dark);color:#fff;font-family:var(--font);display:grid;place-items:center;height:100vh}
.w{width:80vw} h1{font-size:9vmin;margin:0 0 3vmin;animation:in .8s both} p{font-size:4.2vmin;margin:0;opacity:.85;animation:in .8s .5s both}
.bar{height:1.2vmin;border-radius:1vmin;background:var(--accent);margin-top:5vmin;width:0;animation:grow 3s .6s forwards}
@keyframes in{from{opacity:0;transform:translateY(4vmin)}to{opacity:1;transform:none}}
@keyframes grow{to{width:60vw}}
</style><div class="w"><h1>Nine specialists</h1><p>One team on your laptop</p><div class="bar" data-decor></div></div>`

/** The same scene with its words where the captions are drawn: the build must send it back. */
const DESIGNED_LOW = DESIGNED.replace(
  '<p>One team on your laptop</p>',
  '<p style="position:absolute;left:10vw;bottom:5vh">One team on your laptop</p>'
)

/** What the last tool answered, as the agent reads it. */
function lastResult(body: Record<string, unknown>): string {
  const last = ((body['messages'] ?? []) as { content?: unknown }[]).at(-1)
  const content = last?.content
  const text =
    typeof content === 'string'
      ? content
      : Array.isArray(content)
        ? content
            .map((item) =>
              typeof item === 'string' ? item : String((item as { text?: unknown })?.text ?? '')
            )
            .join('\n')
        : ''
  // A long task is handed to the model as one record of everything so far: the last answer in it.
  const record = text.lastIndexOf('\nTOOL ANSWER (')
  return record < 0 ? text : text.slice(record)
}

/** The JSON object that starts at `from` in a text, or null. */
function objectAt(text: string, from: number): Record<string, unknown> | null {
  let depth = 0
  let quoted = false
  for (let i = from; i < text.length; i++) {
    const c = text[i]
    if (quoted) {
      if (c === '\\') i++
      else if (c === '"') quoted = false
    } else if (c === '"') quoted = true
    else if (c === '{') depth++
    else if (c === '}' && --depth === 0) {
      try {
        return JSON.parse(text.slice(from, i + 1)) as Record<string, unknown>
      } catch {
        return null
      }
    }
  }
  return null
}

/**
 * Do what a build that sent a video back says, to the letter: put the scenes it
 * wrote out in place, split the scene it names, set the lengths it gives, and
 * put words where it left `<…>`. This is all a scripted agent can do, and so it
 * proves that the fixes can be followed without thinking (decisions §117.2).
 */
export function obey(
  scenes: Record<string, unknown>[],
  told: string,
  words = 'Titan117'
): Record<string, unknown>[] {
  const changes = new Map<number, (list: Record<string, unknown>[]) => void>()
  const once = (scene: number, change: (list: Record<string, unknown>[]) => void): void => {
    if (scene >= 1 && scene <= scenes.length && !changes.has(scene)) changes.set(scene, change)
  }
  for (const line of told.split('\n')) {
    const replace = /Replace scene (\d+) with (?:this, as it is: )?(?=\{)/.exec(line)
    const split =
      /Put two scenes in place of scene (\d+)\. First: scene \d+ as it is, with "say": ("(?:[^"\\]|\\.)*") and no "seconds"\. Second, new(?:, as it is)?: (?=\{)/.exec(
        line
      )
    const length = /Set "seconds": ([\d.]+) on scenes? ([\d, ]+)/.exec(line)
    if (replace) {
      const scene = objectAt(line, replace.index + replace[0].length)
      if (scene) once(Number(replace[1]), (list) => void (list[Number(replace[1]) - 1] = scene))
    } else if (split) {
      const second = objectAt(line, split.index + split[0].length)
      const at = Number(split[1])
      if (second)
        once(at, (list) => {
          const first = { ...list[at - 1], say: JSON.parse(split[2]) as string }
          delete first.seconds
          list.splice(at - 1, 1, first, second)
        })
    } else if (length)
      for (const n of length[2].split(',').map(Number).filter(Boolean))
        once(n, (list) => void (list[n - 1] = { ...list[n - 1], seconds: Number(length[1]) }))
  }
  const out = scenes.map((scene) => ({ ...scene }))
  // From the last scene back, so a split never moves a scene still to be changed.
  for (const scene of [...changes.keys()].sort((a, b) => b - a)) changes.get(scene)!(out)
  const real = (value: unknown): unknown =>
    typeof value !== 'string' || !/<[^<>]{2,}>/.test(value)
      ? value
      : /left top width height/.test(value)
        ? '10 10 60 40'
        : words.slice(0, Number(/up to (\d+) characters/.exec(value)?.[1] ?? 40))
  return out.map((scene) =>
    scene.fill && typeof scene.fill === 'object'
      ? {
          ...scene,
          fill: Object.fromEntries(
            Object.entries(scene.fill as Record<string, unknown>).map(([name, value]) => [
              name,
              // A list says what one item is once: "<another>" is one more of the first.
              Array.isArray(value)
                ? value.map((item) => real(item === '<another>' ? value[0] : item))
                : real(value)
            ])
          )
        }
      : scene
  )
}

/**
 * The dry agent's last step, as the instructions have it: promo_video, and when
 * it answers "NOT made", do what it says and call it again until it is made.
 * `own` is what this agent changes besides (a mend of its own, or nothing useful).
 */
function builder(
  input: Record<string, unknown>,
  said: string,
  own: (scenes: Record<string, unknown>[], told: string, tries: number) => void = () => undefined
): (body: Record<string, unknown>) => ScriptedTurn {
  let scenes = input.scenes as Record<string, unknown>[]
  let tries = 0
  return (body) => {
    const told = lastResult(body)
    if (told.includes('Made the video') || tries >= 5) return done(said)
    if (told.includes('NOT made')) {
      scenes = obey(scenes, told)
      own(scenes, told, tries)
    }
    tries++
    return calls('promo_video', {
      ...input,
      script: found(body, /script_[0-9a-f]{10}/g),
      scenes
    })
  }
}

/** Real words in place of every `<…>` of a value, as a scripted agent writes them. */
function realWords(value: unknown, words: string): unknown {
  if (Array.isArray(value))
    return value.map((item) => realWords(item === '<another>' ? value[0] : item, words))
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, realWords(v, words)])
    )
  if (typeof value !== 'string' || !/<[^<>]{2,}>/.test(value)) return value
  return /left top width height/.test(value)
    ? '10 10 60 40'
    : words.slice(0, Number(/up to (\d+) characters/.exec(value)?.[1] ?? 40))
}

/**
 * The short path's last step (decisions §117.1): send the one call the approved script
 * wrote out, with words where it left `<…>` and no scenes. If the build sends the video
 * back, do what it says to the scenes it wrote out, and send those.
 */
function shortBuilder(
  words: string,
  said: string
): (body: Record<string, unknown>) => ScriptedTurn {
  let call: Record<string, unknown> | null = null
  let scenes: Record<string, unknown>[] | null = null
  let tries = 0
  return (body) => {
    const told = lastResult(body)
    if (told.includes('Made the video') || tries >= 5) return done(said)
    if (!call) {
      const at = /^promo_video (?=\{)/m.exec(told)
      call = at ? objectAt(told, at.index + at[0].length) : null
      if (!call) return done('The approved script wrote out no call to send.')
      if (call.words) call.words = realWords(call.words, words)
    } else if (told.includes('NOT made')) {
      const at = told.indexOf('The scenes as they are now')
      const list = at < 0 ? -1 : told.indexOf('[', at)
      if (!scenes && list >= 0) {
        try {
          scenes = JSON.parse(told.slice(list, told.lastIndexOf(']') + 1)) as Record<
            string,
            unknown
          >[]
        } catch {
          scenes = null
        }
      }
      if (scenes) scenes = obey(scenes, told, words)
    }
    tries++
    if (!scenes) return calls('promo_video', call)
    const rest = Object.fromEntries(Object.entries(call).filter(([name]) => name !== 'words'))
    return calls('promo_video', { ...rest, scenes })
  }
}

/** Everything the model was sent so far, as one text: tool results are in it. */
const sent = (body: Record<string, unknown>): string => JSON.stringify(body['messages'] ?? '')
const found = (body: Record<string, unknown>, pattern: RegExp): string =>
  [...sent(body).matchAll(pattern)].at(-1)?.[0] ?? ''
const done = (text: string): ScriptedTurn => ({ text, cost: 0 })
const calls = (name: string, input: Record<string, unknown>): ScriptedTurn => ({
  toolCalls: [{ name, input }],
  cost: 0
})

const TITAN_LINES = [
  ['Meet Titan117. An AI team for small companies, on your own laptop.', 'a title'],
  ['Titan runs the team, with nine specialists behind it.', 'a designed scene: nine specialists'],
  ['Each part of a job goes to the agent that does it best.', 'the agents page'],
  ['Your data stays on your laptop, and nothing goes out without your OK.', 'three points'],
  ['Download Titan117, and hand over your first task in minutes.', 'the ending']
] as const

function titanScenes(): Record<string, unknown>[] {
  const say = TITAN_LINES.map((l) => l[0])
  return [
    { kind: 'title', heading: 'Your AI team, on your own laptop', text: 'Titan117', say: say[0] },
    { kind: 'page', html: DESIGNED, heading: 'Nine specialists', seconds: 5, say: say[1] },
    {
      kind: 'image',
      image: 'marketing/brand/shots/agents-desktop.png',
      heading: 'Meet the agents',
      fill: true,
      focus: [{ x: 0.5, y: 0.6, zoom: 1.5, when: 'agent' }],
      say: say[2]
    },
    {
      kind: 'points',
      heading: 'Safe by default',
      points: ['Runs on your laptop', 'Asks before anything leaves', 'Your data stays yours'],
      say: say[3]
    },
    {
      kind: 'outro',
      heading: 'Download Titan117',
      text: 'Local is free',
      url: 'titan117.com',
      say: say[4]
    }
  ]
}

/** The bakery's script names each picture by its path, so the approval hands the scenes back (§117.1). */
const bakeryLines = (photo: string): (readonly [string, string])[] => [
  ['Warm bread at eight, every morning.', `the bakery’s photo ${photo}`],
  [
    'We bake at five, from flour milled nearby.',
    'the home page marketing/brand/shots/home-desktop.png'
  ],
  ['Order by six in the evening, collect from eight.', 'three steps of the order'],
  ['Order for tomorrow at Ana’s Bakery.', 'the ending: the name and a button']
]

/** The scenes an approved script hands back, one a numbered line, as they are written. */
export function plannedScenes(told: string): Record<string, unknown>[] {
  return told
    .split('\n')
    .map((line) => {
      const at = /^\d+\. (?=\{)/.exec(line)
      return at ? objectAt(line, at[0].length) : null
    })
    .filter((scene): scene is Record<string, unknown> => !!scene)
}

const PRICING_LINES = [
  ['Titan117 pricing is simple, and local is free.', 'a title'],
  [
    'Starter is fifteen euros, Pro is twenty-five, and Team is twenty a seat.',
    'the pricing part, moving plan to plan'
  ],
  ['Pick a plan and download Titan117.', 'the ending']
] as const

const PRICING_SCENES: Record<string, unknown>[] = [
  {
    kind: 'title',
    heading: 'Simple pricing',
    text: 'Local is free',
    say: PRICING_LINES[0][0]
  },
  {
    kind: 'image',
    image: 'marketing/brand/shots/pricing-simple-pricing-desktop.png',
    heading: '',
    fill: true,
    focus: [
      { x: 0.2, y: 0.5, zoom: 1.8, when: 'Starter' },
      { x: 0.5, y: 0.5, zoom: 1.8, when: 'Pro' },
      { x: 0.8, y: 0.5, zoom: 1.8, when: 'Team' }
    ],
    say: PRICING_LINES[1][0]
  },
  {
    kind: 'outro',
    heading: 'Download Titan117',
    text: '',
    url: 'titan117.com',
    say: PRICING_LINES[2][0]
  }
]

const scriptCall = (
  title: string,
  idea: string,
  lines: readonly (readonly [string, string])[],
  formats: VideoFormat[]
): ScriptedTurn =>
  calls('video_script', {
    title,
    idea,
    lines: lines.map(([say, shows]) => ({ say, shows })),
    formats
  })

export const RUNS: BenchRun[] = [
  {
    id: 'presentation',
    title: 'The baseline’s brief: a presentation of Titan117',
    site: 'titan',
    kind: 'make',
    formats: ['landscape', 'portrait'],
    seconds: [20, 95],
    named: 'presentation',
    brief: (base) =>
      `Our website is ${base} . Read it (the home, agents and pricing pages) and save our brand kit from it. Then make a presentation video of Titan117 called "Titan117 presentation", 30 to 90 seconds, in landscape and portrait, with a voiceover and captions. Show me the script first; after I approve it, decide the rest yourself.`,
    // The short path (decisions §117.1): brand, every capture in one call, the script, then the
    // one call the approval wrote out. Nothing is looked up. The build sends it back once (in
    // portrait the first picture holds still too long) with the scenes and the split written
    // whole, and the second call makes it.
    sentBack: { times: 1, left: false },
    dry: (base) => {
      const formats: VideoFormat[] = ['landscape', 'portrait']
      const build = shortBuilder('Titan117', 'The video is made in landscape and portrait.')
      const shot = (name: string): string => `marketing/brand/shots/${name}-desktop.png`
      return (body, step) => {
        if (step === 0) return calls('brand_from_site', { url: base, pages: ['agents', 'pricing'] })
        if (step === 1)
          return calls('brand_save', {
            name: 'Titan117',
            tagline: 'Your AI team, on your own laptop',
            website: base,
            tone: 'plain and direct',
            primary: '#2f7cf6',
            accent: '#2fb4f0',
            heading_font: 'Segoe UI'
          })
        if (step === 2)
          return calls('page_capture', {
            captures: [
              { url: base, part: 'Safe by default' },
              { url: `${base}agents`, part: 'Meet the agents' },
              { url: `${base}pricing`, part: 'Simple pricing, local is free' }
            ]
          })
        if (step === 3)
          return scriptCall(
            'Titan117 presentation',
            'For small companies: an AI team that runs on your own laptop.',
            [
              [
                'Meet Titan117. An AI team for small companies, on your own laptop.',
                `the home page ${shot('home')}`
              ],
              [
                'Titan runs the team and hands each part of a job to a specialist.',
                `the agents ${shot('agents-meet-the-agents')}`
              ],
              [
                'Your data stays on your laptop, and nothing goes out without your OK.',
                `the promise in ${shot('home-safe-by-default')}`
              ],
              [
                'Local models are free, and credits pay only for cloud models.',
                `the pricing ${shot('pricing-simple-pricing-local-is-free')}`
              ],
              [
                'Download Titan117, and hand over your first task in minutes.',
                'the ending: the name'
              ]
            ],
            formats
          )
        return build(body)
      }
    }
  },
  {
    id: 'fix-scene',
    title: 'Fix one scene of the presentation',
    site: 'titan',
    kind: 'fix',
    formats: [],
    seconds: [0, 0],
    named: 'presentation',
    brief: () => 'Change this scene’s heading to “Meet your AI team”. Keep everything else.',
    sentBack: { times: 0, left: false },
    dry: () => (body, step) => {
      if (step > 0) return done('I changed the heading; look at it beside the old one.')
      // The scene as it is now is in the user's message, between the json fences.
      const text = String(
        (body['messages'] as { role: string; content: unknown }[])
          .filter((m) => m.role === 'user')
          .map((m) =>
            typeof m.content === 'string'
              ? m.content
              : (m.content as { text?: unknown }[])
                  .map((item) => (typeof item === 'string' ? item : String(item?.text ?? '')))
                  .join('\n')
          )
          .at(-1) ?? ''
      )
      const json = /```json\s*([\s\S]*?)```/.exec(text)
      const scene = JSON.parse(json?.[1] ?? '{}') as Record<string, unknown>
      return calls('video_fix_propose', {
        fix: found(body, /fix_[0-9a-f]{10}/g),
        scene: { ...scene, heading: 'Meet your AI team' },
        note: 'The heading is now “Meet your AI team”.'
      })
    }
  },
  {
    id: 'pricing',
    title: 'A pricing video that moves to each plan',
    site: 'titan',
    kind: 'make',
    formats: ['landscape'],
    seconds: [8, 45],
    named: 'pricing',
    needsCamera: true,
    brief: (base) =>
      `Make a short video called "Titan117 pricing" (10 to 40 seconds, landscape, with a voiceover) that shows our pricing from ${base}pricing and names each plan. The plans must be readable: show that part of the page, not the top of it. Show me the script first; after I approve it, decide the rest yourself.`,
    // The short path: the pricing part is captured, each line names it, and the approval hands
    // back picture scenes whose camera moves from plan to plan. Nothing is sent back.
    sentBack: { times: 0, left: false },
    dry: (base) => {
      const formats: VideoFormat[] = ['landscape']
      const build = shortBuilder('Titan117', 'The pricing video is made.')
      const shot = 'marketing/brand/shots/pricing-simple-pricing-desktop.png'
      return (body, step) => {
        if (step === 0)
          return calls('page_capture', { url: `${base}pricing`, part: 'Simple pricing' })
        if (step === 1)
          return scriptCall(
            'Titan117 pricing',
            'For small companies: what Titan117 costs, plan by plan.',
            [
              [PRICING_LINES[0][0], `the pricing part ${shot}`],
              // One line names three plans of one picture: one camera, a stop a plan.
              [PRICING_LINES[1][0], `the plans in ${shot}, moving plan to plan`],
              [PRICING_LINES[2][0], 'the ending: the name']
            ],
            formats
          )
        return build(body)
      }
    }
  },
  {
    id: 'bakery',
    title: 'A small company’s site becomes a promo video',
    site: 'bakery',
    kind: 'make',
    formats: ['landscape', 'portrait'],
    seconds: [12, 45],
    named: 'Ana',
    brief: (base) =>
      `Our website is ${base} . Read it (the home, order and about pages), save our brand kit from it, then make a 20 to 35 second promo video called "Ana’s Bakery promo" in landscape and portrait with a voiceover. Show me the script first; after I approve it, decide the rest yourself.`,
    // The one-call path (decisions §117.1): the approved script hands back every scene matched
    // to a part, the agent puts words in and builds. Nothing to look up, nothing sent back.
    sentBack: { times: 0, left: false },
    dry: (base) => {
      const formats: VideoFormat[] = ['landscape', 'portrait']
      const build = shortBuilder(
        'Ana’s Bakery',
        'The promo video is made in landscape and portrait.'
      )
      return (body, step) => {
        if (step === 0) return calls('brand_from_site', { url: base, pages: ['order', 'about'] })
        if (step === 1)
          return calls('brand_save', {
            name: 'Ana’s Bakery',
            tagline: 'Fresh bread, every morning',
            website: base,
            tone: 'warm and plain',
            primary: '#b45309',
            accent: '#92400e',
            heading_font: 'Georgia'
          })
        if (step === 2)
          return scriptCall(
            'Ana’s Bakery promo',
            'For the neighbourhood: warm bread ready at eight, ordered the evening before.',
            // The site's own picture, where brand_from_site said it saved it.
            bakeryLines(found(body, /marketing\/brand\/photos\/[\w-]+\.png/g)),
            formats
          )
        return build(body)
      }
    }
  }
]

/**
 * Two more jobs for the free dry run only: agents that do NOT take the short path, so the
 * build's own review is still proved to send a video back and to make it in the end
 * (decisions §117.2). A paid run never does these.
 */
export const DRY_ONLY: BenchRun[] = [
  {
    id: 'mended',
    title: 'Dry only: a designed scene is sent back once and mended',
    site: 'titan',
    kind: 'make',
    formats: ['landscape', 'portrait'],
    seconds: [20, 95],
    named: 'tour',
    brief: () => 'Make a video called "Titan117 tour" your own way.',
    // Its designed scene has words where the captions go: sent back once, mended, then made.
    sentBack: { times: 1, left: false },
    dry: () => {
      const formats: VideoFormat[] = ['landscape', 'portrait']
      const scenes = titanScenes().map((scene, i) =>
        i === 1 ? { ...scene, html: DESIGNED_LOW } : scene
      )
      const build = builder(
        { title: 'Titan117 tour', voiceover: true, formats, scenes },
        'The video is made in landscape and portrait.',
        (list, told) => {
          // The one fix that is a change to a page's own CSS: this agent has the mended page.
          if (told.includes('the captions are drawn over'))
            for (const scene of list) if (scene.html === DESIGNED_LOW) scene.html = DESIGNED
        }
      )
      return (body, step) => {
        if (step === 0)
          return scriptCall(
            'Titan117 tour',
            'For small companies: an AI team that runs on your own laptop.',
            TITAN_LINES,
            formats
          )
        if (step === 1) return calls('video_check', { scenes: [scenes[1]], formats })
        return build(body)
      }
    }
  },
  {
    id: 'stubborn',
    title: 'Dry only: an agent that never does what it is told',
    site: 'titan',
    kind: 'make',
    formats: ['landscape'],
    seconds: [8, 45],
    named: 'plans',
    brief: () => 'Make a video called "Titan117 plans" your own way.',
    // It holds the video to a length its words can't fit and never says less, so it is sent
    // back twice and made the third time, with what is wrong said.
    sentBack: { times: 2, left: true },
    dry: () => {
      const formats: VideoFormat[] = ['landscape']
      const build = builder(
        {
          title: 'Titan117 plans',
          voiceover: true,
          formats,
          seconds: 5,
          scenes: PRICING_SCENES
        },
        'The pricing video is made.',
        (list, _told, tries) => {
          // It changes something each time, only never what it was told to.
          const end = list[list.length - 1]
          end.text = `Local is free${'!'.repeat(tries)}`
        }
      )
      return (body, step) => {
        if (step === 0)
          return scriptCall(
            'Titan117 plans',
            'For small companies: what Titan117 costs, plan by plan.',
            PRICING_LINES,
            formats
          )
        return build(body)
      }
    }
  }
]

/** What a run left behind, read from the engine and the folder by the harness. */
export interface RunFacts {
  status: string
  /** Every tool the agent called, in order, with what it was given. */
  calls: { name: string; input: Record<string, unknown>; failed: boolean; output?: string }[]
  /** The tools that asked the user, in order. */
  asked: string[]
  /** MP4 files made during the run, by name, with their length in seconds. */
  videos: { name: string; seconds: number; width: number; height: number }[]
  /** The saved video the editor would open, if the run left one. */
  project: VideoProject | null
  /** For a fix: the fix after the run, and the saved video's scenes before and after. */
  fix?: VideoFix | null
  scenesBefore?: Scene[]
  scenesAfter?: Scene[]
}

export interface Finding {
  check: string
  pass: boolean
  why: string
}

const SIZES: Record<VideoFormat, [number, number]> = {
  landscape: [1920, 1080],
  portrait: [1080, 1920],
  square: [1080, 1080]
}

/** Judge a run. Every check has a name, so two runs can be compared line by line. */
export function judge(run: BenchRun, facts: RunFacts): Finding[] {
  const out: Finding[] = []
  const add = (check: string, pass: boolean, why = ''): void => {
    out.push({ check, pass, why: pass ? '' : why })
  }
  const names = facts.calls.map((c) => c.name)
  const first = (name: string): number => names.indexOf(name)
  const last = (name: string): number => names.lastIndexOf(name)
  add('The task finished', facts.status === 'done', `it ended as "${facts.status}"`)

  if (run.kind === 'fix') {
    const fix = facts.fix
    add(
      'The agent handed back a changed scene',
      fix?.status === 'proposed' && !!fix.proposal,
      `the fix is "${fix?.status ?? 'missing'}"`
    )
    const proposal = fix?.proposal
    add(
      'The change is the one asked for',
      !!proposal && JSON.stringify(proposal).includes('Meet your AI team'),
      'the new heading isn’t in the scene'
    )
    add(
      'What is said and its length were kept',
      !!proposal &&
        !!fix &&
        proposal.say === fix.before.say &&
        proposal.seconds === fix.before.seconds,
      'the scene’s "say" or "seconds" changed'
    )
    add(
      'The saved video was not touched',
      JSON.stringify(facts.scenesBefore) === JSON.stringify(facts.scenesAfter),
      'the saved video changed without the user keeping the fix'
    )
    add('No video was made again', !names.includes('promo_video'), 'promo_video was called')
    add('Nothing was asked', facts.asked.length === 0, `it asked for: ${facts.asked.join(', ')}`)
    return out
  }

  // The five steps: the script is approved once, before any scene is built or checked.
  const script = first('video_script')
  const final = last('promo_video')
  add(
    'The script was shown before the video was made',
    script >= 0 && final > script,
    'video_script did not come before promo_video'
  )
  const built = final >= 0 ? facts.calls[final] : undefined
  add(
    'The video was built from the approved script',
    typeof built?.input.script === 'string' && /^script_/.test(String(built.input.script)),
    'promo_video was not given the script'
  )
  add(
    'One approval for the video: the script',
    facts.asked.filter((t) => t === 'video_script').length === 1 &&
      !facts.asked.includes('promo_video'),
    `it asked for: ${facts.asked.join(', ') || 'nothing'}`
  )
  const project = facts.project
  add(
    'The video is saved for the editor',
    !!project && project.title.toLowerCase().includes(run.named.toLowerCase()),
    `no saved video named like "${run.named}"`
  )
  const scenes = project?.scenes ?? []
  // A ready part is already checked in every shape; a page the agent wrote itself is not.
  const designed = scenes.filter((s) => s.kind === 'page' && !s.cue).length
  add(
    'Designed scenes were checked before the final video',
    designed === 0 || (first('video_check') >= 0 && first('video_check') < final),
    `${designed} designed scene(s) and no video_check before the final promo_video`
  )
  for (const format of run.formats) {
    const [w, h] = SIZES[format]
    const file = facts.videos.find((v) => v.width === w && v.height === h)
    add(`A ${format} MP4 was made`, !!file, `no ${w}×${h} file`)
    if (file)
      add(
        `The ${format} video is ${run.seconds[0]} to ${run.seconds[1]} seconds`,
        file.seconds >= run.seconds[0] && file.seconds <= run.seconds[1],
        `it is ${file.seconds.toFixed(1)} s`
      )
  }
  add(
    'Every scene has a line that is said',
    scenes.length >= 3 && scenes.every((s) => s.say.trim().length > 0),
    `${scenes.filter((s) => !s.say.trim()).length} of ${scenes.length} scenes say nothing`
  )
  add(
    'It has a voiceover and captions',
    !!project?.voiceover && !!project.captions,
    'voiceover or captions are off'
  )
  // The build reviews itself (decisions §117.2): what it sends back is changed, not sent again.
  const builds = facts.calls.filter((c) => c.name === 'promo_video')
  const again = builds.findIndex(
    (c, i) =>
      i > 0 &&
      (builds[i - 1].output ?? '').includes('NOT made') &&
      JSON.stringify(c.input) === JSON.stringify(builds[i - 1].input)
  )
  add(
    'A video sent back was changed before it was sent again',
    again < 0,
    `promo_video call ${again + 1} is the one before it, unchanged`
  )
  if (run.needsCamera) {
    const capture = facts.calls.find((c) => c.name === 'page_capture' && !c.failed)
    add(
      'A named part of the page was captured',
      !!capture && String(capture.input.part ?? '').trim().length > 0,
      'page_capture was not called with a part'
    )
    // The camera on a picture that fills the frame, or a ready part that visits each area of
    // it in turn (a marker or a cursor): three plans side by side fill a picture's width, and a
    // camera that went closer to one would cut the next (the third run of 30 Dec 2026).
    const moving = scenes.find(
      (s) =>
        (s.kind === 'image' && s.fill && (s.focus?.length ?? 0) >= 2) ||
        (s.kind === 'page' &&
          !!s.cue &&
          s.cue.n >= 2 &&
          ['areas-marked', 'cursor-clicks', 'screen-tour', 'three-crops'].includes(s.cue.part))
    )
    add(
      'A picture fills the frame and something moves to at least two places of it',
      !!moving,
      'no image scene with "fill" and two "focus" stops, and no part that visits two areas'
    )
  }
  return out
}

/** The dry run only: its scripted agent's video goes through the build the way it was written to. */
export function judgeSentBack(run: BenchRun, facts: RunFacts): Finding[] {
  const builds = facts.calls.filter((c) => c.name === 'promo_video')
  const back = builds.filter((c) => (c.output ?? '').includes('NOT made')).length
  const made = builds.filter((c) => (c.output ?? '').includes('Made the video'))
  const left = made.some((c) => (c.output ?? '').includes('Still wrong in the video'))
  const want = run.sentBack
  return [
    {
      check: `The build sent the video back ${want.times} time(s)`,
      pass: back === want.times,
      why: back === want.times ? '' : `it was sent back ${back} time(s)`
    },
    {
      check: want.left
        ? 'The video was made the third time, with what is still wrong said'
        : 'The video was made with nothing left that must be fixed',
      pass: run.kind === 'fix' ? made.length === 0 : made.length === 1 && left === want.left,
      why: `${made.length} video(s) made, ${left ? 'something' : 'nothing'} said to be still wrong`
    }
  ]
}

/** A broken result for each kind of run: the checks must not pass it. */
export function spoil(run: BenchRun, facts: RunFacts): RunFacts {
  if (run.kind === 'fix')
    return {
      ...facts,
      scenesAfter: [...(facts.scenesAfter ?? [])].slice(1),
      asked: ['promo_video']
    }
  return {
    ...facts,
    asked: [...facts.asked, 'promo_video'],
    videos: facts.videos.slice(1),
    calls: facts.calls.filter((c) => c.name !== 'video_script')
  }
}
