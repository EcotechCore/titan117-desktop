// Layout v3's icon column (decisions §86.4), shared by every screen: Chats with
// Titan's face, Automations, Recordings, Apps, Library, the pinned sidebar apps
// and More; Marketplace, credits, Help, Settings and the account at the foot.
// Each icon has a tooltip and §84's press and movement (feel.css).
import { useEffect, useState } from 'react'

import { MORE_ITEMS, railActive, railTarget, tileColor, type RailId } from './frame-lib'
import type { SidebarAppInfo } from './SidebarApp'
import type { View } from './state'
import { hasIcon } from './icons'
import { Eyes, Icon, type EyesState } from './ui'

const TITAN = '#ff6347'

type Menu = 'more' | 'help' | null

export function Rail({
  view,
  titan,
  waiting,
  apps,
  plan,
  onView,
  onReport
}: {
  view: View
  /** Titan's face: idle, working or needs you. */
  titan: EyesState
  /** Approvals waiting: the gradient count on Chats. */
  waiting: number
  /** The sidebar apps, pinned in the column. */
  apps: SidebarAppInfo[]
  /** The plan's name when signed in, for the credits tooltip. */
  plan: string | null
  onView(view: View): void
  onReport(): void
}): React.JSX.Element {
  const active = railActive(view)
  const [menu, setMenu] = useState<Menu>(null)

  // A click anywhere else, or Esc, closes an open menu.
  useEffect(() => {
    if (!menu) return
    const onDown = (e: MouseEvent): void => {
      if (!(e.target as Element).closest?.('.rail-menu-wrap')) setMenu(null)
    }
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setMenu(null)
    }
    document.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [menu])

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
    <nav className="rail" aria-label="Screens">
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

      <div className="rail-pins">
        {apps.map((a) => (
          <button
            key={a.id}
            className={cls(`app:${a.id}`)}
            aria-label={`${a.title} (pinned)`}
            aria-current={active === `app:${a.id}` ? 'page' : undefined}
            onClick={() => {
              setMenu(null)
              onView({ kind: 'sidebar-app', id: a.id })
            }}
          >
            <span className="rail-tile" style={{ background: tileColor(a.id) }}>
              {hasIcon(a.icon) ? (
                <Icon name={a.icon} />
              ) : (
                <span className="rail-tile-letters">{a.title.slice(0, 2)}</span>
              )}
            </span>
            {a.error && <span className="rail-dot" aria-label="reported an error" />}
            <span className="rail-tip" aria-hidden="true">
              {a.title}
            </span>
          </button>
        ))}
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
            {MORE_ITEMS.map((m) => (
              <button
                key={m.title}
                role="menuitem"
                onClick={() => {
                  setMenu(null)
                  onView(m.view)
                }}
              >
                <Icon name={m.icon} /> {m.title}
              </button>
            ))}
          </div>
        )}
      </div>

      <span className="rail-fill" />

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
