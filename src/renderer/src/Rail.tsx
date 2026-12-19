// Layout v3's icon column (decisions §86.4), shared by every screen: Chats with
// Titan's face, Automations, Recordings, Apps, Library, the pinned sidebar apps
// and More; Marketplace, credits, Help, Settings and the account at the foot.
// Each icon has a tooltip and §84's press and movement (feel.css). Below the
// line: pinned sidebar apps and More's screens, in your order. Right-click a
// pin to unpin or move it, or one of More's items to pin it; drag to reorder.
import { useEffect, useRef, useState } from 'react'

import {
  MORE_ITEMS,
  pinActive,
  railActive,
  railTarget,
  screenPin,
  tileColor,
  type RailId
} from './frame-lib'
import type { SidebarAppInfo } from './SidebarApp'
import type { View } from './state'
import { hasIcon } from './icons'
import { Eyes, Icon, type EyesState } from './ui'

const TITAN = '#ff6347'

type Menu = 'more' | 'help' | null

/** The right-click menu: on a pin, or on one of More's items. */
interface Ctx {
  id: string
  x: number
  y: number
}

/** The microphone near the foot of the column. A long press (half a second) types instead. */
function TalkButton({
  talking,
  talkKey,
  onTalk
}: {
  talking: boolean
  talkKey: string | null
  onTalk(typeInstead: boolean): void
}): React.JSX.Element {
  const held = useRef<ReturnType<typeof setTimeout> | null>(null)
  const long = useRef(false)
  const release = (): void => {
    if (held.current) clearTimeout(held.current)
    held.current = null
  }
  const tip = talkKey ? `Talk to Titan · ${talkKey}` : 'Talk to Titan'
  return (
    <button
      className={talking ? 'rail-btn on rail-talk' : 'rail-btn rail-talk'}
      aria-label={`${tip}. Right-click to type instead`}
      aria-pressed={talking}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        long.current = false
        release()
        held.current = setTimeout(() => {
          long.current = true
          onTalk(true)
        }, 500)
      }}
      onPointerUp={release}
      onPointerLeave={release}
      onClick={() => {
        if (long.current) {
          long.current = false
          return
        }
        onTalk(false)
      }}
      onContextMenu={(e) => {
        e.preventDefault()
        release()
        onTalk(true)
      }}
    >
      <Icon name="mic" />
      <span className="rail-tip" aria-hidden="true">
        {tip}
        <br />
        Right-click: type instead
      </span>
    </button>
  )
}

export function Rail({
  view,
  titan,
  waiting,
  apps,
  pins,
  plan,
  onView,
  onPin,
  onUnpin,
  onMove,
  onReport,
  talking,
  talkKey,
  onTalk
}: {
  /** Titan is listening (the Talk button is lit). */
  talking: boolean
  /** The talk key's label when it is on, for the tooltip; null when off. */
  talkKey: string | null
  /** The Talk button (decisions §100.6): listen, or Type instead (right-click, long press). */
  onTalk(typeInstead: boolean): void
  view: View
  /** Titan's face: idle, working or needs you. */
  titan: EyesState
  /** Approvals waiting: the gradient count on Chats. */
  waiting: number
  /** Every sidebar app (pinned or not). */
  apps: SidebarAppInfo[]
  /** What is pinned below the line, in order: `app:<id>` and `screen:<kind>`. */
  pins: string[]
  /** The plan's name when signed in, for the credits tooltip. */
  plan: string | null
  onView(view: View): void
  onPin(id: string): void
  onUnpin(id: string): void
  /** Move a pin to a place in the order. */
  onMove(id: string, to: number): void
  onReport(): void
}): React.JSX.Element {
  const lit = pinActive(view, pins)
  const active = lit ?? railActive(view)
  const [menu, setMenu] = useState<Menu>(null)
  const [ctx, setCtx] = useState<Ctx | null>(null)
  const [drag, setDrag] = useState<{ id: string; over: number | null } | null>(null)

  // A click anywhere else, or Esc, closes an open menu.
  useEffect(() => {
    if (!menu && !ctx) return
    const onDown = (e: MouseEvent): void => {
      const target = e.target as Element
      if (!target.closest?.('.rail-ctx')) setCtx(null)
      if (!target.closest?.('.rail-menu-wrap') && !target.closest?.('.rail-ctx')) setMenu(null)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') {
        setMenu(null)
        setCtx(null)
      }
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu, ctx])

  const byId = new Map(apps.map((a) => [`app:${a.id}`, a]))
  const shown = pins.filter((id) => byId.has(id) || screenPin(id))
  const unpinnedApps = apps.filter((a) => !pins.includes(`app:${a.id}`))
  const openCtx = (e: React.MouseEvent, id: string): void => {
    e.preventDefault()
    setCtx({ id, x: e.clientX, y: e.clientY })
  }
  const titleOf = (id: string): string => byId.get(id)?.title ?? screenPin(id)?.title ?? id

  const go = (id: RailId): void => {
    const to = railTarget(id)
    setMenu(null)
    if (to) onView(to)
  }
  const cls = (id: string): string => (active === id ? 'rail-btn on' : 'rail-btn')
  const chatsOn = active === 'chats'

  const button = (
    id: RailId,
    label: string,
    icon: Parameters<typeof Icon>[0]['name']
  ): React.JSX.Element => (
    <button
      className={cls(id)}
      aria-label={label}
      aria-current={active === id ? 'page' : undefined}
      onClick={() => go(id)}
    >
      <Icon name={icon} />
      <span className="rail-tip" aria-hidden="true">
        {label}
      </span>
    </button>
  )

  return (
    <nav className={ctx || drag ? 'rail rail-busy' : 'rail'} aria-label="Screens">
      <button
        className={cls('chats')}
        aria-label={waiting ? `Chats, ${waiting} need you` : 'Chats'}
        aria-current={chatsOn ? 'page' : undefined}
        onClick={() => go('chats')}
      >
        {/* Titan's own face: tomato when Chats is open or something works (§86.4.1). */}
        <Eyes state={titan} color={chatsOn || titan !== 'idle' ? TITAN : undefined} />
        {waiting > 0 && <span className="rail-count">{waiting > 99 ? '99+' : waiting}</span>}
        <span className="rail-tip" aria-hidden="true">
          {waiting ? `Chats · ${waiting} need${waiting === 1 ? 's' : ''} you` : 'Chats'}
        </span>
      </button>
      {button('automations', 'Automations', 'calendar')}
      {button('recordings', 'Recordings', 'video')}
      {button('apps', 'Apps', 'app')}
      {button('library', 'Library', 'library')}

      <span className="rail-line" aria-hidden="true" />

      <div
        className="rail-pins"
        onDragOver={(e) => {
          if (drag) e.preventDefault()
        }}
        onDrop={(e) => {
          e.preventDefault()
          if (drag && drag.over !== null) onMove(drag.id, drag.over)
          setDrag(null)
        }}
      >
        {shown.map((id, i) => {
          const app = byId.get(id)
          const screen = screenPin(id)
          const title = titleOf(id)
          const before = drag && drag.over === i && drag.id !== id
          return (
            <button
              key={id}
              className={`${cls(id)}${drag?.id === id ? ' rail-dragging' : ''}${before ? ' rail-drop' : ''}`}
              aria-label={`${title} (pinned)`}
              aria-current={active === id ? 'page' : undefined}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.effectAllowed = 'move'
                e.dataTransfer.setData('text/plain', id)
                setMenu(null)
                setCtx(null)
                setDrag({ id, over: null })
              }}
              onDragOver={(e) => {
                if (!drag) return
                e.preventDefault()
                // The upper half of a pin drops before it, the lower half after.
                const box = e.currentTarget.getBoundingClientRect()
                const at = e.clientY < box.top + box.height / 2 ? i : i + 1
                const to = at > shown.indexOf(drag.id) ? at - 1 : at
                if (drag.over !== to) setDrag({ id: drag.id, over: to })
              }}
              onDragEnd={() => setDrag(null)}
              onContextMenu={(e) => openCtx(e, id)}
              onClick={() => {
                setMenu(null)
                if (app) onView({ kind: 'sidebar-app', id: app.id })
                else if (screen) onView(screen.view)
              }}
            >
              {app ? (
                <span className="rail-tile" style={{ background: tileColor(app.id) }}>
                  {hasIcon(app.icon) ? (
                    <Icon name={app.icon} />
                  ) : (
                    <span className="rail-tile-letters">{app.title.slice(0, 2)}</span>
                  )}
                </span>
              ) : (
                <Icon name={screen!.icon} />
              )}
              {app?.error && <span className="rail-dot" aria-label="reported an error" />}
              <span className="rail-tip" aria-hidden="true">
                {title}
              </span>
            </button>
          )
        })}
      </div>

      <div className="rail-menu-wrap">
        <button
          className={cls('more')}
          aria-label="More"
          aria-haspopup="menu"
          aria-expanded={menu === 'more'}
          onClick={() => setMenu(menu === 'more' ? null : 'more')}
        >
          <Icon name="more" />
          {menu !== 'more' && (
            <span className="rail-tip" aria-hidden="true">
              More
            </span>
          )}
        </button>
        {menu === 'more' && (
          <div className="menu rail-menu" role="menu" aria-label="More screens">
            {MORE_ITEMS.map((m) => {
              const id = `screen:${m.view.kind}`
              const pinned = pins.includes(id)
              return (
                <div key={m.title} className="rail-more-row">
                  <button
                    role="menuitem"
                    onClick={() => {
                      setMenu(null)
                      onView(m.view)
                    }}
                    onContextMenu={(e) => openCtx(e, id)}
                  >
                    <Icon name={m.icon} /> {m.title}
                  </button>
                  <button
                    className={pinned ? 'rail-pin-btn on' : 'rail-pin-btn'}
                    aria-label={pinned ? `Unpin ${m.title}` : `Pin ${m.title} to the column`}
                    title={pinned ? 'Unpin' : 'Pin to the column'}
                    onClick={() => (pinned ? onUnpin(id) : onPin(id))}
                  >
                    <Icon name="pin" />
                  </button>
                </div>
              )
            })}
            {unpinnedApps.length > 0 && <p className="rail-menu-head">Apps not pinned</p>}
            {unpinnedApps.map((a) => (
              <div key={a.id} className="rail-more-row">
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenu(null)
                    onView({ kind: 'sidebar-app', id: a.id })
                  }}
                  onContextMenu={(e) => openCtx(e, `app:${a.id}`)}
                >
                  <span className="rail-mini-tile" style={{ background: tileColor(a.id) }} />{' '}
                  {a.title}
                </button>
                <button
                  className="rail-pin-btn"
                  aria-label={`Pin ${a.title} to the column`}
                  title="Pin to the column"
                  onClick={() => onPin(`app:${a.id}`)}
                >
                  <Icon name="pin" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <span className="rail-fill" />

      {/* Talk (decisions §100.6): opens the talk bar, key or no key. Right-click or a long
          press: Type instead. */}
      <TalkButton talking={talking} talkKey={talkKey} onTalk={onTalk} />

      {button('marketplace', 'Marketplace', 'store')}
      <button
        className={cls('credits')}
        aria-label="Plan and credits"
        onClick={() => go('credits')}
      >
        <Icon name="card" />
        <span className="rail-tip" aria-hidden="true">
          {plan ? `${plan} · plan and credits` : 'Plan and credits'}
        </span>
      </button>
      <div className="rail-menu-wrap">
        <button
          className="rail-btn"
          aria-label="Help"
          aria-haspopup="menu"
          aria-expanded={menu === 'help'}
          onClick={() => setMenu(menu === 'help' ? null : 'help')}
        >
          <Icon name="help" />
          {menu !== 'help' && (
            <span className="rail-tip" aria-hidden="true">
              Help
            </span>
          )}
        </button>
        {menu === 'help' && (
          <div className="menu rail-menu rail-menu-up" role="menu" aria-label="Help">
            <button
              role="menuitem"
              onClick={() => {
                setMenu(null)
                onView({ kind: 'settings', page: 'keyboard' })
              }}
            >
              <Icon name="keyboard" /> Keyboard shortcuts
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setMenu(null)
                onView({ kind: 'setup' })
              }}
            >
              <Icon name="check" /> Setup checklist and health
            </button>
            <button
              role="menuitem"
              onClick={() => {
                setMenu(null)
                onReport()
              }}
            >
              <Icon name="flag" /> Report a problem
            </button>
          </div>
        )}
      </div>
      {button('settings', 'Settings', 'gear')}
      {ctx && (
        <div
          className="menu rail-ctx"
          role="menu"
          aria-label={titleOf(ctx.id)}
          style={{ left: ctx.x + 4, top: Math.min(ctx.y, window.innerHeight - 150) }}
        >
          {shown.includes(ctx.id) ? (
            <>
              <button
                role="menuitem"
                onClick={() => {
                  setCtx(null)
                  onUnpin(ctx.id)
                }}
              >
                <Icon name="pin" /> Unpin {titleOf(ctx.id)}
              </button>
              {shown.indexOf(ctx.id) > 0 && (
                <button
                  role="menuitem"
                  onClick={() => {
                    setCtx(null)
                    onMove(ctx.id, shown.indexOf(ctx.id) - 1)
                  }}
                >
                  <Icon name="up" /> Move up
                </button>
              )}
              {shown.indexOf(ctx.id) < shown.length - 1 && (
                <button
                  role="menuitem"
                  onClick={() => {
                    setCtx(null)
                    onMove(ctx.id, shown.indexOf(ctx.id) + 1)
                  }}
                >
                  <Icon name="below" /> Move down
                </button>
              )}
            </>
          ) : (
            <button
              role="menuitem"
              onClick={() => {
                setCtx(null)
                setMenu(null)
                onPin(ctx.id)
              }}
            >
              <Icon name="pin" /> Pin {titleOf(ctx.id)} to the column
            </button>
          )}
        </div>
      )}
      <span className="rail-line" aria-hidden="true" />
      <button className={cls('account')} aria-label="Your account" onClick={() => go('account')}>
        <span className="rail-avatar">
          <Icon name="user" />
        </span>
        <span className="rail-tip" aria-hidden="true">
          Your account
        </span>
      </button>
    </nav>
  )
}
