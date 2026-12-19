// The Learning screen (decisions §100.1): its tabs, which tab a screen opens on, and the
// app notes grouped by app. No React here, so the tests can run it in Node.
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
