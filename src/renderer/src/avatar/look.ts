// Which face an agent wears. Titan stays the angry circle. Everyone else gets a
// stable shape and expression from their name, and the body's colour is the
// one already stored on the agent.
import { EXPRESSION_BY_ID, type BotExpression, type ExpressionId } from './bloub/expressions'
import { SHAPE_BY_ID, type ShapeId } from './bloub/skins'
import type { StateId } from './bloub/states'

const SHAPES: ShapeId[] = [
  'cercle',
  'galet',
  'squircle',
  'capsule',
  'triangle',
  'hexagone',
  'nuage',
  'goutte'
]

/** How the body is finished. Titan stays flat. The others keep one, from the name. */
export type Finish = 'flat' | 'shade' | 'depth' | 'shadow' | 'glow'
const FINISHES: Finish[] = ['flat', 'shade', 'depth', 'shadow', 'glow']
const FACES: ExpressionId[] = [
  'colere',
  'attentif',
  'heureux',
  'curieux',
  'fier',
  'surpris',
  'neutre'
]

export type AvatarState = 'idle' | 'awake' | 'working' | 'needs-you' | 'done' | 'error' | 'offline'

const BOT_STATE: Record<AvatarState, StateId> = {
  idle: 'idle',
  awake: 'idle',
  working: 'thinking',
  'needs-you': 'notify',
  done: 'wink',
  error: 'alert',
  offline: 'sleep'
}

function hash(name: string): number {
  let h = 2166136261
  for (let i = 0; i < name.length; i++) {
    h ^= name.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function botState(state: AvatarState): StateId {
  return BOT_STATE[state]
}

/** The face that matches a task's status. */
export function stateOf(status: string): AvatarState {
  if (status === 'waiting') return 'needs-you'
  if (status === 'running') return 'working'
  if (status === 'error') return 'error'
  if (status === 'done') return 'done'
  return 'idle'
}

export function finishOf(name: string): Finish {
  if (!name || name === 'Titan') return 'flat'
  return FINISHES[(hash(name) >>> 16) % FINISHES.length]!
}

export function faceOf(name: string): { radii: number[] | null; expression: BotExpression | null } {
  if (!name || name === 'Titan') {
    return { radii: null, expression: EXPRESSION_BY_ID.get('colere') ?? null }
  }
  const h = hash(name)
  const shape = SHAPES[h % SHAPES.length]!
  const face = FACES[(h >>> 8) % FACES.length]!
  return {
    radii: SHAPE_BY_ID.get(shape)?.radii ?? null,
    expression: EXPRESSION_BY_ID.get(face) ?? null
  }
}
