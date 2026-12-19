// Small shared pieces: icons and Titan's eyes.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'

import { attachAvatar, type AvatarHandle } from './avatar/live'
import type { AvatarState } from './avatar/look'
import { ICONS, type IconName } from './icons'
import { currentTheme, onThemeChange } from './theme-lib'

/**
 * How an icon answers the pointer when its button is hovered (decisions §84, feel.css).
 * Icons not named here pop.
 */
const MOTION: Partial<Record<string, string>> = {
  check: 'redraw',
  send: 'nudge',
  forward: 'nudge',
  back: 'nudge',
  play: 'nudge',
  up: 'lift',
  down: 'lift',
  chevron: 'lift',
  search: 'wiggle',
  file: 'shuffle',
  mail: 'shuffle',
  receipt: 'shuffle',
  x: 'turn',
  globe: 'turn',
  flag: 'ring',
  speaker: 'ring',
  mic: 'ring',
  bell: 'ring',
  gear: 'turn'
}

export function Icon({ name }: { name: IconName }): React.JSX.Element {
  const motion = MOTION[name] ?? 'pop'
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-icon={name}
      data-motion={motion}
    >
      {ICONS[name].map(([tag, attrs], i) => {
        const Tag = tag as 'path'
        return (
          <Tag
            key={i}
            {...(attrs as React.SVGProps<SVGPathElement>)}
            pathLength={motion === 'redraw' ? 1 : undefined}
          />
        )
      })}
    </svg>
  )
}

/** `awake`: tomato and looking around (welcome screens); `working`: the thinking dots. */
export type EyesState = AvatarState

/** Titan's mark at rest: the page's ink, so it shows on light and dark alike (§98). */
const EYES_INK = { light: '#1f1f1f', dark: '#ececef' } as const
const EYES_TITAN = '#ff6347'

/**
 * An agent's face (the bloub engine, MIT). The body is that agent's colour.
 * Titan's own mark, when no colour is passed, stays ink at rest and tomato
 * on hover, while working, and while waiting. The eyes are drawn larger than
 * the body and can extend past it. Large ones follow the pointer. Still under
 * reduced motion.
 */
export function Eyes({
  state,
  size = 'small',
  color,
  name = 'Titan',
  still = false
}: {
  state: EyesState
  size?: 'small' | 'chip' | 'large'
  /** Body colour. Omitted for Titan's toolbar mark (ink, tomato when active). */
  color?: string
  /** Picks the shape and the resting expression. Titan is the angry circle. */
  name?: string
  /** Draw one frame and stop. Used where many faces are on screen at once. */
  still?: boolean
}): React.JSX.Element {
  const host = useRef<HTMLSpanElement>(null)
  const face = useRef<SVGSVGElement | null>(null)
  const bot = useRef<AvatarHandle | null>(null)
  const [hover, setHover] = useState(false)
  const theme = useSyncExternalStore(onThemeChange, currentTheme)
  const titanMark = color === undefined
  const shown = titanMark ? (state === 'idle' && !hover ? EYES_INK[theme] : EYES_TITAN) : color

  // The drawing lives outside React. A render would otherwise wipe the shapes
  // the painter added, so this puts the same svg back before the browser paints.
  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    if (!face.current) {
      const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      node.setAttribute('aria-hidden', 'true')
      face.current = node
    }
    if (face.current.parentNode !== el) el.appendChild(face.current)
  })

  useEffect(() => {
    const node = face.current
    if (!node) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
    const hold = still || reduced
    const b = attachAvatar(node, {
      name,
      color: shown,
      state,
      follow: size === 'large' && !hold,
      still: hold
    })
    bot.current = b
    return () => {
      b.destroy()
      bot.current = null
    }
    // The face is created once; colour, state and pointer-follow update below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, size, still])

  useEffect(() => {
    const b = bot.current
    if (!b) return
    b.setColor(shown)
    b.setState(state)
    b.setFollow(size === 'large')
  }, [state, shown, size])

  return (
    <span
      ref={host}
      className={`eyes eyes-${size} eyes-${state}`}
      role="img"
      aria-label={name}
      onMouseEnter={() => setHover(true)}
      onMouseLeave={() => setHover(false)}
    />
  )
}
