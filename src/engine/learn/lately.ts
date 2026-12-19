/**
 * The Learning screen's top line (decisions §100.1): what Titan learned lately, for example
 * "Learned 3 things this week", with each one listed. Each thing is counted once: by its
 * kind and id, whatever changed in it since.
 */
export const LATELY_DAYS = 7
const DAY_MS = 86_400_000

export type LearnedKind = 'memory' | 'note' | 'task' | 'skill'

export interface LearnedThing {
  kind: LearnedKind
  /** The memory's, note's or learned task's id, or the skill's name. */
  id: string
  text: string
  at: number
}

export interface Lately {
  days: number
  things: LearnedThing[]
  /** "Learned 3 things this week", or "Nothing new learned this week". */
  line: string
}

export function learnedLately(all: LearnedThing[], now: number, days = LATELY_DAYS): Lately {
  const since = now - days * DAY_MS
  const seen = new Set<string>()
  const things = all
    .filter((t) => t.at >= since && t.at <= now + DAY_MS)
    .sort((a, b) => b.at - a.at)
    .filter((t) => {
      const key = `${t.kind}:${t.id}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .slice(0, 50)
  const when = days === 7 ? 'this week' : `in the last ${days} days`
  const line = things.length
    ? `Learned ${things.length} thing${things.length === 1 ? '' : 's'} ${when}`
    : `Nothing new learned ${when}`
  return { days, things, line }
}
