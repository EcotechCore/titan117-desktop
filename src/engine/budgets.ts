/**
 * Budgets and limits on every task (guardrails §4, feature 4.8): time, cost
 * and loop detection. When one is reached the task stops and says why; the
 * user decides whether to carry on. Credits replace dollars in phase 2.
 *
 * No limit on steps (decisions §116): an agent takes as many as the work needs,
 * and what stops a task is the user's money. A caller may still give one (a
 * test, a benchmark).
 */
import { CREDITS_PER_USD, type ToolCall } from '../shared/protocol'

export interface Budget {
  /** Only when a caller sets one; no task has one by default (decisions §116). */
  maxSteps?: number
  maxSeconds: number
  /** Provider cost in US dollars; local models cost nothing. */
  maxCostUsd: number
  /** The same call, with the same input, this many times in a row is a loop. */
  maxRepeats: number
}

export const DEFAULT_BUDGET: Budget = {
  maxSeconds: 15 * 60,
  maxCostUsd: 0.5,
  maxRepeats: 3
}

/** Deep research (16.8, decisions §44): many searches and pages, so more time and money. */
export const RESEARCH_BUDGET: Budget = {
  maxSeconds: 30 * 60,
  maxCostUsd: 2,
  maxRepeats: 3
}

/**
 * A task that uses the desktop (decisions §89.8): every click is a step, so it gets more
 * time. What it may spend is the user's limit for one computer-use task
 * ($1 unless they chose another), asked about when it is reached, on top of §72's limits.
 */
export const COMPUTER_SECONDS = 45 * 60

export interface BudgetMeter {
  /** Call before each model step. Returns why the task must stop, or null. */
  beforeStep(): string | null
  addCost(usd: number): void
  /** Call for each tool call. Returns why the task must stop, or null. */
  onToolCall(call: ToolCall): string | null
  /** The task turned out to need more room (it uses the desktop): time only grows. */
  widen(more: { maxSeconds: number; maxCostUsd: number }): void
  /** Time spent waiting for the user doesn't count. */
  pause(): void
  resume(): void
  readonly steps: number
  readonly costUsd: number
}

function stable(value: unknown): string {
  if (value && typeof value === 'object' && !Array.isArray(value))
    return `{${Object.keys(value)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${stable((value as Record<string, unknown>)[k])}`)
      .join(',')}}`
  if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`
  return JSON.stringify(value)
}

export function createBudgetMeter(from: Budget, now: () => number = Date.now): BudgetMeter {
  let budget = from
  let steps = 0
  let costUsd = 0
  let activeMs = 0
  let since: number | null = now()
  let lastCall = ''
  let repeats = 0

  function elapsed(): number {
    return activeMs + (since === null ? 0 : now() - since)
  }

  return {
    beforeStep() {
      if (budget.maxSteps !== undefined && steps >= budget.maxSteps)
        return `Stopped after ${budget.maxSteps} steps, the limit for one task.`
      if (elapsed() > budget.maxSeconds * 1000)
        return `Stopped after ${Math.round(budget.maxSeconds / 60)} minutes, the time limit for one task.`
      if (costUsd >= budget.maxCostUsd)
        return `Stopped at $${costUsd.toFixed(2)} (${Math.ceil(costUsd * CREDITS_PER_USD)} credits), the cost limit for one task.`
      steps += 1
      return null
    },
    addCost(usd) {
      if (Number.isFinite(usd) && usd > 0) costUsd += usd
    },
    onToolCall(call) {
      const key = `${call.name}:${stable(call.input)}`
      repeats = key === lastCall ? repeats + 1 : 1
      lastCall = key
      return repeats >= budget.maxRepeats
        ? `Stopped: the agent repeated the same step ${budget.maxRepeats} times (${call.name}).`
        : null
    },
    widen(more) {
      budget = {
        ...budget,
        maxSeconds: Math.max(budget.maxSeconds, more.maxSeconds),
        maxCostUsd: more.maxCostUsd
      }
    },
    pause() {
      if (since !== null) {
        activeMs += now() - since
        since = null
      }
    },
    resume() {
      if (since === null) since = now()
    },
    get steps() {
      return steps
    },
    get costUsd() {
      return costUsd
    }
  }
}
