// Runs one avatar: the bloub engine has no clock of its own, so this loop
// samples it and paints the frame. A still avatar draws one frame and stops.
import { BotEngine, type Look } from './bloub/engine'
import { EXPRESSION_BY_ID } from './bloub/expressions'
import { SHAPE_BY_ID } from './bloub/skins'
import { botState, faceOf, finishOf, type AvatarState, type Finish } from './look'
import { mountFrame } from './paint'

export interface AvatarHandle {
  setColor(color: string): void
  setState(state: AvatarState): void
  setFollow(follow: boolean): void
  /** Change the shape, expression and finish of an avatar built by the user; they morph. */
  setLook(look: AvatarLook): void
  destroy(): void
}

/** A face chosen in the avatar builder instead of the one from the agent's name. */
export interface AvatarLook {
  shape: string
  expression: string
  finish: Finish
}

function lookAt(nx: number, ny: number): Look {
  const clamp = (n: number): number => (n < -1 ? -1 : n > 1 ? 1 : n)
  return {
    yaw: -26 + clamp(nx) * 16,
    pitch: 10 - clamp(ny) * 13,
    mix: 1,
    spin: 0,
    wander: 0
  }
}

export function attachAvatar(
  svg: SVGSVGElement,
  options: {
    name: string
    color: string
    state: AvatarState
    follow: boolean
    still: boolean
    look?: AvatarLook
  }
): AvatarHandle {
  const look = options.look
  const face = look
    ? {
        radii: SHAPE_BY_ID.get(look.shape)?.radii ?? null,
        expression: EXPRESSION_BY_ID.get(look.expression) ?? null
      }
    : faceOf(options.name)
  let finish = look ? look.finish : finishOf(options.name)
  const engine = new BotEngine(100, botState(options.state), face.radii, face.expression)
  const painter = mountFrame(svg)
  let color = options.color
  let follow = options.follow && !options.still
  const still = options.still
  let clock = still ? 0.35 : 0
  let last = 0
  let raf = 0

  const paint = (): void => painter.paint(engine.sample(clock), color, finish)

  const tick = (now: number): void => {
    const dt = last ? Math.min((now - last) / 1000, 0.05) : 0
    last = now
    if (!still) clock += dt
    paint()
    raf = requestAnimationFrame(tick)
  }

  const onMove = (event: PointerEvent): void => {
    if (!follow || event.pointerType === 'touch') return
    const box = svg.getBoundingClientRect()
    if (box.width < 1 || box.height < 1) return
    const nx = (event.clientX - (box.left + box.width / 2)) / (box.width / 2)
    const ny = (event.clientY - (box.top + box.height / 2)) / (box.height / 2)
    engine.setLook(lookAt(nx, ny), clock)
  }
  const onLeave = (): void => {
    if (follow) engine.setLook(null, clock)
  }

  if (!still) {
    raf = requestAnimationFrame(tick)
    window.addEventListener('pointermove', onMove)
    document.addEventListener('pointerleave', onLeave)
  } else paint()

  return {
    setColor(next) {
      color = next
      if (still) paint()
    },
    setState(next) {
      engine.setState(botState(next), clock)
      if (still) paint()
    },
    setLook(next) {
      // A still face has no clock to morph with, so it takes the new look at once.
      const at = still ? clock - 100 : clock
      engine.setShape(SHAPE_BY_ID.get(next.shape)?.radii ?? null, at)
      engine.setExpression(EXPRESSION_BY_ID.get(next.expression) ?? null, at)
      finish = next.finish
      if (still) paint()
    },
    setFollow(next) {
      follow = next && !still
      if (!follow) engine.setLook(null, clock)
    },
    destroy() {
      cancelAnimationFrame(raf)
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerleave', onLeave)
    }
  }
}
