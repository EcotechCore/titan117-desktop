// Small shared pieces: icons and Titan's eyes.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { attachAvatar, type AvatarHandle } from './avatar/live'
import type { AvatarState } from './avatar/look'

const PATHS: Record<string, string> = {
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  x: 'M6 6l12 12M18 6L6 18',
  // Ask about the screen (decisions §80): a screen with a crop's corners.
  screen: 'M3 5h18v12H3zM8 21h8M12 17v4M7 9V8h1M17 9V8h-1M7 13v1h1M17 13v1h-1',
  send: 'M5 12h14M13 6l6 6-6 6',
  stop: 'M7 7h10v10H7z',
  tasks: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  shield: 'M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z',
  chip: 'M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3M7 7h10v10H7z',
  code: 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16',
  folder: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
  panel: 'M4 5h16v14H4zM15 5v14',
  // Layout v2's toolbar (decisions §67).
  sidebar: 'M4 5h16v14H4zM9 5v14',
  back: 'M15 6l-6 6 6 6',
  forward: 'M9 6l6 6-6 6',
  search: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM20 20l-4.5-4.5',
  lock: 'M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z',
  up: 'M12 19V5M6 11l6-6 6 6',
  file: 'M7 3h7l5 5v13H7zM14 3v5h5',
  down: 'M12 4v12M6 11l6 6 6-6M5 20h14',
  chevron: 'M6 9l6 6 6-6',
  brain:
    'M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 5 3 3 0 0 0 2 5 3 3 0 0 0 6 1V5a2 2 0 0 0-3-1zM15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 5 3 3 0 0 1-2 5 3 3 0 0 1-6 1',
  plug: 'M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4',
  mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  speaker: 'M4 9h4l5-4v14l-5-4H4zM17 9a4 4 0 0 1 0 6M19.5 6.5a8 8 0 0 1 0 11',
  flag: 'M5 21V4M5 4h11l-2 4 2 4H5',
  pause: 'M8 5v14M16 5v14',
  play: 'M7 5l12 7-12 7z',
  phone: 'M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2',
  // Sidebar apps' icons (titan.json "icon").
  app: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  users:
    'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 3.5a4 4 0 0 1 0 7M18 14a6 6 0 0 1 4 7',
  box: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h4',
  mail: 'M3 6h18v12H3zM3 7l9 6 9-6',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v5M16 3v5',
  chart: 'M4 20V4M4 20h16M8 16v-5M12 16V8M16 16v-8',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  truck:
    'M3 6h11v10H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  tag: 'M3 12V4h8l10 10-8 8zM7.5 7.5h.01',
  book: 'M4 5a2 2 0 0 1 2-2h14v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h8',
  globe:
    'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z'
}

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
  mic: 'ring'
}

export function Icon({ name }: { name: keyof typeof PATHS }): React.JSX.Element {
  const motion = MOTION[name] ?? 'pop'
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      aria-hidden="true"
      data-icon={name}
      data-motion={motion}
    >
      <path d={PATHS[name]} pathLength={motion === 'redraw' ? 1 : undefined} />
    </svg>
  )
}

/** `awake`: tomato and looking around (welcome screens); `working`: the thinking dots. */
export type EyesState = AvatarState

const EYES_INK = '#1f1f1f'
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
  const titanMark = color === undefined
  const shown = titanMark ? (state === 'idle' && !hover ? EYES_INK : EYES_TITAN) : color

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
