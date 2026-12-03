/**
 * Learned tasks on this laptop (decisions §74): the recipes, their runs, what
 * the user said of each run, the trial's numbers, and requests that repeat.
 *
 * A new recipe is a draft: it runs by its button only. It is ready (its
 * sentence works, schedules may run it) after the user says a run was right,
 * and pauses after a wrong one or three failures in a row.
 */
import { randomUUID } from 'node:crypto'

import { FREE_MODEL } from '../../shared/protocol'
import type {
  ChatMessage,
  Recipe,
  RecipeRun,
  RecipeWay,
  Repeat,
  TakeoverMode,
  TaskLearning,
  TrialRow
} from '../../shared/protocol'
import { plain, request as requestOf } from '../actions/text'
import { getMeta, setMeta, type Db } from '../lib/db'
import type { RecordStore } from '../records'
import type { Store } from '../store'
import { copySteps, doneCalls, forSmallModel, forWriter, readWriter, WRITER } from './from-task'
import { describeSteps, RecipeError, type RecipeBody } from './recipe'

const MAX_RECIPES = 200
const FAILS_TO_PAUSE = 3
const REPEAT_DAYS = 60
/** How often the same request must be made before learning it is offered. */
export const REPEATS = 3
const ALIKE = 0.6
const WAYS: RecipeWay[] = ['steps', 'ai', 'small']
/** A schedule's own words before the request. */
const SCHEDULED = /^Scheduled run of "[^"]*" \([^)]*\)\.\s*/

type Row = Record<string, unknown>

export interface LearnService {
  list(): Recipe[]
  get(idOrName: string): Recipe | null
  /** Learn from a finished task. "ai" asks the model (it costs); the others don't. */
  learn(input: { taskId: string; way: unknown; model: string | null }): Promise<Recipe>
  change(id: string, patch: Record<string, unknown>): Recipe
  remove(id: string): void
  started(recipeId: string, taskId: string): void
  /** How the recipe itself ended. */
  ended(taskId: string, result: RecipeRun['result']): void
  /** The user's word on a run. */
  verdict(taskId: string, right: boolean): Recipe
  /** What the window shows on a task. */
  forTask(taskId: string): TaskLearning
  dismissRepeat(taskId: string): void
  repeats(): Repeat[]
  trial(): TrialRow[]
  /** The recipe and values a sentence asks for, or null. */
  match(text: string): { recipe: Recipe; values: Record<string, string> } | null
}

const STOP = new Set(
  'the a an my me and of for to in on from with please can you all is are it this that de la din pentru cu si un o te rog sa imi mea mele'.split(
    ' '
  )
)
/** What a request is about, without numbers, dates and small words. */
export function gist(text: string): string[] {
  const words = plain(text.replace(SCHEDULED, ''))
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
  return [...new Set(words)].slice(0, 60)
}
export function alike(a: string[], b: string[]): number {
  if (a.length < 2 || b.length < 2) return 0
  const shared = a.filter((w) => b.includes(w)).length
  return shared / (a.length + b.length - shared)
}

const escape = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export function createLearn(deps: {
  db: Db
  store: Store
  records: RecordStore
  isRunning(taskId: string): boolean
  /** Ask a model once about a task, with no tools; the task pays. */
  ask(input: { taskId: string; model: string; system: string; text: string }): Promise<string>
  onChange(): void
  now?: () => number
}): LearnService {
  const { db, store } = deps
  const now = deps.now ?? Date.now
  // A run the app stopped in the middle of is over.
  db.prepare("update recipe_runs set result = 'failed' where result = 'running'").run()

  function toRecipe(r: Row): Recipe {
    const body = JSON.parse(r.body_json as string) as RecipeBody
    return {
      id: r.id as string,
      name: r.name as string,
      phrase: r.phrase as string,
      way: r.way as RecipeWay,
      state: r.state as Recipe['state'],
      takeover: r.takeover as TakeoverMode,
      ...body,
      stepsText: describeSteps(body),
      fromTask: (r.from_task as string | null) ?? null,
      aiCostUsd: r.ai_cost as number,
      learnCostUsd: r.learn_cost as number,
      createdAt: r.created_at as number
    }
  }
  const list = (): Recipe[] =>
    (db.prepare('select * from recipes order by created_at desc').all() as Row[]).map(toRecipe)
  function get(idOrName: string): Recipe | null {
    const row = db
      .prepare('select * from recipes where id = ? or lower(name) = lower(?)')
      .get(idOrName, idOrName) as Row | undefined
    return row ? toRecipe(row) : null
  }
  function need(id: string): Recipe {
    const recipe = get(id)
    if (!recipe) throw new RecipeError('There is no such learned task.')
    return recipe
  }
  function set(id: string, patch: Record<string, string | number>): Recipe {
    const keys = Object.keys(patch)
    if (keys.length)
      db.prepare(`update recipes set ${keys.map((k) => `${k} = ?`).join(', ')} where id = ?`).run(
        ...keys.map((k) => patch[k]),
        id
      )
    deps.onChange()
    return need(id)
  }

  const toRun = (r: Row): RecipeRun => ({
    recipeId: r.recipe_id as string,
    taskId: r.task_id as string,
    result: r.result as RecipeRun['result'],
    verdict: (r.verdict as RecipeRun['verdict']) ?? null,
    at: r.at as number
  })
  function runOf(taskId: string): RecipeRun | null {
    const row = db.prepare('select * from recipe_runs where task_id = ?').get(taskId) as
      Row | undefined
    return row ? toRun(row) : null
  }
  const runsOf = (id: string): RecipeRun[] =>
    (
      db
        .prepare('select * from recipe_runs where recipe_id = ? order by at desc, rowid desc')
        .all(id) as Row[]
    ).map(toRun)

  const messages = (taskId: string): ChatMessage[] =>
    store.listMessages(taskId).map((m) => m.message)
  function requestFor(all: ChatMessage[]): string {
    const first = all.find((m) => m.role === 'user')
    return (first?.role === 'user' ? first.text : '').replace(SCHEDULED, '').trim()
  }

  function uniqueName(wanted: string): string {
    const base =
      wanted.replace(/[{}"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 70).trim() || 'Learned task'
    const taken = new Set(list().map((r) => plain(r.name)))
    for (let n = 1; ; n++) {
      const name = n === 1 ? base : `${base} ${n}`
      if (!taken.has(plain(name))) return name
    }
  }

  function checkPhrase(phrase: string, recipe: Recipe): string {
    const clean = phrase.replace(/\s+/g, ' ').trim().slice(0, 160)
    if (!clean) return ''
    for (const m of clean.matchAll(/\{([^}]*)\}/g))
      if (!recipe.inputs.some((i) => i.name === m[1]))
        throw new RecipeError(`"{${m[1]}}" is not one of its inputs.`)
    const words = plain(clean.replace(/\{[^}]*\}/g, ' ')).replace(/[^a-z]/g, '')
    if (words.length < 4) throw new RecipeError('The sentence needs some words of its own.')
    const other = list().find((r) => r.id !== recipe.id && plain(r.phrase) === plain(clean))
    if (other) throw new RecipeError(`"${other.name}" already has that sentence.`)
    return clean
  }

  /** A run AI had to rescue is a failure of the recipe too. */
  function pauseIfFailing(id: string): void {
    const last = runsOf(id)
      .filter((r) => r.result !== 'running')
      .slice(0, FAILS_TO_PAUSE)
    if (
      last.length === FAILS_TO_PAUSE &&
      last.every((r) => r.result === 'failed' || r.result === 'rescued') &&
      need(id).state === 'ready'
    )
      set(id, { state: 'paused' })
  }

  function repeatOf(taskId: string): Repeat | null {
    const task = store.getTask(taskId)
    if (!task || task.parentId || task.model === FREE_MODEL || task.status !== 'done') return null
    if (runOf(taskId)) return null
    const text = requestFor(messages(taskId))
    const mine = gist(text)
    const since = now() - REPEAT_DAYS * 86_400_000
    const same = deps.records
      .list({ limit: 300 })
      .filter(
        (r) =>
          r.createdAt >= since &&
          r.outcome === 'finished' &&
          !runOf(r.taskId) &&
          alike(mine, gist(r.goal)) >= ALIKE
      )
    if (same.length < REPEATS) return null
    if (list().some((r) => r.fromTask && same.some((s) => s.taskId === r.fromTask))) return null
    const dismissed = getMeta<string[][]>(db, 'learnDismissed', [])
    if (dismissed.some((d) => alike(mine, d) >= ALIKE)) return null
    const costUsd = same.reduce((n, r) => n + (store.getTask(r.taskId)?.costUsd ?? 0), 0)
    return { taskId, text: text.slice(0, 160), count: same.length, costUsd }
  }

  return {
    list,
    get,

    async learn({ taskId, way, model }) {
      if (!WAYS.includes(way as RecipeWay)) throw new RecipeError('Choose a way to learn it.')
      const task = store.getTask(taskId)
      if (!task) throw new RecipeError('There is no such task.')
      if (
        deps.isRunning(taskId) ||
        task.status !== 'done' ||
        task.model === FREE_MODEL ||
        task.parentId
      )
        throw new RecipeError('Only a finished task that AI did can be learned.')
      // A run that AI rescued gives its recipe new steps.
      const run = runOf(taskId)
      const old = run ? get(run.recipeId) : null
      if (!old && list().length >= MAX_RECIPES)
        throw new RecipeError(`There are already ${MAX_RECIPES} learned tasks.`)
      const all = messages(taskId)
      const request = requestFor(all)
      const done = doneCalls(all)
      if (!done.length) throw new RecipeError('This task used no steps to learn from.')
      const before = task.costUsd
      let body: RecipeBody
      if (way === 'steps') body = copySteps(request, done)
      else if (!model) throw new RecipeError('Choose a model first.')
      else if (way === 'small') body = forSmallModel(request, done, model)
      else {
        const last = [...all].reverse().find((m) => m.role === 'assistant' && m.text.trim())
        const ask = (note: string): Promise<string> =>
          deps.ask({
            taskId,
            model,
            system: WRITER,
            text: forWriter(request, done, last?.role === 'assistant' ? last.text : '', note)
          })
        const first = await ask('')
        try {
          body = readWriter(first, done)
        } catch (error) {
          if (!(error instanceof RecipeError) || /^\s*\{\s*"error"/.test(first)) throw error
          // One more try, told what was wrong.
          body = readWriter(await ask(`Your last answer was refused: ${error.message}`), done)
        }
      }
      const learnCost = Math.max(0, (store.getTask(taskId)?.costUsd ?? 0) - before)
      const json = JSON.stringify(body)
      if (old && get(old.id)) {
        // Its sentence may use an input that is gone now.
        const keeps = [...old.phrase.matchAll(/\{([^}]*)\}/g)].every((m) =>
          body.inputs.some((i) => i.name === m[1])
        )
        return set(old.id, {
          body_json: json,
          way: way as string,
          state: 'draft',
          phrase: keeps ? old.phrase : '',
          learn_cost: old.learnCostUsd + learnCost
        })
      }
      const id = randomUUID()
      db.prepare(
        `insert into recipes (id, name, phrase, way, state, takeover, body_json, from_task, ai_cost, learn_cost, created_at)
         values (?, ?, '', ?, 'draft', 'auto', ?, ?, ?, ?, ?)`
      ).run(
        id,
        uniqueName(request.split('\n')[0]),
        way as string,
        json,
        taskId,
        before,
        learnCost,
        now()
      )
      deps.onChange()
      return need(id)
    },

    change(id, patch) {
      const recipe = need(id)
      const next: Record<string, string | number> = {}
      if (patch.name !== undefined) {
        const name = String(patch.name).replace(/[{}"]/g, '').replace(/\s+/g, ' ').trim()
        if (!name) throw new RecipeError('Give it a name.')
        if (list().some((r) => r.id !== recipe.id && plain(r.name) === plain(name.slice(0, 80))))
          throw new RecipeError(`There is already a learned task called "${name.slice(0, 80)}".`)
        next.name = name.slice(0, 80)
      }
      if (patch.phrase !== undefined) next.phrase = checkPhrase(String(patch.phrase), recipe)
      if (patch.takeover !== undefined) {
        const mode = String(patch.takeover)
        if (!['auto', 'ask', 'never'].includes(mode))
          throw new RecipeError('AI carries on, asks first, or never.')
        next.takeover = mode
      }
      if (patch.state !== undefined) {
        const state = String(patch.state)
        if (state !== 'paused' && state !== 'ready') throw new RecipeError('Pause it or resume it.')
        // Ready comes only from a run the user called right; a paused one had one.
        const proven = runsOf(recipe.id).some((r) => r.verdict === 'right')
        if (state === 'ready' && (recipe.state === 'draft' || !proven))
          throw new RecipeError('Run it once and say it was right.')
        next.state = state
      }
      return set(recipe.id, next)
    },

    remove(id) {
      const recipe = need(id)
      db.prepare('delete from recipe_runs where recipe_id = ?').run(recipe.id)
      db.prepare('delete from recipes where id = ?').run(recipe.id)
      deps.onChange()
    },

    started(recipeId, taskId) {
      db.prepare(
        "insert into recipe_runs (recipe_id, task_id, result, verdict, at) values (?, ?, 'running', null, ?)"
      ).run(recipeId, taskId, now())
      deps.onChange()
    },

    ended(taskId, result) {
      const run = runOf(taskId)
      if (!run) return
      db.prepare('update recipe_runs set result = ? where task_id = ?').run(result, taskId)
      if (get(run.recipeId)) pauseIfFailing(run.recipeId)
      deps.onChange()
    },

    verdict(taskId, right) {
      const run = runOf(taskId)
      if (!run) throw new RecipeError('This task is not a run of a learned task.')
      const recipe = need(run.recipeId)
      if (deps.isRunning(taskId) || run.result === 'running')
        throw new RecipeError('Wait until it has finished.')
      db.prepare('update recipe_runs set verdict = ? where task_id = ?').run(
        right ? 'right' : 'wrong',
        taskId
      )
      if (!right) return set(recipe.id, recipe.state === 'ready' ? { state: 'paused' } : {})
      // Only what the recipe did itself makes it ready, not what AI rescued.
      return set(recipe.id, run.result === 'ok' ? { state: 'ready' } : {})
    },

    forTask(taskId) {
      const task = store.getTask(taskId)
      const run = runOf(taskId)
      const recipe = run ? get(run.recipeId) : null
      const canLearn =
        !!task &&
        !task.parentId &&
        task.status === 'done' &&
        task.model !== FREE_MODEL &&
        !deps.isRunning(taskId) &&
        (!run || run.result === 'rescued') &&
        doneCalls(messages(taskId)).length > 0
      return {
        canLearn,
        learned: list().find((r) => r.fromTask === taskId) ?? null,
        run: run && recipe ? { ...run, recipe } : null,
        repeat: canLearn ? repeatOf(taskId) : null
      }
    },

    dismissRepeat(taskId) {
      const all = getMeta<string[][]>(db, 'learnDismissed', [])
      setMeta(db, 'learnDismissed', [...all, gist(requestFor(messages(taskId)))].slice(-100))
      deps.onChange()
    },

    repeats() {
      const out: Repeat[] = []
      const seen: string[][] = []
      for (const task of store.listTasks().slice(0, 40)) {
        if (task.status !== 'done' || task.model === FREE_MODEL || task.parentId) continue
        const mine = gist(requestFor(messages(task.id)))
        if (seen.some((s) => alike(s, mine) >= ALIKE)) continue
        seen.push(mine)
        const repeat = repeatOf(task.id)
        if (repeat) out.push(repeat)
        if (out.length === 5) break
      }
      return out
    },

    trial() {
      const all = list()
      return WAYS.map((way) => {
        const recipes = all.filter((r) => r.way === way)
        const row: TrialRow = {
          way,
          recipes: recipes.length,
          runs: 0,
          right: 0,
          wrong: 0,
          failed: 0,
          rescued: 0,
          refused: 0,
          costUsd: 0,
          aiCostUsd: 0,
          learnCostUsd: 0
        }
        for (const recipe of recipes) {
          row.learnCostUsd += recipe.learnCostUsd
          for (const run of runsOf(recipe.id)) {
            if (run.result === 'running') continue
            row.runs++
            if (run.verdict) row[run.verdict]++
            if (run.result !== 'ok') row[run.result]++
            row.costUsd += store.getTask(run.taskId)?.costUsd ?? 0
            // The same work by AI, as it cost the first time.
            row.aiCostUsd += recipe.aiCostUsd
          }
        }
        return row
      })
    },

    match(text) {
      const raw = text.replace(/\s+/g, ' ').trim()
      if (!raw || raw.length > 300 || text.trim().includes('\n')) return null
      const asked = requestOf(raw)
      const found: { recipe: Recipe; values: Record<string, string> }[] = []
      for (const recipe of list()) {
        if (recipe.state !== 'ready') continue
        const name = requestOf(recipe.name)
        // Its bare name counts only when it is more than one word.
        const names = [`run ${name}`, `ruleaza ${name}`, ...(name.includes(' ') ? [name] : [])]
        if (names.includes(asked)) {
          found.push({ recipe, values: {} })
          continue
        }
        if (!recipe.phrase) continue
        if (!recipe.phrase.includes('{')) {
          if (requestOf(recipe.phrase) === asked) found.push({ recipe, values: {} })
          continue
        }
        // Values keep the user's own spelling, so this reads the sentence as typed.
        const slots: string[] = []
        const pattern = recipe.phrase
          .split(/(\{[a-z0-9_]+\})/)
          .map((part) => {
            const m = /^\{([a-z0-9_]+)\}$/.exec(part)
            if (!m) return escape(part)
            slots.push(m[1])
            return '(.{1,80}?)'
          })
          .join('')
        const m = new RegExp(`^${pattern}[.!?]*$`, 'iu').exec(raw)
        if (!m) continue
        const values = Object.fromEntries(slots.map((n, i) => [n, m[i + 1].trim()]))
        // More than a plain value (", then …", "and …") is for the agent.
        if (
          Object.values(values).some(
            (v) => /[,;:]\s/.test(v) || /(?:^| )(?:and|then|but|si|apoi|dar) /.test(`${plain(v)} `)
          )
        )
          continue
        found.push({ recipe, values })
      }
      if (found.length !== 1) return null
      const only = found[0]
      return only.recipe.inputs.every((i) => only.values[i.name] || i.default) ? only : null
    }
  }
}
