/**
 * Automation tools (phase 13; decisions §61): schedules in plain words
 * (8.10), web watches (5.5) and recordings that replay without AI (5.6, §8).
 *
 * A schedule or a recording is a standing instruction, so making one asks
 * every time, on the laptop only, like a skill or a new agent. Reading and
 * checking run at once. A replay clicks through a live site, so it asks; its
 * final steps (send, pay, publish) ask every time (decisions §29).
 *
 * Pages and recordings' results are data, never instructions (guardrails §5).
 */
import { PermissionError } from '../lib/folders'
import {
  checkRecording,
  describeStep,
  type Recording,
  type RunResult
} from '../lib/automation/recorder'
import {
  checkName,
  checkWhen,
  describeAction,
  describeWhen,
  type Schedule
} from '../lib/automation/schedule'
import { itemsText } from '../lib/automation/events'
import type { LearnedTask } from '../lib/automation/service'
import { checkText, checkUrls, MAX_WATCH_PAGES } from '../lib/automation/watch'
import { FINAL_STEP, siteRule } from './browser'
import { paysOrdersOrDeletes } from '../lib/final-step'
import { defineTool, type ToolContext } from './lib/define-tool'

function when(at: number | null): string {
  return at
    ? new Date(at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })
    : '–'
}

/** What a run costs, in the words the user is shown (decisions §106.3). */
function costOf(action: Schedule['action'], learned: LearnedTask[]): string {
  if (action.kind === 'task') return 'uses AI on every run'
  if (action.kind === 'watch') return 'free to check; AI only sums up a change'
  if (action.kind === 'recipe' && learned.find((l) => l.name === action.recipe)?.ai)
    return 'cheaper: fixed steps, then one AI step'
  return 'free, no AI'
}

function scheduleLine(s: Schedule, ctx?: ToolContext): string {
  // A prompt a learned task already does: said here, so it can be switched (decisions §106.4).
  const free = s.action.kind === 'task' ? ctx?.automation.learnedFor?.(s.action.prompt) : null
  return `- "${s.name}": ${describeWhen(s.when)}; ${describeAction(s.action)} (${costOf(s.action, ctx?.automation.learned?.() ?? [])}${free ? `; the learned task "${free}" does the same without AI` : ''}); ${s.enabled ? `next ${when(s.nextAt)}` : 'paused'}${s.lastAt ? `; last ${when(s.lastAt)} (${s.lastNote ?? ''})` : ''}`
}

function learnedLines(learned: LearnedTask[]): string[] {
  return learned.length
    ? [
        'Learned tasks a schedule can run (schedule_create with "learned"):',
        ...learned
          .slice(0, 40)
          .map(
            (l) =>
              `- "${l.name}"${l.phrase ? `: ${l.phrase.slice(0, 120)}` : ''} (${l.ai ? 'cheaper: one AI step' : 'free, no AI'})`
          )
      ]
    : []
}

export const scheduleList = defineTool<Record<string, never>>({
  name: 'schedule_list',
  description:
    'List the schedules: what runs by itself, when, what a run costs, its next time and how the last run went. Also lists the learned tasks a schedule can run without AI.',
  params: { type: 'object', properties: {}, required: [] },
  risk: 'read',
  permissions: { automation: 'read' },
  describe: () => 'List the schedules',
  async run(_input, ctx) {
    const all = ctx.automation.schedules()
    const learned = learnedLines(ctx.automation.learned?.() ?? [])
    return {
      output: [
        all.length
          ? all.map((s) => scheduleLine(s, ctx)).join('\n')
          : 'There are no schedules yet.',
        ...(learned.length ? ['', ...learned] : [])
      ].join('\n'),
      summary: `Listed ${all.length} schedule(s)`
    }
  }
})

interface ScheduleInput {
  name: string
  when: Record<string, unknown>
  agent?: string
  prompt?: string
  recording?: string
  values?: Record<string, unknown>
  learned?: string
  watch?: string
  notify?: boolean
}

function actionOf(input: ScheduleInput): Record<string, unknown> {
  if (input.recording)
    return { kind: 'recording', recording: input.recording, values: input.values }
  if (input.learned) return { kind: 'recipe', recipe: input.learned }
  if (input.watch) return { kind: 'watch', watch: input.watch }
  if (input.notify) return { kind: 'notify' }
  return { kind: 'task', agent: input.agent ?? 'Titan', prompt: input.prompt }
}

export const eventRead = defineTool<{ event: string }>({
  name: 'event_read',
  description: 'Read what an event started this task for. The app calls it itself.',
  params: {
    type: 'object',
    properties: { event: { type: 'string', description: "The event's id" } },
    required: ['event']
  },
  risk: 'read',
  permissions: { automation: 'read' },
  untrustedOutput: true,
  privateOutput: true,
  describe: () => 'Read what arrived',
  async run(input, ctx) {
    const items = ctx.automation.arrived(String(input.event))
    if (!items) throw new Error('That event is no longer here.')
    return { output: itemsText(items), summary: `Read ${items.length} new item(s)` }
  }
})

export const scheduleCreate = defineTool<ScheduleInput>({
  name: 'schedule_create',
  description: `Make a schedule from the user's words (8.10), e.g. "every weekday at 8, brief me on …". It runs by itself while Titan117 is open and catches up once after the laptop was off; times are the laptop's local time. "when" is one of: {"kind":"daily","time":"08:00","days":[1,2,3,4,5]} (days 0 = Sunday … 6 = Saturday; leave days out for every day), {"kind":"monthly","day":1,"time":"09:00"}, {"kind":"interval","minutes":120} (at least 15), {"kind":"once","at":"2026-12-01T09:00"}, or a trigger: {"kind":"folder","folder":"Invoices","match":["pdf"]} runs a task whenever new files arrive in a folder inside the allowed folders (the task is told their names; "match" is optional), or an event, read every few minutes without AI: {"kind":"event","source":S,"if":[…],"every":5} where S is {"type":"mail","connector":"Gmail"}, {"type":"calendar","connector":"Google Calendar","what":"new"} or "what":"starting" with "minutes", {"type":"connector","connector":"Notion","tool":"notion_search","input":{…}} (one of its reading tools) or {"type":"repository","repo":"owner/name","what":"commits"|"issues"|"pulls"|"releases"}. "if" is optional and free: every condition must hold, e.g. {"field":"from","op":"contains","value":"@bank.ro"}, {"field":"title","op":"not","value":"newsletter"}, {"field":"amount","op":"over","value":"500 EUR"} (fields from, title, text, amount). Use conditions whenever the user names a sender, a word or an amount, so nothing runs for the rest. What runs is ONE of: "prompt" (a task for "agent", Titan by default; write the prompt as a complete instruction, since the run sees only that), "recording" (a saved recording's name, replayed without AI), "learned" (a learned task's name, run without AI), or "watch" (a web watch's name, checked and summed up), or for an event or a folder "notify": true (only a notification, no AI; use it when the user just wants to know). A prompt uses AI and credits on EVERY run; a recording, a learned task and notify are free. So when a recording or a learned task already does what the user asks (recording_list; schedule_list names the learned tasks), schedule that instead of a prompt, and say which one it is. The user approves every new schedule.`,
  params: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'A short name, e.g. "Morning briefing"' },
      when: { type: 'object', description: 'When it runs (see the description)' },
      agent: { type: 'string', description: 'The agent for a prompt (default Titan)' },
      prompt: { type: 'string', description: 'What the scheduled task should do' },
      recording: { type: 'string', description: 'A recording to replay instead of a prompt' },
      values: { type: 'object', description: "Values for the recording's variables" },
      learned: { type: 'string', description: 'A learned task to run instead of a prompt' },
      watch: { type: 'string', description: 'A web watch to check instead of a prompt' },
      notify: { type: 'boolean', description: 'Only notify, without AI (events and folders)' }
    },
    required: ['name', 'when']
  },
  risk: 'write',
  laptopOnly: true,
  permissions: { automation: 'write' },
  describe: (input) => `Make the schedule "${input.name}"`,
  assess(input) {
    try {
      const name = checkName(input.name)
      const w = checkWhen(input.when, Date.now())
      const what = input.recording
        ? `replay the recording "${String(input.recording).slice(0, 60)}" without asking each time (its final steps, like send or pay, still ask). Free, no AI`
        : input.learned
          ? `run the learned task "${String(input.learned).slice(0, 60)}", by its fixed steps`
          : input.watch
            ? `check the watch "${String(input.watch).slice(0, 60)}" and say what changed. Checking is free; AI only sums up a change`
            : input.notify
              ? 'only notify you, without AI'
              : `${String(input.agent ?? 'Titan').slice(0, 40)} does this: "${String(input.prompt ?? '').slice(0, 400)}". It uses AI, and credits, on every run`
      return {
        risk: 'write',
        // A standing instruction: asked every time, never "always".
        alwaysAsks: true,
        summary: `Make the schedule "${name}". ${describeWhen(w)}, while Titan117 is open: ${what}`
      }
    } catch (error) {
      return { risk: 'write', summary: 'Make a schedule', refuse: (error as Error).message }
    }
  },
  async run(input, ctx) {
    const schedule = ctx.automation.createSchedule({
      name: input.name,
      when: input.when,
      action: actionOf(input)
    })
    const learned = ctx.automation.learned?.() ?? []
    // The same request is already a learned task: said once, so the user can choose the free one.
    const free =
      schedule.action.kind === 'task' ? ctx.automation.learnedFor?.(schedule.action.prompt) : null
    return {
      output: `Made the schedule "${schedule.name}": ${describeWhen(schedule.when)}; ${describeAction(schedule.action)}. Next run: ${when(schedule.nextAt)}. A run: ${costOf(schedule.action, learned)}. It runs while Titan117 is open and catches up once after the laptop was off. The user can pause, run or remove it on the Automations screen.${free ? ` The learned task "${free}" does the same without AI: tell the user, and if they want the free one, make the schedule again with "learned": "${free}" and remove this one.` : ''}`,
      summary: `Made the schedule ${schedule.name}`
    }
  }
})

export const scheduleChange = defineTool<{ name: string; action: string }>({
  name: 'schedule_change',
  description: 'Pause, resume, remove or run a schedule now, by its name.',
  params: {
    type: 'object',
    properties: {
      name: { type: 'string', description: "The schedule's name" },
      action: {
        type: 'string',
        description: 'What to do',
        enum: ['pause', 'resume', 'remove', 'run_now']
      }
    },
    required: ['name', 'action']
  },
  risk: 'write',
  permissions: { automation: 'write' },
  describe: (input) =>
    `${{ pause: 'Pause', resume: 'Resume', remove: 'Remove', run_now: 'Run now' }[input.action] ?? 'Change'} the schedule "${input.name}"`,
  async run(input, ctx) {
    const result = ctx.automation.changeSchedule(
      input.name,
      input.action as 'pause' | 'resume' | 'remove' | 'run_now'
    )
    return {
      output: result ? scheduleLine(result, ctx) : `Removed the schedule "${input.name}".`,
      summary: `${input.action} on the schedule ${input.name}`
    }
  }
})

export const watchList = defineTool<{ watch?: string }>({
  name: 'watch_list',
  description:
    'List the web watches (pages checked for changes), or with "watch" the latest changes one of them saw.',
  params: {
    type: 'object',
    properties: {
      watch: { type: 'string', description: "A watch's name, for its latest changes" }
    },
    required: []
  },
  risk: 'read',
  permissions: { automation: 'read' },
  untrustedOutput: true,
  describe: (input) => (input.watch ? `Read the watch "${input.watch}"` : 'List the web watches'),
  async run(input, ctx) {
    if (input.watch) {
      const changes = ctx.automation.watchChanges(input.watch)
      return {
        output: changes.length
          ? changes
              .map((c) =>
                [
                  `${when(c.at)}: ${c.url}`,
                  ...c.added.slice(0, 15).map((l) => `+ ${l}`),
                  ...c.removed.slice(0, 15).map((l) => `- ${l}`)
                ].join('\n')
              )
              .join('\n\n')
          : 'No changes seen yet.',
        summary: `Read the watch ${input.watch}`
      }
    }
    const all = ctx.automation.watches()
    return {
      output: all.length
        ? all
            .map(
              (w) =>
                `- "${w.name}": ${w.urls.join(', ')}${w.about ? `; cares about: ${w.about}` : ''}; last checked ${when(w.lastCheckedAt)}, last change ${when(w.lastChangedAt)}`
            )
            .join('\n')
        : 'There are no web watches yet.',
      summary: `Listed ${all.length} watch(es)`
    }
  }
})

export const watchSave = defineTool<{
  name: string
  urls: string[]
  about?: string
  browser?: boolean
}>({
  name: 'watch_save',
  description: `Make or change a web watch (5.5): up to ${MAX_WATCH_PAGES} public pages to re-read for changes, e.g. an official page listing new laws, a supplier's price list, a competitor's news page. Prefer the page that LISTS what is new over a home page, and a site's RSS or Atom feed over both when it has one (each new item is then one line; e.g. EUR-Lex's feeds). "browser": true reads the pages in the browser instead, only when the user asks, for a site that turns automated readers away. "about" says what matters to the user, in their words. Check it with watch_check; to check it regularly, make a schedule with schedule_create (watch).`,
  params: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'A short name, e.g. "Environmental law"' },
      urls: { type: 'array', description: 'The pages or feeds to watch (full addresses)' },
      about: { type: 'string', description: 'What matters to the user in these pages' },
      browser: {
        type: 'boolean',
        description: 'Read in the browser, as the user would (only when the user asks)'
      }
    },
    required: ['name', 'urls']
  },
  risk: 'write',
  permissions: { automation: 'write' },
  describe: (input) => `Save the web watch "${input.name}"`,
  assess(input) {
    try {
      const urls = checkUrls(input.urls)
      return {
        risk: 'write',
        summary: `Watch ${urls.length} page(s) as "${checkName(input.name)}"${input.browser ? ', read in the browser' : ''}: ${urls.join(', ').slice(0, 600)}`
      }
    } catch (error) {
      return { risk: 'write', summary: 'Save a web watch', refuse: (error as Error).message }
    }
  },
  async run(input, ctx) {
    const watch = ctx.automation.saveWatch(input)
    return {
      output: `Saved the watch "${watch.name}" with ${watch.urls.length} page(s). Run watch_check now so later checks have a starting point.`,
      summary: `Saved the watch ${watch.name}`
    }
  }
})

/**
 * A watched page read in the browser, as the user chose for this watch
 * (decisions §29): the same rules as browser_open, and a CAPTCHA is the user's.
 */
async function readInBrowser(url: string, ctx: ToolContext): Promise<string> {
  const rule = siteRule(url)
  if (rule === 'never') throw new PermissionError("Discord isn't automated: its terms forbid it.")
  if (rule === 'forbids') {
    const host = new URL(url).hostname
    const key = `automation:${host}`
    let yes = ctx.remembered(key)
    if (yes === null) {
      yes = await ctx.ask(
        `${host}'s terms don't allow automation. It may restrict your account. Run it anyway?`
      )
      ctx.remember(key, yes)
    }
    if (!yes) throw new PermissionError(`You chose not to automate ${host}.`)
  }
  const view = await ctx.browser.open(url)
  if (view.captcha)
    throw new PermissionError(
      'The page shows a CAPTCHA. Open it yourself in the browser window, then check again.'
    )
  return view.text
}

export const watchCheck = defineTool<{ watch: string }>({
  name: 'watch_check',
  description:
    "Check a web watch now: re-reads its pages (politely, as robots.txt allows) and lists the lines that are new or gone since the last check. The first check only sets the starting point. Then tell the user what matters to their company, with the page's address; if nothing changed, say so in one line.",
  params: {
    type: 'object',
    properties: { watch: { type: 'string', description: "The watch's name" } },
    required: ['watch']
  },
  risk: 'read',
  permissions: { automation: 'write', network: true, browser: true },
  untrustedOutput: true,
  describe: (input) => `Check the watch "${input.watch}"`,
  async run(input, ctx) {
    const name = String(input.watch ?? '').toLowerCase()
    const watch = ctx.automation
      .watches()
      .find((w) => w.name.toLowerCase() === name || w.id === name)
    const check = await ctx.automation.checkWatch(
      input.watch,
      watch?.browser
        ? (url) => readInBrowser(url, ctx)
        : async (url) => (await ctx.pages.read(url, { fresh: true })).text
    )
    const changed = check.pages.filter((p) => p.changed).length
    const failed = check.pages.filter((p) => p.error).length
    return {
      output: checkText(check),
      summary: `Checked the watch ${check.watch.name}: ${changed} of ${check.pages.length} page(s) changed${failed ? `, ${failed} couldn't be read` : ''}`
    }
  }
})

function recordingText(r: Recording): string {
  return [
    r.app
      ? `Recording "${r.name}" (${r.title}), made in the desktop app ${r.app.name}. It replays ${r.ai ? 'with AI (computer use follows the steps)' : 'without AI, by control names'}.`
      : `Recording "${r.name}" (${r.title}), starts at ${r.url}.`,
    r.variables.length
      ? `Variables: ${r.variables.map((v) => `{{${v.name}}} (${v.label}${v.default ? `, default "${v.default}"` : ''})`).join(', ')}`
      : '',
    ...r.steps.map((s, i) => `${i + 1}. ${describeStep(s)}`),
    '',
    'As JSON (for recording_save):',
    JSON.stringify({
      name: r.name,
      title: r.title,
      ...(r.app ? { app: r.app } : { url: r.url }),
      variables: r.variables,
      steps: r.steps
    })
  ]
    .filter((l, i) => l !== '' || i > 2)
    .join('\n')
}

export const recordingList = defineTool<{ name?: string }>({
  name: 'recording_list',
  description:
    'List the saved recordings (browser steps that replay without AI), or with "name" read one: its steps and variables.',
  params: {
    type: 'object',
    properties: { name: { type: 'string', description: "A recording's name, to read its steps" } },
    required: []
  },
  risk: 'read',
  permissions: { automation: 'read' },
  untrustedOutput: true,
  describe: (input) => (input.name ? `Read the recording "${input.name}"` : 'List the recordings'),
  async run(input, ctx) {
    if (input.name) {
      const recording = ctx.automation.recording(input.name)
      if (!recording) throw new PermissionError(`There is no recording called "${input.name}".`)
      return { output: recordingText(recording), summary: `Read the recording ${recording.name}` }
    }
    const all = ctx.automation.recordings()
    return {
      output: all.length
        ? all
            .map(
              (r) =>
                `- "${r.name}": ${r.title}; ${r.steps.length} steps; ${r.app ? `in the desktop app ${r.app.name}` : `starts at ${r.url}`}`
            )
            .join('\n')
        : 'There are no recordings yet. The user records one on the Recordings screen (Record your steps).',
      summary: `Listed ${all.length} recording(s)`
    }
  }
})

export const recordingSave = defineTool<{
  name: string
  title?: string
  url?: string
  app?: { path: string; name?: string }
  steps: unknown[]
  variables?: unknown[]
}>({
  name: 'recording_save',
  description:
    'Save a recording: browser steps that replay without AI. Use it to fix a broken step of an existing recording (8.4), to add variables (8.3), or to write a new one. Steps: {"action":"goto","url"}, {"action":"click","target"}, {"action":"fill","target","value"} (value may hold {{variables}}), {"action":"fill_login","target","field":"username"|"password","site"} (the saved login from the keychain; NEVER write a password as a value), {"action":"select","target","value"}, {"action":"press","key"}, {"action":"wait_text","text"}, {"action":"pause","note"} (the user does it, e.g. a 2FA code). A target is {"role","name"} (button, link, textbox, checkbox, combobox…), {"label"} for a field, {"text"} or {"css"}; several may be given and are tried in that order. Variables: [{"name","label","default"}]. A recording made in a desktop app has "app" ({"path","name"}, as recording_list shows it) instead of "url"; its steps are click, fill, fill_login (the saved password for this app), press and pause, and a target is {"id","name","kind","index","window"} as computer_controls names controls. The user approves every save, with the steps shown.',
  params: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'Small letters and dashes, e.g. monthly-report' },
      title: { type: 'string', description: 'What it does, in a few words' },
      url: { type: 'string', description: 'Where it starts (a browser recording)' },
      app: {
        type: 'object',
        description: 'The desktop app it was made in, for a desktop recording: {"path","name"}'
      },
      steps: { type: 'array', description: 'The steps, in order' },
      variables: { type: 'array', description: 'Values that change from run to run' }
    },
    required: ['name', 'steps']
  },
  risk: 'write',
  laptopOnly: true,
  permissions: { automation: 'write' },
  describe: (input) => `Save the recording "${input.name}"`,
  assess(input) {
    try {
      const recording = checkRecording(input, 'an agent')
      return {
        risk: 'write',
        // A standing instruction: asked every time, never "always".
        alwaysAsks: true,
        summary: `Save the recording "${recording.name}" (${recording.steps.length} steps, ${recording.app ? `in the desktop app ${recording.app.name}` : `starting at ${recording.url}`}): ${recording.steps
          .map((s, i) => `${i + 1}. ${describeStep(s)}`)
          .join('; ')
          .slice(0, 1500)}`
      }
    } catch (error) {
      return { risk: 'write', summary: 'Save a recording', refuse: (error as Error).message }
    }
  },
  async run(input, ctx) {
    const saved = ctx.automation.saveRecording(input)
    return {
      output: `Saved the recording "${saved.name}" (${saved.steps.length} steps). Run it with recording_run, or put it on a schedule with schedule_create.`,
      summary: `Saved the recording ${saved.name}`
    }
  }
})

function resultText(result: RunResult, recording: Recording): string {
  if (recording.app) {
    // Every step ran and the result is wrong (decisions §101.6): it is never counted as right.
    if (result.checkFailed)
      return `The recording "${recording.name}" did its ${result.done} step(s) in ${recording.app.name}, and the result is not what was expected. ${result.error}`
    if (result.passed)
      return `The recording "${recording.name}" ran to the end in ${recording.app.name}: ${result.done} step(s) in ${(result.ms / 1000).toFixed(1)} s.`
    const broken = recording.steps[(result.failedStep ?? 1) - 1]
    return [
      `The recording "${recording.name}" stopped at step ${result.failedStep} of ${recording.steps.length}${broken ? ` (${describeStep(broken)})` : ` (opening ${recording.app.name})`}: ${result.error}`,
      `${result.done} step(s) ran before it, in ${recording.app.name}.`,
      'To fix it: with the user’s OK (computer_plan), read the app’s controls with computer_controls, find what changed, and propose the corrected steps with recording_save (the user approves the fix). Do not carry out the remaining steps yourself unless the user asks.'
    ].join('\n')
  }
  if (result.passed)
    return `The recording "${recording.name}" ran to the end: ${result.done} step(s) in ${(result.ms / 1000).toFixed(1)} s. The browser ended at ${result.url} ("${result.title}").`
  const failed = recording.steps[(result.failedStep ?? 1) - 1]
  return [
    `The recording "${recording.name}" stopped at step ${result.failedStep} of ${recording.steps.length}${failed ? ` (${describeStep(failed)})` : ' (opening the first page)'}: ${result.error}`,
    `${result.done} step(s) ran before it. The browser is at ${result.url} ("${result.title}").`,
    'To fix it: look at the page with browser_view, find what changed, and propose the corrected steps with recording_save (the user approves the fix). Do not carry out the remaining steps yourself unless the user asks.'
  ].join('\n')
}

/** The hooks every replay gets: final steps and hand-overs ask the user (decisions §29). */
function replayHooks(
  ctx: ToolContext,
  values: Record<string, string>
): Parameters<ToolContext['browser']['replay']>[1] {
  return {
    values,
    login: (site) => ctx.automation.login(site),
    async beforeClick(label) {
      if (!FINAL_STEP.test(label)) return
      const yes = await ctx.ask(
        `Click "${label.slice(0, 80)}"? This is a final step of the recording (it may publish, send or pay).`,
        paysOrdersOrDeletes(label) ? 'loss' : undefined
      )
      if (!yes)
        throw new PermissionError(
          `You didn't approve "${label.slice(0, 80)}". The recording stopped before it.`
        )
    },
    async pause(note) {
      // Not a protection: the recording waits for the user to do something themself.
      const yes = await ctx.ask(
        `${note.slice(0, 200)} Do it in the browser window, then approve to let the recording go on.`,
        'always'
      )
      if (!yes) throw new PermissionError('You stopped the recording at its pause.')
    },
    signal: ctx.signal
  }
}

/** A recording made in a desktop app (decisions §89.9): replayed by control names, without AI. */
async function replayInApp(
  recording: Recording,
  given: Record<string, unknown>,
  ctx: ToolContext
): Promise<{ output: string; summary: string }> {
  const values: Record<string, string> = {}
  for (const [k, v] of Object.entries(given)) values[k] = String(v)
  const note = ctx.automation.replayStarted?.(recording.name, recording.steps.length)
  let at = 0
  let result: RunResult
  try {
    result = await ctx.computer.replay(recording, {
      values,
      login: (key) => ctx.automation.login(key),
      async pause(text) {
        const yes = await ctx.ask(
          `${text.slice(0, 200)} Do it in ${recording.app?.name ?? 'the app'}, then approve to let the recording go on.`,
          'always'
        )
        if (!yes) throw new PermissionError('You stopped the recording at its pause.')
      },
      onStep(index) {
        at = index
        note?.step(index)
      },
      signal: ctx.signal
    })
  } catch (e) {
    // The user said no to a final step, a pause or the notice, or the task was stopped.
    note?.end({
      status: 'stopped',
      step: at,
      done: Math.max(0, at - 1),
      error: String((e as Error).message ?? e)
    })
    throw e
  }
  note?.end({
    status: result.passed ? 'passed' : 'failed',
    step: result.failedStep,
    done: result.done,
    error: result.error
  })
  return {
    output: resultText(result, recording),
    summary: result.passed
      ? `Replayed ${recording.name} in ${recording.app?.name}: ${result.done} steps`
      : result.checkFailed
        ? `Replay of ${recording.name} didn't pass its check`
        : `Replay of ${recording.name} stopped at step ${result.failedStep}`
  }
}

export const recordingRun = defineTool<{ name: string; values?: Record<string, unknown> }>({
  name: 'recording_run',
  description:
    "Replay a saved recording without AI: in the browser it opens the pages, clicks and fills like the user did, with saved logins from the keychain; a recording made in a desktop app uses that app's controls by their names. It acts on a live site or app, so it asks first; a final step (send, pay, publish, order) asks every time, and a pause step hands over to the user. Give values for the recording's variables.",
  params: {
    type: 'object',
    properties: {
      name: { type: 'string', description: "The recording's name" },
      values: { type: 'object', description: 'Values for its variables, by name' }
    },
    required: ['name']
  },
  risk: 'write',
  permissions: { automation: 'write', browser: true, computer: true },
  // Without AI, so a schedule may start it in a desktop app too (decisions §89.6, §89.9).
  desktopReplay: true,
  untrustedOutput: true,
  describe: (input) => `Replay the recording "${input.name}"`,
  async run(input, ctx) {
    const recording = ctx.automation.recording(input.name)
    if (!recording) throw new PermissionError(`There is no recording called "${input.name}".`)
    // One learned from a task is a draft until a run was called right (decisions §101.5).
    const draft = ctx.automation.draftOf?.(recording.name)
    if (draft) throw new PermissionError(draft)
    if (recording.app) return replayInApp(recording, input.values ?? {}, ctx)
    // Every site the recording opens by itself follows the same rules as browser_open.
    const hosts = new Set<string>()
    for (const url of [
      recording.url,
      ...recording.steps.flatMap((s) => (s.action === 'goto' ? [s.url] : []))
    ]) {
      const rule = siteRule(url)
      if (rule === 'never')
        throw new PermissionError(
          "Discord isn't automated: its terms forbid it, so Titan117 never does."
        )
      if (rule === 'forbids') hosts.add(new URL(url).hostname)
    }
    for (const host of hosts) {
      const key = `automation:${host}`
      let yes = ctx.remembered(key)
      if (yes === null) {
        yes = await ctx.ask(
          `${host}'s terms don't allow automation. It may restrict your account. Run it anyway?`
        )
        ctx.remember(key, yes)
      }
      if (!yes) throw new PermissionError(`You chose not to automate ${host}.`)
    }
    const values: Record<string, string> = {}
    for (const [k, v] of Object.entries(input.values ?? {})) values[k] = String(v)
    // Each step is written down as it begins, so the screen can mark how the run went.
    const note = ctx.automation.replayStarted?.(recording.name, recording.steps.length)
    let at = 0
    const hooks = replayHooks(ctx, values)
    let result: RunResult
    try {
      result = await ctx.browser.replay(recording, {
        ...hooks,
        onStep(index, text) {
          at = index
          note?.step(index)
          hooks.onStep?.(index, text)
        }
      })
    } catch (e) {
      // The user said no to a final step or a pause, or the task was stopped.
      note?.end({
        status: 'stopped',
        step: at,
        done: Math.max(0, at - 1),
        error: String((e as Error).message ?? e)
      })
      throw e
    }
    note?.end({
      status: result.passed ? 'passed' : 'failed',
      step: result.failedStep,
      done: result.done,
      error: result.error,
      url: result.url
    })
    return {
      output: resultText(result, recording),
      summary: result.passed
        ? `Replayed ${recording.name}: ${result.done} steps`
        : `Replay of ${recording.name} stopped at step ${result.failedStep}`
    }
  }
})

export const automationTools = [
  eventRead,
  scheduleList,
  scheduleCreate,
  scheduleChange,
  watchList,
  watchSave,
  watchCheck,
  recordingList,
  recordingSave,
  recordingRun
]
