// Runs one avatar: the bloub engine has no clock of its own, so this loop
// samples it and paints the frame. A still avatar draws one frame and stops.
import { BotEngine, type Look } from './bloub/engine'
import { botState, faceOf, finishOf, type AvatarState } from './look'
import { mountFrame } from './paint'

export interface AvatarHandle {
  setColor(color: string): void
  setState(state: AvatarState): void
  setFollow(follow: boolean): void
  destroy(): void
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
  options: { name: string; color: string; state: AvatarState; follow: boolean; still: boolean }
): AvatarHandle {
  const face = faceOf(options.name)
  const finish = finishOf(options.name)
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
