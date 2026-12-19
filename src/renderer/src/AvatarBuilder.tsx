// Avatars you build for your chats (layout v3, decisions §86; faces §9): the
// bloub body (MIT) in a shape, colour, face and finish you pick. The builder,
// the Settings page that lists them, a picker for a chat's avatar and the face
// a chat shows. Kept on this laptop only (engine meta keys, never synced).
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

import {
  AVATAR_COLORS,
  AVATAR_FACES,
  AVATAR_FINISHES,
  AVATAR_SHAPES,
  MAX_AVATAR_NAME,
  MAX_AVATARS,
  NEW_AVATAR,
  avatarHex,
  avatarName,
  type AvatarDraft,
  type UserAvatar
} from '../../shared/avatars'
import { useAvatars } from './avatar/avatars-client'
import { attachAvatar, type AvatarHandle } from './avatar/live'
import type { AvatarState } from './avatar/look'
import type { EngineClient } from './engine'
import { Eyes, Icon } from './ui'

type FaceSize = 'chip' | 'small' | 'large' | 'xl'

function reducedMotion(): boolean {
  return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

function problem(error: unknown): string {
  return error instanceof Error ? error.message : 'That didn’t work. Try again.'
}

/**
 * One avatar you built, drawn by the bloub engine. Still under reduced motion.
 * Like `Eyes`, the drawing lives outside React.
 */
export function AvatarFace({
  look,
  size = 'chip',
  state = 'idle',
  still = false,
  label
}: {
  look: Pick<AvatarDraft, 'shape' | 'color' | 'face' | 'finish'>
  size?: FaceSize
  state?: AvatarState
  /** Draw one frame and stop: for lists with many faces. */
  still?: boolean
  /** The accessible name; without one the face is decoration. */
  label?: string
}): React.JSX.Element {
  const host = useRef<HTMLSpanElement>(null)
  const face = useRef<SVGSVGElement | null>(null)
  const bot = useRef<AvatarHandle | null>(null)
  const color = avatarHex(look.color)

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
    const hold = still || reducedMotion()
    const b = attachAvatar(node, {
      name: 'avatar',
      color,
      state,
      follow: (size === 'xl' || size === 'large') && !hold,
      still: hold,
      look: { shape: look.shape, expression: look.face, finish: look.finish }
    })
    bot.current = b
    return () => {
      b.destroy()
      bot.current = null
    }
    // Created once per size; colour, look and state update below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size, still])

  useEffect(() => {
    const b = bot.current
    if (!b) return
    b.setLook({ shape: look.shape, expression: look.face, finish: look.finish })
    b.setColor(color)
    b.setState(state)
  }, [look.shape, look.face, look.finish, color, state])

  return (
    <span
      ref={host}
      className={`av-face av-face-${size}`}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    />
  )
}

/**
 * A chat's face: the avatar you gave it, or its agent's own face. For the
 * chats list and the chat header.
 */
export function ChatAvatar({
  avatar,
  agent,
  agentColor,
  state = 'idle',
  size = 'chip',
  still = true
}: {
  avatar: UserAvatar | null
  agent: string
  agentColor: string
  state?: AvatarState
  size?: 'chip' | 'small' | 'large'
  still?: boolean
}): React.JSX.Element {
  if (avatar)
    return <AvatarFace look={avatar} size={size} state={state} still={still} label={avatar.name} />
  return <Eyes name={agent} color={agentColor} state={state} size={size} still={still} />
}

/** A row of choices as a radio group: arrows, Home and End move; one tab stop. */
function Choices<T extends string>({
  label,
  options,
  value,
  onChange,
  kind = 'chips',
  render
}: {
  label: string
  options: readonly { id: T; label: string }[]
  value: T
  onChange(next: T): void
  kind?: 'chips' | 'swatches'
  render?(id: T): React.ReactNode
}): React.JSX.Element {
  const group = useRef<HTMLDivElement>(null)
  const labelId = useId()

  const move = (event: React.KeyboardEvent, index: number): void => {
    const last = options.length - 1
    const to =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : -1
    if (to < 0) return
    event.preventDefault()
    onChange(options[to]!.id)
    group.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[to]?.focus()
  }

  return (
    <div className="av-field">
      <div className="av-label" id={labelId}>
        {label}
      </div>
      <div
        ref={group}
        className={kind === 'swatches' ? 'av-swatches' : 'av-chips'}
        role="radiogroup"
        aria-labelledby={labelId}
      >
        {options.map((o, i) => {
          const on = o.id === value
          return kind === 'swatches' ? (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              aria-label={o.label}
              title={o.label}
              tabIndex={on ? 0 : -1}
              className={`av-swatch${on ? ' on' : ''}`}
              style={{ '--av-swatch': avatarHex(o.id as never) } as React.CSSProperties}
              onClick={() => onChange(o.id)}
              onKeyDown={(e) => move(e, i)}
            >
              {on && <Icon name="check" />}
            </button>
          ) : (
            <button
              key={o.id}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on ? 0 : -1}
              className={`av-chip${on ? ' on' : ''}`}
              onClick={() => onChange(o.id)}
              onKeyDown={(e) => move(e, i)}
            >
              {render?.(o.id)}
              <span>{o.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

const PREVIEW_STATES = [
  { id: 'idle', label: 'Resting' },
  { id: 'working', label: 'Working' },
  { id: 'needs-you', label: 'Needs you' },
  { id: 'done', label: 'Done' }
] as const
type PreviewState = (typeof PREVIEW_STATES)[number]['id']

/** Build or change one avatar. Key it by the avatar's id so a new one starts fresh. */
export function AvatarBuilder({
  api,
  avatar = null,
  onSaved,
  onCancel,
  onDeleted
}: {
  api: EngineClient | null
  /** The avatar to change; null builds a new one. */
  avatar?: UserAvatar | null
  onSaved(avatar: UserAvatar): void
  onCancel(): void
  onDeleted?(id: string): void
}): React.JSX.Element {
  const { avatars, save, remove } = useAvatars(api)
  const [draft, setDraft] = useState<AvatarDraft>(() =>
    avatar
      ? {
          name: avatar.name,
          shape: avatar.shape,
          color: avatar.color,
          face: avatar.face,
          finish: avatar.finish
        }
      : { ...NEW_AVATAR, name: `Avatar ${avatars.length + 1}` }
  )
  const [preview, setPreview] = useState<PreviewState>('idle')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState(false)
  const nameId = useId()
  const name = avatarName(draft.name)
  const full = !avatar && avatars.length >= MAX_AVATARS
  const set = (part: Partial<AvatarDraft>): void => setDraft((d) => ({ ...d, ...part }))

  const submit = async (event?: React.FormEvent): Promise<void> => {
    event?.preventDefault()
    if (!name || busy || full) return
    setBusy(true)
    setError('')
    try {
      onSaved(await save({ ...draft, name }, avatar?.id))
    } catch (e) {
      setError(problem(e))
      setBusy(false)
    }
  }

  const drop = async (): Promise<void> => {
    if (!avatar || busy) return
    setBusy(true)
    setError('')
    try {
      await remove(avatar.id)
      onDeleted?.(avatar.id)
    } catch (e) {
      setError(problem(e))
      setBusy(false)
    }
  }

  return (
    <form
      className="av-builder"
      aria-label={avatar ? `Change ${avatar.name}` : 'Build an avatar'}
      onSubmit={(e) => void submit(e)}
      onKeyDown={(e) => {
        if (e.key !== 'Escape') return
        e.stopPropagation()
        if (confirm) setConfirm(false)
        else onCancel()
      }}
    >
      <div className="av-stage">
        <div className="av-stage-face">
          <AvatarFace
            look={draft}
            size="xl"
            state={preview}
            label={`Preview of ${name ?? 'your avatar'}`}
          />
        </div>
        <div className="av-stage-name">{name ?? 'Name it'}</div>
        <Choices<PreviewState>
          label="Preview"
          options={PREVIEW_STATES}
          value={preview}
          onChange={setPreview}
        />
      </div>

      <div className="av-controls">
        <div className="av-field">
          <label className="av-label" htmlFor={nameId}>
            Name
          </label>
          <input
            id={nameId}
            className="av-input"
            value={draft.name}
            maxLength={MAX_AVATAR_NAME}
            autoComplete="off"
            autoFocus
            spellCheck={false}
            placeholder="For example Ledger"
            onChange={(e) => set({ name: e.target.value })}
          />
        </div>
        <Choices
          label="Shape"
          options={AVATAR_SHAPES}
          value={draft.shape}
          onChange={(shape) => set({ shape })}
          render={(shape) => <AvatarFace look={{ ...draft, shape, face: 'neutre' }} still />}
        />
        <Choices
          label="Colour"
          kind="swatches"
          options={AVATAR_COLORS}
          value={draft.color}
          onChange={(color) => set({ color })}
        />
        <Choices
          label="Face"
          options={AVATAR_FACES}
          value={draft.face}
          onChange={(face) => set({ face })}
          render={(face) => <AvatarFace look={{ ...draft, face, finish: 'flat' }} still />}
        />
        <Choices
          label="Finish"
          options={AVATAR_FINISHES}
          value={draft.finish}
          onChange={(finish) => set({ finish })}
        />

        {full && (
          <p className="av-note">
            You can keep up to {MAX_AVATARS} avatars. Delete one to build another.
          </p>
        )}
        {error && (
          <p className="av-error" role="alert">
            {error}
          </p>
        )}

        <div className="av-actions">
          {avatar &&
            (confirm ? (
              <span className="av-confirm" role="group" aria-label="Delete this avatar?">
                <span>Delete {avatar.name}? Chats wearing it go back to their agent’s face.</span>
                <button type="button" className="btn" onClick={() => setConfirm(false)} autoFocus>
                  Keep
                </button>
                <button
                  type="button"
                  className="btn av-danger"
                  disabled={busy}
                  onClick={() => void drop()}
                >
                  Delete
                </button>
              </span>
            ) : (
              <button type="button" className="btn av-danger" onClick={() => setConfirm(true)}>
                Delete
              </button>
            ))}
          <span className="av-spacer" />
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={!name || busy || full}>
            <Icon name="check" />
            {avatar ? 'Save' : 'Save avatar'}
          </button>
        </div>
      </div>
    </form>
  )
}

/** Settings › Appearance › Avatars: your avatars as tiles, and the builder. */
export function AvatarsPage({ api }: { api: EngineClient | null }): React.JSX.Element {
  const { avatars, loaded } = useAvatars(api)
  const [editing, setEditing] = useState<UserAvatar | 'new' | null>(null)
  const full = avatars.length >= MAX_AVATARS

  return (
    <div className="av-page">
      {editing && (
        <section className="av-section">
          <h2 className="av-h">{editing === 'new' ? 'New avatar' : `Change ${editing.name}`}</h2>
          <div className="av-card">
            <AvatarBuilder
              key={editing === 'new' ? 'new' : editing.id}
              api={api}
              avatar={editing === 'new' ? null : editing}
              onSaved={() => setEditing(null)}
              onCancel={() => setEditing(null)}
              onDeleted={() => setEditing(null)}
            />
          </div>
        </section>
      )}
      <section className="av-section">
        <h2 className="av-h">
          Your avatars{' '}
          <span className="av-count">{loaded ? `${avatars.length} of ${MAX_AVATARS}` : ''}</span>
        </h2>
        <p className="av-help">
          Give a chat one of these instead of its agent’s face. They stay on this laptop and aren’t
          synced.
        </p>
        <div className="av-tiles">
          {avatars.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`av-tile${editing !== 'new' && editing?.id === a.id ? ' on' : ''}`}
              aria-label={`Change ${a.name}`}
              onClick={() => setEditing(a)}
            >
              <AvatarFace look={a} size="large" still />
              <span className="av-tile-name">{a.name}</span>
            </button>
          ))}
          <button
            type="button"
            className="av-tile av-tile-new"
            disabled={full}
            onClick={() => setEditing('new')}
          >
            <span className="av-plus">
              <Icon name="plus" />
            </span>
            <span className="av-tile-name">New avatar</span>
          </button>
        </div>
      </section>
    </div>
  )
}

/**
 * Choose a chat's avatar: its agent's own face, one of yours, or build a new
 * one. A popover: place it inside a `position: relative` box (or use
 * `AvatarPickerButton`). Esc or a click outside closes it.
 */
export function AvatarPicker({
  api,
  taskId,
  agent,
  agentColor,
  current,
  forAgent = false,
  onChange,
  onClose
}: {
  api: EngineClient | null
  taskId: string
  agent: string
  agentColor: string
  /**
   * Choose the agent's own icon instead of this chat's face (decisions §102.6): it shows
   * wherever that agent appears, except in a chat that has a face of its own.
   */
  forAgent?: boolean
  /** The chat's avatar id; when left out, the one the engine has for this chat. */
  current?: string | null
  onChange?(avatarId: string | null): void
  onClose(): void
}): React.JSX.Element {
  const { avatars, chats, agents, setChat, setAgent } = useAvatars(api)
  const chosen =
    current !== undefined ? current : forAgent ? (agents[agent] ?? null) : (chats[taskId] ?? null)
  const [building, setBuilding] = useState(false)
  const [error, setError] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const headId = useId()

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        e.preventDefault()
        if (building) setBuilding(false)
        else onClose()
      }
    }
    const onDown = (e: PointerEvent): void => {
      if (!building && box.current && !box.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onDown)
    }
  }, [building, onClose])

  useEffect(() => {
    if (building) return
    const first =
      box.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]') ??
      box.current?.querySelector<HTMLButtonElement>('[role="radio"]')
    first?.focus()
  }, [building])

  const pick = async (id: string | null): Promise<void> => {
    setError('')
    try {
      if (forAgent) await setAgent(agent, id)
      else await setChat(taskId, id)
      onChange?.(id)
      onClose()
    } catch (e) {
      setError(problem(e))
    }
  }

  const options: { id: string | null; label: string; avatar: UserAvatar | null }[] = [
    { id: null, label: forAgent ? `${agent}’s own face` : `${agent} (agent’s face)`, avatar: null },
    ...avatars.map((a) => ({ id: a.id, label: a.name, avatar: a }))
  ]

  const move = (event: React.KeyboardEvent, index: number): void => {
    const keys: Record<string, number> = {
      ArrowRight: 1,
      ArrowDown: 1,
      ArrowLeft: -1,
      ArrowUp: -1
    }
    const radios = box.current?.querySelectorAll<HTMLButtonElement>('[role="radio"]')
    if (!radios?.length) return
    let to = -1
    if (event.key in keys) to = (index + keys[event.key]! + radios.length) % radios.length
    else if (event.key === 'Home') to = 0
    else if (event.key === 'End') to = radios.length - 1
    if (to < 0) return
    event.preventDefault()
    radios[to]?.focus()
  }

  return (
    <div ref={box} className="av-pop" role="dialog" aria-labelledby={headId}>
      <div className="av-pop-head" id={headId}>
        {forAgent ? `${agent}’s icon` : 'Chat avatar'}
      </div>
      <div className="av-pop-list" role="radiogroup" aria-labelledby={headId}>
        {options.map((o, i) => {
          const on = o.id === chosen
          return (
            <button
              key={o.id ?? 'agent'}
              type="button"
              role="radio"
              aria-checked={on}
              tabIndex={on || (chosen === null && i === 0) ? 0 : -1}
              className={`av-pop-item${on ? ' on' : ''}`}
              onClick={() => void pick(o.id)}
              onKeyDown={(e) => move(e, i)}
            >
              <ChatAvatar avatar={o.avatar} agent={agent} agentColor={agentColor} />
              <span className="av-pop-name">{o.label}</span>
              {on && <Icon name="check" />}
            </button>
          )
        })}
      </div>
      {error && (
        <p className="av-error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="av-pop-build"
        disabled={avatars.length >= MAX_AVATARS}
        onClick={() => setBuilding(true)}
      >
        <Icon name="plus" />
        Build a new avatar…
      </button>

      {building && (
        <div className="av-modal" role="presentation">
          <div className="av-dialog" role="dialog" aria-modal="true" aria-label="Build an avatar">
            <AvatarBuilder
              api={api}
              onSaved={(a) => void pick(a.id)}
              onCancel={() => setBuilding(false)}
            />
          </div>
        </div>
      )}
    </div>
  )
}

/** A chat's face as a button that opens `AvatarPicker` under it. */
export function AvatarPickerButton({
  api,
  taskId,
  agent,
  agentColor,
  state = 'idle',
  forAgent = false
}: {
  api: EngineClient | null
  taskId: string
  agent: string
  agentColor: string
  state?: AvatarState
  /** The button changes the agent's own icon, not this chat's face (decisions §102.6). */
  forAgent?: boolean
}): React.JSX.Element {
  const { avatarOf, agentAvatar } = useAvatars(api)
  const [open, setOpen] = useState(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const avatar = forAgent ? agentAvatar(agent) : avatarOf(taskId, agent)
  return (
    <span className="av-anchor">
      <button
        ref={trigger}
        type="button"
        className="av-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={
          forAgent
            ? `${agent}’s icon: ${avatar ? avatar.name : 'its own face'}. Change`
            : `Chat avatar: ${avatar ? avatar.name : agent}. Change`
        }
        // The picker closes on a press outside it; this press toggles it instead.
        onPointerDown={(e) => open && e.stopPropagation()}
        onClick={() => setOpen((o) => !o)}
      >
        {/* Live, as the agent chip was: a still face in a state like error draws only its mark. */}
        <ChatAvatar
          avatar={avatar}
          agent={agent}
          agentColor={agentColor}
          state={state}
          still={false}
        />
      </button>
      {open && (
        <AvatarPicker
          api={api}
          taskId={taskId}
          agent={agent}
          agentColor={agentColor}
          forAgent={forAgent}
          onClose={() => {
            setOpen(false)
            trigger.current?.focus()
          }}
        />
      )}
    </span>
  )
}
