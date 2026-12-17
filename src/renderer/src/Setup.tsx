/**
 * Setup (features 1.4, 1.12, 1.13, 1.20, 1.21): the first-launch wizard, and
 * the Setup page with this laptop's hardware, what's ready and missing for
 * what the user wants to do, a health check, and what takes disk space.
 */
import { useEffect, useState } from 'react'

import type { AccountView } from '../../preload/index.d'
import type { AgentDef, SetupCheck, SetupInterest, SetupState } from '../../shared/protocol'
import type { EngineClient } from './engine'
import { PLAN_NAME, type IconName } from './frame-lib'
import { laptopTiles, welcomeTeam } from './signin-lib'
import { AwakeSection, CostLimitsSection, TakeoverSection } from './SetupLimits'
import { LibrarySection } from './SetupLibrary'
import { RulesSection } from './SetupRules'
import { Eyes, Icon } from './ui'

const GB = 1024 ** 3
function size(bytes: number | null): string {
  if (bytes === null) return 'unknown'
  return bytes >= GB
    ? `${(bytes / GB).toFixed(1)} GB`
    : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`
}

const INTEREST_ICON: Record<SetupInterest, IconName> = {
  everyday: 'tasks',
  documents: 'file',
  research: 'globe',
  apps: 'code',
  marketing: 'tag'
}

const INTERESTS: { id: SetupInterest; label: string; note: string }[] = [
  { id: 'everyday', label: 'Everyday tasks', note: 'Files, emails, small jobs on this laptop' },
  { id: 'documents', label: 'My documents', note: 'Questions about contracts, invoices, reports' },
  { id: 'research', label: 'Research the web', note: 'Reports with sources, competitors, rules' },
  { id: 'apps', label: 'Build apps and sites', note: 'Web, mobile and desktop apps' },
  { id: 'marketing', label: 'Marketing', note: 'Posts, newsletters, campaigns' }
]

const ORDER: Record<SetupCheck['status'], number> = {
  problem: 0,
  missing: 1,
  suggested: 2,
  ready: 3
}
const LABEL: Record<SetupCheck['status'], string> = {
  problem: 'Needs fixing',
  missing: 'Missing',
  suggested: 'Suggested',
  ready: 'Ready'
}

export type FixHandler = (fix: NonNullable<SetupCheck['fix']>) => void

function Hardware({ state }: { state: SetupState }): React.JSX.Element {
  const h = state.hardware
  return (
    <dl className="facts hw">
      <dt>System</dt>
      <dd>{h.os}</dd>
      <dt>Processor</dt>
      <dd>
        {h.cpu} · {h.cores} cores
      </dd>
      <dt>Memory</dt>
      <dd>{size(h.ramBytes)}</dd>
      <dt>Graphics</dt>
      <dd>
        {h.gpu ? `${h.gpu}${h.vramBytes ? ` · ${size(h.vramBytes)}` : ''}` : 'Not used for models'}
      </dd>
      <dt>Disk</dt>
      <dd>
        {h.diskFreeBytes === null
          ? 'unknown'
          : `${size(h.diskFreeBytes)} free of ${size(h.diskTotalBytes)}`}
      </dd>
    </dl>
  )
}

function Checks({ checks, onFix }: { checks: SetupCheck[]; onFix: FixHandler }): React.JSX.Element {
  const sorted = [...checks].sort((a, b) => ORDER[a.status] - ORDER[b.status])
  return (
    <>
      {sorted.map((c) => (
        <div key={c.id} className={c.status === 'problem' ? 'row row-tint' : 'row'}>
          <span className={`check check-${c.status}`} aria-label={LABEL[c.status]} />
          <div className="row-main">
            <p className="row-title">
              {c.title}
              <span className="tag">{c.area}</span>
            </p>
            {c.detail && <p className="muted">{c.detail}</p>}
          </div>
          {c.fix && (
            <button
              className={c.status === 'ready' ? 'btn' : 'btn btn-primary'}
              onClick={() => onFix(c.fix!)}
            >
              {c.fix.label}
            </button>
          )}
        </div>
      ))}
    </>
  )
}

/**
 * Layout v3 (decisions §86.10) splits Setup across Settings: `health` is Settings ›
 * Engine and health, `general` holds cost limits, takeover, keeping awake, your
 * rules and the web library, and `notifications` sits on Notifications and sound.
 */
export type SetupPart = 'health' | 'general' | 'notifications'

export function SetupView({
  client,
  changed,
  part = 'health',
  engineRow,
  onFix,
  onProblem
}: {
  client: EngineClient | null
  changed: number
  part?: SetupPart
  /** The engine's own row (running, version), shown at the top of Engine and health. */
  engineRow?: React.ReactNode
  onFix: FixHandler
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [state, setState] = useState<SetupState | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let live = true
    client
      ?.get<SetupState>('/v1/setup')
      .then((s) => live && setState(s))
      .catch(onProblem)
    return () => {
      live = false
    }
  }, [client, changed, onProblem])

  async function health(): Promise<void> {
    setBusy(true)
    try {
      const next = await client!.send<SetupState>('POST', '/v1/setup/health')
      setState((s) => ({ ...s, ...next }))
    } catch (error) {
      onProblem(error)
    } finally {
      setBusy(false)
    }
  }

  async function toggle(id: SetupInterest): Promise<void> {
    if (!state) return
    const interests = state.interests.includes(id)
      ? state.interests.filter((i) => i !== id)
      : [...state.interests, id]
    try {
      const next = await client!.send<SetupState>('PUT', '/v1/setup', { interests })
      setState((s) => ({ ...s, ...next }))
    } catch (error) {
      onProblem(error)
    }
  }

  if (!state) return <div className="list-view" />
  const open = state.checks.filter((c) => c.status !== 'ready').length

  if (part === 'notifications')
    return (
      <>
        <label className="row choice">
          <input
            type="checkbox"
            checked={state.notifications !== false}
            onChange={async (e) => {
              try {
                await client!.send('PUT', '/v1/notifications', { on: e.target.checked })
                setState({ ...state, notifications: e.target.checked })
              } catch (error) {
                onProblem(error)
              }
            }}
          />
          <span className="row-main">
            <span className="row-title">Notifications</span>
            <span className="muted">
              When a task finishes, fails, pauses or needs your OK while Titan117 isn’t in front.
            </span>
          </span>
        </label>
      </>
    )

  if (part === 'general')
    return (
      <>
        {client && (
          <>
            <CostLimitsSection
              client={client}
              state={state}
              onState={(patch) => setState((s) => (s ? { ...s, ...patch } : s))}
              onProblem={onProblem}
            />
            <TakeoverSection
              client={client}
              state={state}
              onState={(patch) => setState((s) => (s ? { ...s, ...patch } : s))}
              onProblem={onProblem}
            />
            <AwakeSection
              client={client}
              state={state}
              onState={(patch) => setState((s) => (s ? { ...s, ...patch } : s))}
              onProblem={onProblem}
            />
            <RulesSection
              client={client}
              state={state}
              onState={(patch) => setState((s) => (s ? { ...s, ...patch } : s))}
              onProblem={onProblem}
            />
            <LibrarySection client={client} onProblem={onProblem} />
          </>
        )}
      </>
    )

  return (
    <div className="list-view">
      <h1 className="view-title">Engine and health</h1>
      {engineRow}
      <p className="muted">
        What’s ready on this laptop, what’s missing for what you want to do, and what to fix.{' '}
        {open ? `${open} thing${open === 1 ? '' : 's'} to look at.` : 'Everything is ready.'}
      </p>
      <div className="row-actions">
        <button className="btn btn-primary" disabled={busy} onClick={() => void health()}>
          {busy ? 'Checking…' : 'Run a health check'}
        </button>
        {state.checkedAt && (
          <span className="muted">
            Last checked {new Date(state.checkedAt).toLocaleTimeString()}
          </span>
        )}
      </div>

      <h2 className="section">Checklist</h2>
      <Checks checks={state.checks} onFix={onFix} />

      <h2 className="section">What you use Titan117 for</h2>
      <div className="interests">
        {INTERESTS.map((i) => (
          <label key={i.id} className={state.interests.includes(i.id) ? 'interest on' : 'interest'}>
            <input
              type="checkbox"
              checked={state.interests.includes(i.id)}
              onChange={() => void toggle(i.id)}
            />
            <span>
              <strong>{i.label}</strong>
              <span className="muted"> · {i.note}</span>
            </span>
          </label>
        ))}
      </div>

      <h2 className="section">This laptop</h2>
      <Hardware state={state} />

      {state.components.length > 0 && (
        <>
          <h2 className="section">Disk space used by Titan117</h2>
          {state.components.map((c) => (
            <div key={c.id} className="row">
              <div className="row-main">
                <p className="row-title">{c.name}</p>
              </div>
              <span className="mono">{size(c.bytes)}</span>
            </div>
          ))}
        </>
      )}
    </div>
  )
}

/**
 * First launch (1.12, decisions §86.11): a card over the blurred app with a
 * three-part progress bar. Welcome (the team's faces, your account), This
 * laptop (memory, graphics and disk, and a note on local models), and What do
 * you want to do first (which also picks what's pinned in the icon column,
 * §86.4) → Meet Titan. Skip setup on every step.
 */
export function SetupWizard({
  client,
  account,
  onFix,
  onDone,
  onProblem
}: {
  client: EngineClient
  account: AccountView | null
  onFix: FixHandler
  onDone(): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [step, setStep] = useState(0)
  const [state, setState] = useState<SetupState | null>(null)
  const [interests, setInterests] = useState<SetupInterest[]>([])
  const [team, setTeam] = useState<AgentDef[]>([])

  useEffect(() => {
    client.get<SetupState>('/v1/setup').then(setState).catch(onProblem)
    client
      .get<{ agents: AgentDef[] }>('/v1/agents')
      .then((r) => setTeam(welcomeTeam(r.agents)))
      .catch(() => undefined)
  }, [client, onProblem])

  async function finish(): Promise<void> {
    try {
      await client.send('PUT', '/v1/setup', { interests, done: true })
      onDone()
    } catch (error) {
      onProblem(error)
    }
  }

  const local = state?.checks.find((c) => c.id === 'local')
  const signedIn = !!account?.signedIn
  return (
    <div className="ob-back">
      <section className="ob-card" role="dialog" aria-modal="true" aria-labelledby="ob-title">
        <div className="ob-bars" aria-label={`Step ${step + 1} of 3`}>
          {[0, 1, 2].map((n) => (
            <span key={n} className={n <= step ? 'ob-bar on' : 'ob-bar'} />
          ))}
        </div>

        {step === 0 && (
          <div className="ob-step ob-center" key="0">
            <div className="ob-team" aria-hidden="true">
              {team.map((a) => (
                <span key={a.name} className={a.name === 'Titan' ? 'ob-face titan' : 'ob-face'}>
                  <Eyes
                    name={a.name}
                    color={a.color}
                    state="idle"
                    size={a.name === 'Titan' ? 'large' : 'chip'}
                    still={a.name !== 'Titan'}
                  />
                </span>
              ))}
            </div>
            <h2 id="ob-title" className="ob-title">
              Welcome to Titan117
            </h2>
            <p className="ob-text">
              Your AI team works on this laptop. Three short steps: your account, what this laptop
              can do, and what you want to do first.
            </p>
            {signedIn ? (
              <div className="ob-account">
                <span className="ob-avatar" aria-hidden="true">
                  <Icon name="user" />
                </span>
                <span className="ob-account-text">
                  <span className="ob-account-title">You’re signed in</span>
                  <span className="ob-account-sub">
                    {account?.plan ? `${PLAN_NAME[account.plan]} plan` : 'No plan yet'}
                  </span>
                </span>
                <Icon name="check" />
              </div>
            ) : account?.enforced === false ? (
              <p className="ob-small">Signing in isn’t set up in this build.</p>
            ) : (
              <button
                className="ob-plain"
                onClick={() => onFix({ kind: 'account', label: 'Sign in' })}
              >
                Sign in in your browser
              </button>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="ob-step" key="1">
            <h2 id="ob-title" className="ob-title">
              This laptop
            </h2>
            <p className="ob-text">What your agents can run here without the internet.</p>
            {state && (
              <div className="ob-tiles">
                {laptopTiles(state.hardware).map((t) => (
                  <div key={t.label} className="ob-tile">
                    <span className="ob-tile-label">{t.label}</span>
                    <span className="ob-tile-value" title={t.value}>
                      {t.value}
                    </span>
                    <span className="ob-tile-note">{t.note}</span>
                  </div>
                ))}
              </div>
            )}
            {local && (
              <p className={local.status === 'ready' ? 'ob-local ready' : 'ob-local'}>
                <Icon name="chip" /> {local.detail || local.title}
              </p>
            )}
          </div>
        )}

        {step === 2 && (
          <div className="ob-step" key="2">
            <h2 id="ob-title" className="ob-title">
              What do you want to do first?
            </h2>
            <p className="ob-text">
              Titan117 prepares only what these need, and pins Code or Marketing in the column when
              you pick them. You can change this in Settings.
            </p>
            <div className="ob-picks">
              {INTERESTS.map((i) => {
                const on = interests.includes(i.id)
                return (
                  <button
                    key={i.id}
                    role="checkbox"
                    aria-checked={on}
                    className={on ? 'ob-pick on' : 'ob-pick'}
                    onClick={() =>
                      setInterests((list) =>
                        list.includes(i.id) ? list.filter((x) => x !== i.id) : [...list, i.id]
                      )
                    }
                  >
                    <span className="ob-pick-icon" aria-hidden="true">
                      <Icon name={INTEREST_ICON[i.id]} />
                    </span>
                    <span className="ob-pick-text">
                      <span className="ob-pick-label">{i.label}</span>
                      <span className="ob-pick-note">{i.note}</span>
                    </span>
                    <span className="ob-box" aria-hidden="true">
                      {on && <Icon name="check" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="ob-foot">
          {step > 0 && (
            <button className="ob-link" onClick={() => setStep(step - 1)}>
              Back
            </button>
          )}
          <button className="ob-link" onClick={() => void finish()}>
            Skip setup
          </button>
          <span className="ob-count">Step {step + 1} of 3</span>
          {step < 2 ? (
            <button className="ob-main" onClick={() => setStep(step + 1)}>
              Next
            </button>
          ) : (
            <button className="ob-main" onClick={() => void finish()}>
              Meet Titan
            </button>
          )}
        </div>
      </section>
    </div>
  )
}
