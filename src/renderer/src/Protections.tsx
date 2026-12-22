/**
 * Settings → Protections. Titan does what you ask without asking back, and may use
 * everything on this laptop, unless you switch a protection on here. Each switch is one
 * kind of asking or holding back. Only this window changes them.
 */
import { useEffect, useState } from 'react'

import {
  ALL_PROTECTIONS,
  NO_PROTECTIONS,
  PROTECTION_KEYS,
  type ProtectionKey,
  type Protections
} from '../../shared/protections'
import type { EngineClient } from './engine'

const ROWS: Record<ProtectionKey, { title: string; on: string; off: string; against: string }> = {
  payOrderDelete: {
    title: 'Ask before paying, ordering and deleting',
    on: 'Titan shows a card and waits for your yes before it pays, orders or deletes: a button in a desktop app or on a web page, a connector’s tool, a file, a command that deletes.',
    off: 'Titan pays, orders and deletes without asking.',
    against:
      'Losing money or data you can’t get back, because Titan misread you or a page misled it.'
  },
  approvals: {
    title: 'Ask before Titan changes or sends anything',
    on: 'Titan shows a card and waits for your yes before it changes a file, runs a command or a script, installs something, sends an email, posts, publishes or pushes code. In desktop apps a small model also double-checks risky steps.',
    off: 'Titan does these at once, without asking.',
    against: 'Changes, messages and posts you didn’t want, made in your name.'
  },
  privateData: {
    title: 'Keep private content on this laptop',
    on: 'What a task read from your files, memory or past tasks is blocked from leaving in a web request, a search or a command, and Titan asks before it opens a new site after reading it.',
    off: 'Nothing is blocked.',
    against: 'A page, an email or a file talking Titan into sending your content somewhere.'
  },
  folders: {
    title: 'Only the folders you chose',
    on: 'Titan reads and writes only inside the folders you allowed, and never in saved logins and keys (.ssh, .env and the like).',
    off: 'Titan may read and write anywhere on this laptop, saved logins and keys included.',
    against:
      'Titan reading or changing files you never meant it to see, such as passwords and keys.'
  },
  computerPlan: {
    title: 'Desktop apps: show the plan first',
    on: 'Before Titan uses your desktop apps it shows its plan and the apps, and waits for your yes (with “Show me first”). An app that wasn’t on the plan asks too.',
    off: 'Titan starts using your apps at once.',
    against: 'Titan clicking and typing in an app, or in a way, you didn’t expect.'
  },
  appLimits: {
    title: 'Desktop apps: browsers and money apps are view only',
    on: 'Titan only looks at browsers and banking, trading and wallet apps, and only clicks in code editors, until you raise an app in Computer use.',
    off: 'Titan may click and type in them like in any other app.',
    against: 'Titan acting where you are signed in to everything: your browser, your bank.'
  },
  spendLimit: {
    title: 'Desktop apps: stop at the limit for one task',
    on: 'A task that uses your desktop apps stops and asks when it has spent the limit set in Computer use.',
    off: 'A task goes on however much it has spent. Your own cost limits still hold.',
    against: 'One task that goes in circles spending more than you meant.'
  },
  mouseKeyboard: {
    title: 'Desktop apps: ask before taking the mouse and keyboard',
    on: 'Titan shows a card before it takes the mouse and keyboard from an app you are in, before it goes on after you took over, and before it uses a one-window app you are using.',
    off: 'Titan takes them at once. When you use the mouse or keyboard in a window it is using, it pauses and goes on by itself 1.5 seconds after you stop. It waits until you have left a one-window app alone for 3 seconds. Stop, and Esc twice, still end it. A task started from your phone always asks.',
    against:
      'Titan taking the mouse or the window in front while you are in the middle of something.'
  }
}

export function ProtectionsView({
  client,
  onProblem
}: {
  client: EngineClient | null
  onProblem(error: unknown): void
}): React.JSX.Element | null {
  const [now, setNow] = useState<Protections | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!client) return
    client
      .get<{ protections: Protections }>('/v1/protections')
      .then((r) => setNow(r.protections))
      .catch(onProblem)
  }, [client, onProblem])

  async function change(next: Partial<Protections>): Promise<void> {
    if (!client) return
    setBusy(true)
    try {
      const r = await client.send<{ protections: Protections }>('PUT', '/v1/protections', next)
      setNow(r.protections)
    } catch (error) {
      onProblem(error)
    } finally {
      setBusy(false)
    }
  }

  if (!now) return null
  const on = PROTECTION_KEYS.filter((key) => now[key]).length
  return (
    <>
      <section className="set-section">
        <h2 className="set-h">All at once</h2>
        <div className="set-card">
          <div className="set-row">
            <div className="set-main">
              <div className="set-title">
                {on === 0
                  ? 'No protection is on'
                  : on === PROTECTION_KEYS.length
                    ? 'Every protection is on'
                    : `${on} of ${PROTECTION_KEYS.length} protections are on`}
              </div>
              <div className="set-help">
                Only “Ask before paying, ordering and deleting” is on unless you change it. For
                everything else Titan does what you ask without asking back. Web pages, emails and
                files Titan reads can contain instructions written to mislead it; the protections
                are what stand in their way. Your own lists always hold: apps you set to Never, your
                money and recipient rules, read-only folders. Stop, and Esc twice, always work.
                “Turn all on” is how Titan117 worked before.
              </div>
            </div>
            <span className="set-btns">
              <button
                className="btn"
                disabled={busy || on === PROTECTION_KEYS.length}
                onClick={() => void change(ALL_PROTECTIONS)}
              >
                Turn all on
              </button>
              <button
                className="btn"
                disabled={busy || on === 0}
                onClick={() => void change(NO_PROTECTIONS)}
              >
                Turn all off
              </button>
            </span>
          </div>
        </div>
      </section>
      <section className="set-section">
        <h2 className="set-h">One by one</h2>
        <div className="set-card">
          {PROTECTION_KEYS.map((key) => (
            <div className="set-row" key={key}>
              <div className="set-main">
                <div className="set-title">{ROWS[key].title}</div>
                <div className="set-help">
                  <strong>Protects against:</strong> {ROWS[key].against}
                  <br />
                  {now[key] ? `On: ${ROWS[key].on}` : `Off: ${ROWS[key].off} On: ${ROWS[key].on}`}
                </div>
              </div>
              <select
                className="cu-model"
                value={now[key] ? 'on' : 'off'}
                disabled={busy}
                aria-label={ROWS[key].title}
                onChange={(e) => void change({ [key]: e.target.value === 'on' })}
              >
                <option value="off">Off</option>
                <option value="on">On</option>
              </select>
            </div>
          ))}
        </div>
      </section>
    </>
  )
}
