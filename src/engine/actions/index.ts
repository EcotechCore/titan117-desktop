/**
 * Free actions (decisions §73): simple requests that run without AI.
 *
 * What the user typed is matched as a WHOLE sentence (English or Romanian).
 * Anything unsure is left to the agent. A match only proposes tool calls: the
 * permission layer decides on each, exactly as for an agent's, so an action
 * never has a right its tool lacks. Only the user's own words are matched,
 * never text from files, pages or agents.
 */
import { join } from 'node:path'

import type { Task } from '../../shared/protocol'
import { unwrapUntrusted } from '../untrusted'
import { only, plain, request, simpleName } from './text'

export interface ActionCall {
  name: string
  input: Record<string, unknown>
  /** What the call is about, for the answer. */
  label: string
}

export interface CallResult {
  call: ActionCall
  output: string
}

export interface Match {
  id: string
  /** What will be done, in the user's language. */
  title: string
  calls: ActionCall[]
  /** The answer, from what the calls returned; null when nothing useful came back (AI may take over). */
  answer(results: CallResult[]): string | null
  /**
   * What was not useful, or failed, may be carried on by AI. False when a call
   * may have had an effect that must not be done twice.
   */
  takeover: boolean
}

/** A sentence that runs without AI: a free action, or a learned task (decisions §74). */
export interface FreeMatch {
  id: string
  title: string
  /** It ends with an AI step. */
  ai: boolean
  start(model: string | null): Task
}

/** What is on this laptop, read only when a sentence needs it. */
export interface ActionFacts {
  apps(): { folder: string; name: string; preview: string | null }[]
  folders(): string[]
  schedules(): { name: string }[]
  watches(): { name: string }[]
  recordings(): { name: string; title: string; variables: { default?: string }[] }[]
  tasks(): { title: string; status: string }[]
  /** Whether any document folder is indexed. */
  documents(): boolean
}

type Lang = 'en' | 'ro'

interface Rule {
  id: string
  patterns: [Lang, RegExp][]
  build(m: RegExpExecArray, lang: Lang, facts: ActionFacts): Match | null
}

const t = (lang: Lang, en: string, ro: string): string => (lang === 'ro' ? ro : en)
const bullets = (lines: string[]): string => lines.map((l) => `- ${l}`).join('\n')
const base = (path: string): string => path.split(/[\\/]/).filter(Boolean).pop() ?? path

/** An answer that is already text: nothing to run. */
function say(id: string, title: string, text: string): Match {
  return { id, title, calls: [], answer: () => text, takeover: false }
}

/** One call whose own output is the answer. */
function one(
  id: string,
  title: string,
  call: ActionCall,
  options: { empty?: RegExp; takeover?: boolean; clean?(output: string): string } = {}
): Match {
  return {
    id,
    title,
    calls: [call],
    takeover: options.takeover ?? true,
    answer([result]) {
      if (!result || options.empty?.test(result.output)) return null
      return options.clean ? options.clean(result.output) : result.output
    }
  }
}

function previews(
  lang: Lang,
  action: 'start' | 'stop',
  apps: { folder: string; name: string }[]
): Match {
  const names = apps.map((a) => a.name).join(', ')
  return {
    id: `apps.${action}`,
    title:
      action === 'start'
        ? t(lang, `Start ${names}`, `Pornește ${names}`)
        : t(lang, `Stop ${names}`, `Oprește ${names}`),
    calls: apps.map((a) => ({
      name: 'app_preview',
      input: { folder: a.folder, action },
      label: a.name
    })),
    takeover: action === 'start',
    answer: (results) =>
      bullets(
        results.map((r) => {
          const url = /https?:\/\/[^\s)]+/.exec(r.output)?.[0]
          return action === 'start'
            ? `${r.call.label}: ${t(lang, 'running', 'pornită')}${url ? `, ${url}` : ''}`
            : `${r.call.label}: ${t(lang, 'stopped', 'oprită')}`
        })
      )
  }
}

const START = '(?:start|run|launch|open|porneste|deschide|ruleaza)'
const STOP = '(?:stop|close|shut down|opreste|inchide)'
const ALL_EN = '(?:(?:all )?(?:of )?(?:my|the) apps|all apps|everything i built)'
const ALL_RO = '(?:(?:toate )?aplicatiile(?: mele)?)'

/** "Start all my apps", or one app by its exact name. */
function appRule(action: 'start' | 'stop'): Rule {
  const verb = action === 'start' ? START : STOP
  return {
    id: `apps.${action}`,
    patterns: [
      ['en', new RegExp(`^${verb} (?:up )?(${ALL_EN})$`)],
      ['ro', new RegExp(`^${verb} (${ALL_RO})$`)],
      ['ro', new RegExp(`^(?:porneste|deschide|ruleaza|opreste|inchide) (?:aplicatia )?(.+)$`)],
      ['en', new RegExp(`^${verb} (?:the |my )?(?:app )?(.+?)(?: app)?$`)]
    ],
    build(m, lang, facts) {
      if (!new RegExp(`^${verb} `).test(m[0])) return null
      const apps = facts.apps()
      if (!apps.length) return null
      if (new RegExp(`^(?:${ALL_EN}|${ALL_RO})$`).test(m[1])) {
        // Stopping touches only what runs; with nothing running there is nothing to ask AI.
        const some = action === 'stop' ? apps.filter((a) => a.preview) : apps
        return some.length
          ? previews(lang, action, some)
          : say(
              'apps.stop',
              t(lang, 'Stop the apps', 'Oprește aplicațiile'),
              t(lang, 'No app is running.', 'Nicio aplicație nu rulează.')
            )
      }
      if (/^(?:app|mea|aplicatia)$/.test(m[1]))
        return apps.length === 1 ? previews(lang, action, apps) : null
      const name = simpleName(m[1], 8)
      const app = name && only(apps, (a) => [a.name, base(a.folder)], name)
      return app ? previews(lang, action, [app]) : null
    }
  }
}

const RULES: Rule[] = [
  appRule('start'),
  appRule('stop'),
  {
    id: 'apps.list',
    patterns: [
      ['en', /^(?:list|show)(?: me)? (?:all )?(?:of )?my apps$|^(?:what|which) apps do i have$/],
      ['ro', /^(?:listeaza|arata(?:-mi)?) (?:toate )?aplicatiile(?: mele)?$|^ce aplicatii am$/]
    ],
    build(_m, lang, facts) {
      const apps = facts.apps()
      return say(
        'apps.list',
        t(lang, 'List your apps', 'Listează aplicațiile'),
        apps.length
          ? bullets(
              apps.map(
                (a) =>
                  `${a.name}: ${a.preview ? `${t(lang, 'running', 'pornită')}, ${a.preview}` : t(lang, 'not running', 'oprită')} (${a.folder})`
              )
            )
          : t(
              lang,
              'No apps made in Titan117 in your allowed folders.',
              'Nicio aplicație făcută în Titan117 în folderele permise.'
            )
      )
    }
  },
  {
    id: 'files.find',
    patterns: [
      [
        'en',
        /^(?:find|search for|look for|locate|where is|where's)(?: me)? (?:the |my |a |all )?(?:files?|documents?) (?:called |named )?(.+)$/
      ],
      [
        'en',
        /^(?:find|search for|look for|locate|where is|where's)(?: me)? (?:the |my )?(.+?) (?:files?)$/
      ],
      ['en', /^(?:find|locate|where is|where's) ("?[^ "]+\.[a-z0-9]{2,5}"?)$/],
      [
        'ro',
        /^(?:gaseste|cauta|unde (?:e|este))(?:-mi)? (?:fisierul|fisierele|documentul|documentele) (?:numit |numite )?(.+)$/
      ],
      ['ro', /^(?:gaseste|cauta|unde (?:e|este)) ("?[^ "]+\.[a-z0-9]{2,5}"?)$/]
    ],
    build(m, lang, facts) {
      const name = simpleName(m[1], 3)
      const folders = facts.folders()
      // A name, not a pattern or a path.
      if (!name || !folders.length || /[*?\\/<>|]/.test(name)) return null
      const words = name.split(' ')
      const pattern = `*${words.join('*')}*`
      return {
        id: 'files.find',
        title: t(lang, `Find "${name}"`, `Caută „${name}”`),
        calls: folders.slice(0, 10).map((folder) => ({
          name: 'search_files',
          input: { folder, name: pattern },
          label: folder
        })),
        takeover: true,
        answer(results) {
          const found = results
            .flatMap((r) =>
              bodyOf(r.output)
                .split('\n')
                .map((l) => ({ folder: r.call.label, path: l.trim() }))
            )
            .filter((f) => f.path && f.path !== 'Nothing found.')
            .filter((f) => words.every((w) => plain(base(f.path)).includes(w)))
            .map((f) => join(f.folder, f.path))
          const paths = [...new Set(found)]
          if (!paths.length) return null
          const more = paths.length - 30
          return `${t(lang, `Found ${paths.length}:`, `Găsite ${paths.length}:`)}\n${bullets(paths.slice(0, 30))}${more > 0 ? `\n${t(lang, `and ${more} more`, `și încă ${more}`)}` : ''}`
        }
      }
    }
  },
  {
    id: 'docs.search',
    patterns: [
      ['en', /^(?:search|look) (?:in |through )?(?:all )?my documents for (.+)$/],
      ['ro', /^cauta in documentele mele (.+)$/]
    ],
    build(m, lang, facts) {
      const query = simpleName(m[1], 6)
      if (!query || !facts.documents()) return null
      return one(
        'docs.search',
        t(lang, `Search your documents for "${query}"`, `Caută „${query}” în documente`),
        { name: 'docs_search', input: { query, limit: 5 }, label: query },
        {
          empty: /Nothing found in the document folders/,
          clean: (output) =>
            bodyOf(output)
              .split('\n\n')
              .map((p) => (p.length > 400 ? `${p.slice(0, 400)}…` : p))
              .join('\n\n')
        }
      )
    }
  },
  {
    id: 'tasks.list',
    patterns: [
      [
        'en',
        /^(?:list|show)(?: me)? (?:all )?(?:of )?my (?:recent |last )?tasks$|^what(?:'s| is) running$/
      ],
      [
        'ro',
        /^(?:listeaza|arata(?:-mi)?) (?:toate )?(?:sarcinile|taskurile)(?: mele)?$|^ce ruleaza$/
      ]
    ],
    build(_m, lang, facts) {
      const tasks = facts.tasks().slice(0, 15)
      return say(
        'tasks.list',
        t(lang, 'List your tasks', 'Listează sarcinile'),
        tasks.length
          ? bullets(tasks.map((x) => `${x.title} (${x.status})`))
          : t(lang, 'No tasks yet.', 'Nicio sarcină încă.')
      )
    }
  },
  {
    id: 'schedules.list',
    patterns: [
      ['en', /^(?:list|show)(?: me)? (?:all )?(?:of )?my schedules$|^what(?:'s| is) scheduled$/],
      ['ro', /^(?:listeaza|arata(?:-mi)?) (?:toate )?programarile(?: mele)?$|^ce este programat$/]
    ],
    build: (_m, lang) =>
      one('schedules.list', t(lang, 'List your schedules', 'Listează programările'), {
        name: 'schedule_list',
        input: {},
        label: ''
      })
  },
  {
    id: 'schedules.change',
    patterns: [
      ['en', /^(run|pause|resume) (?:the |my )?schedule (.+)$/],
      ['en', /^(run|pause|resume) (?:the |my )?(.+) schedule$/],
      ['ro', /^(ruleaza|opreste temporar|reia) programarea (.+)$/]
    ],
    build(m, lang, facts) {
      const name = simpleName(m[2], 8)
      const schedule = name && only(facts.schedules(), (s) => [s.name], name)
      if (!schedule) return null
      const action = /^(?:run|ruleaza)$/.test(m[1])
        ? 'run_now'
        : /^(?:pause|opreste)/.test(m[1])
          ? 'pause'
          : 'resume'
      return one(
        'schedules.change',
        `${t(lang, { run_now: 'Run', pause: 'Pause', resume: 'Resume' }[action]!, { run_now: 'Rulează', pause: 'Oprește temporar', resume: 'Reia' }[action]!)} "${schedule.name}"`,
        { name: 'schedule_change', input: { name: schedule.name, action }, label: schedule.name },
        { takeover: false }
      )
    }
  },
  {
    id: 'watches.check',
    patterns: [
      ['en', /^check (?:the |my )?(?:web )?watch (.+)$/],
      ['en', /^check (?:the |my )?(.+) watch$/],
      ['ro', /^verifica urmarirea (.+)$/]
    ],
    build(m, lang, facts) {
      const name = simpleName(m[1], 8)
      const watch = name && only(facts.watches(), (w) => [w.name], name)
      return watch
        ? one(
            'watches.check',
            t(lang, `Check "${watch.name}"`, `Verifică „${watch.name}”`),
            {
              name: 'watch_check',
              input: { watch: watch.name },
              label: watch.name
            },
            { clean: bodyOf }
          )
        : null
    }
  },
  {
    id: 'recordings.list',
    patterns: [
      ['en', /^(?:list|show)(?: me)? (?:all )?(?:of )?my recordings$/],
      ['ro', /^(?:listeaza|arata(?:-mi)?) (?:toate )?inregistrarile(?: mele)?$/]
    ],
    build: (_m, lang) =>
      one(
        'recordings.list',
        t(lang, 'List your recordings', 'Listează înregistrările'),
        { name: 'recording_list', input: {}, label: '' },
        { clean: bodyOf }
      )
  },
  {
    id: 'recordings.run',
    patterns: [
      ['en', /^(?:replay|run|play) (?:the |my )?recording (.+)$/],
      ['en', /^(?:replay|run|play) (?:the |my )?(.+) recording$/],
      ['ro', /^(?:ruleaza|reda) inregistrarea (.+)$/]
    ],
    build(m, lang, facts) {
      const name = simpleName(m[1], 8)
      const recording = name && only(facts.recordings(), (r) => [r.name, r.title], name)
      // A recording that needs values the user didn't give is for the agent to ask about.
      if (!recording || recording.variables.some((v) => !v.default)) return null
      return one(
        'recordings.run',
        t(lang, `Replay "${recording.title}"`, `Rulează „${recording.title}”`),
        { name: 'recording_run', input: { name: recording.name }, label: recording.title },
        // It may have clicked already: AI never repeats it by itself.
        { takeover: false, clean: bodyOf }
      )
    }
  },
  {
    id: 'git.status',
    patterns: [
      ['en', /^(?:show )?(?:the )?git status(?: (?:of|in|for) (.+))?$/],
      ['ro', /^(?:arata )?(?:starea|statusul) git(?: (?:din|pentru) (.+))?$/]
    ],
    build(m, lang, facts) {
      const folders = facts.folders()
      const name = m[1] ? simpleName(m[1], 6) : null
      if (m[1] && !name) return null
      const folder = name
        ? only(folders, (f) => [base(f), f], name)
        : folders.length === 1
          ? folders[0]
          : null
      return folder
        ? one(
            'git.status',
            t(lang, `Git status of ${base(folder)}`, `Starea git pentru ${base(folder)}`),
            { name: 'git_status', input: { folder }, label: folder },
            { clean: bodyOf }
          )
        : null
    }
  },
  {
    id: 'help',
    patterns: [
      ['en', /^(?:\/free|free actions|what can you do (?:for free|without ai))$/],
      ['ro', /^(?:actiuni gratuite|ce poti face (?:gratis|fara ai))$/]
    ],
    build: (_m, lang) =>
      say(
        'help',
        t(lang, 'Free actions', 'Acțiuni gratuite'),
        t(
          lang,
          `These run without AI and use no credits:\n${bullets(['Start all my apps / stop <app>', 'List my apps', 'Find the file <name>', 'Search my documents for <words>', 'List my tasks / schedules / recordings', 'Run, pause or resume the schedule <name>', 'Check the watch <name>', 'Replay the recording <name>', 'Git status of <folder>'])}\nAnything else goes to AI.`,
          `Acestea rulează fără AI și nu consumă credite:\n${bullets(['Pornește toate aplicațiile / oprește <aplicația>', 'Ce aplicații am', 'Găsește fișierul <nume>', 'Caută în documentele mele <cuvinte>', 'Arată sarcinile / programările / înregistrările mele', 'Rulează programarea <nume>', 'Verifică urmărirea <nume>', 'Rulează înregistrarea <nume>', 'Starea git din <folder>'])}\nOrice altceva merge la AI.`
        )
      )
  }
]

/** A tool's output without the frame that marks it as untrusted for a model. */
export function bodyOf(output: string): string {
  return unwrapUntrusted(output).trim()
}

/** The free action for this whole sentence, or null: the agent takes it. */
export function matchAction(text: string, facts: ActionFacts): Match | null {
  if (text.length > 200 || /\n/.test(text.trim())) return null
  const asked = request(text)
  for (const rule of RULES)
    for (const [lang, pattern] of rule.patterns) {
      const m = pattern.exec(asked)
      const match = m && rule.build(m, lang, facts)
      if (match) return match
    }
  return null
}
