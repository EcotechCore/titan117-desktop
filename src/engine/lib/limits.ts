/**
 * Cost limits the user sets (decisions §72), in credits. What was spent is
 * what the provider said each call cost: credits, or the user's own
 * OpenRouter key. The user's own Anthropic, OpenAI and Google keys don't
 * report a price, so they can't be counted here.
 *
 * Checked before each step, so a step already running may go a little over.
 */
import type { Budget } from '../budgets'
import { CREDITS_PER_USD, type CostLimits } from '../../shared/protocol'
import { getMeta, setMeta, type Db } from './db'

export const NO_LIMITS: CostLimits = { task: null, scheduled: null, day: null }
/** A limit this big is no limit; smaller than one credit would stop everything. */
const MAX_LIMIT = 1_000_000

export class LimitError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'LimitError'
  }
}

export function checkLimits(input: unknown): CostLimits {
  const from = (input ?? {}) as Record<string, unknown>
  const one = (key: keyof CostLimits): number | null => {
    const value = from[key]
    if (value === null || value === undefined) return null
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > MAX_LIMIT)
      throw new LimitError('A limit is a whole number of credits, at least 1, or empty.')
    return value
  }
  return { task: one('task'), scheduled: one('scheduled'), day: one('day') }
}

export interface LimitService {
  get(): CostLimits
  set(next: CostLimits): void
  /** Spent today on this laptop, in US dollars of provider cost. */
  spentToday(): number
  spent(usd: number): void
  /** Why nothing more may be spent today, or null. */
  over(): string | null
  /** The budget for a run, with the user's own limit instead of ours. */
  budget(base: Budget, scheduled: boolean): Budget
}

export function createLimits(deps: { db: Db; now?: () => number }): LimitService {
  const { db } = deps
  const today = (): string => {
    const d = new Date((deps.now ?? Date.now)())
    return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
  }
  const get = (): CostLimits => ({
    ...NO_LIMITS,
    ...getMeta<Partial<CostLimits>>(db, 'costLimits', {})
  })
  const spentToday = (): number => {
    const saved = getMeta<{ day: string; usd: number } | null>(db, 'spentToday', null)
    return saved && saved.day === today() ? saved.usd : 0
  }

  return {
    get,
    set: (next) => setMeta(db, 'costLimits', next),
    spentToday,
    spent(usd) {
      if (Number.isFinite(usd) && usd > 0)
        setMeta(db, 'spentToday', { day: today(), usd: spentToday() + usd })
    },
    over() {
      const { day } = get()
      if (day === null || spentToday() * CREDITS_PER_USD < day) return null
      return `Your daily limit of ${day} credits on this laptop is reached. Raise it in Setup, use a local model, or carry on tomorrow.`
    },
    budget(base, scheduled) {
      const { task, scheduled: run } = get()
      // A scheduled run follows its own limit, and never more than a task's.
      const credits = scheduled ? Math.min(run ?? Infinity, task ?? Infinity) : (task ?? Infinity)
      return Number.isFinite(credits) ? { ...base, maxCostUsd: credits / CREDITS_PER_USD } : base
    }
  }
}
