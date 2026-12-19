// The Learning screen (decisions §100.1): its tabs, which tab a screen opens on, and the
// app notes grouped by app. No React here, so the tests can run it in Node.
import type { RecipeSaving } from '../../shared/protocol'
import type { View } from './state'

export type LearningTab = 'knows' | 'notes' | 'tasks' | 'skills' | 'past'

export const LEARNING_TABS: { id: LearningTab; label: string }[] = [
  { id: 'knows', label: 'What Titan knows' },
  { id: 'notes', label: 'App notes' },
  { id: 'tasks', label: 'Learned tasks' },
  { id: 'skills', label: 'Skills' },
  { id: 'past', label: 'Past tasks' }
]

/** The screens that are the Learning screen: Memory and Skills moved there from Settings. */
export function isLearningView(view: View): boolean {
  return view.kind === 'learning' || view.kind === 'memory' || view.kind === 'skills'
}

/** Which tab a screen opens on: Memory is What Titan knows, Skills is Skills. */
export function learningTab(view: View): LearningTab {
  if (view.kind === 'skills') return 'skills'
  if (view.kind === 'learning' && view.tab) return view.tab
  return 'knows'
}

export interface AppNoteView {
  id: string
  app: string
  label: string
  text: string
  createdAt: number
}

/** The notes grouped by app or site, in the order of their names. */
export function notesByApp(
  notes: AppNoteView[]
): { app: string; label: string; notes: AppNoteView[] }[] {
  const groups = new Map<string, { app: string; label: string; notes: AppNoteView[] }>()
  for (const note of notes) {
    const group = groups.get(note.app) ?? { app: note.app, label: note.label, notes: [] }
    group.notes.push(note)
    groups.set(note.app, group)
  }
  return [...groups.values()].sort((a, b) => a.label.localeCompare(b.label))
}

export type LearnedKind = 'memory' | 'note' | 'task' | 'skill'

export interface Lately {
  days: number
  line: string
  things: { kind: LearnedKind; id: string; text: string; at: number }[]
}

/** Where each thing learned lately is shown. */
export const LATELY_TAB: Record<LearnedKind, LearningTab> = {
  memory: 'knows',
  note: 'notes',
  task: 'tasks',
  skill: 'skills'
}

export const LATELY_LABEL: Record<LearnedKind, string> = {
  memory: 'Remembered',
  note: 'App note',
  task: 'Learned task',
  skill: 'Skill'
}

/**
 * "Remembered: …" under the message that said it (decisions §100.3): each preference goes
 * under the latest message of the user's sent before it was saved.
 */
export function rememberedUnder<M extends { createdAt: number }>(
  asks: { id: string; createdAt: number }[],
  remembered: M[]
): Map<string, M[]> {
  const sorted = [...asks].sort((a, b) => a.createdAt - b.createdAt)
  const out = new Map<string, M[]>()
  for (const memory of remembered) {
    const under = [...sorted].reverse().find((a) => a.createdAt <= memory.createdAt) ?? sorted[0]
    if (!under) continue
    out.set(under.id, [...(out.get(under.id) ?? []), memory])
  }
  return out
}

/** "2 minutes", from measured milliseconds. */
function time(ms: number): string {
  const one = (n: number, unit: string): string => `${n} ${unit}${n === 1 ? '' : 's'}`
  if (ms >= 3_600_000) return one(Math.round(ms / 360_000) / 10, 'hour')
  if (ms >= 60_000) return one(Math.round(ms / 60_000), 'minute')
  return one(Math.max(1, Math.round(ms / 1000)), 'second')
}

const money = (n: number): string => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`)

/** One learned task's numbers (decisions §101.8): only what was measured on this laptop. */
export function savingLine(s: RecipeSaving): string {
  const first = `${money(s.firstCostUsd)} the first time with AI`
  if (s.runs === 0) return `${first} · not run yet`
  const parts = [
    s.savedUsd >= 0.005 ? money(s.savedUsd) : '',
    s.savedMs >= 1000 ? time(s.savedMs) : ''
  ].filter(Boolean)
  const saved =
    s.right === 0 || !parts.length ? 'nothing saved yet' : `saved ${parts.join(' and ')}`
  const since = s.sinceCostUsd > 0 ? ` · ${money(s.sinceCostUsd)} spent on AI since` : ''
  return `${first} · ${s.runs} run${s.runs === 1 ? '' : 's'}, ${s.right} right · ${saved}${since}`
}
