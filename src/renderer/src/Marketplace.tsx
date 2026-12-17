// Our own marketplace (decisions §86.9). Four shelves: Agents, Skills,
// Connectors and App templates. At launch it shows only what the Titan117
// team wrote and staff verified (from our web listing); today's connector
// catalogue is the Connectors shelf, and the app builder's starters are the
// App templates. Installing goes through the same card as Add-ons (§66.5).
// Ideas only from OpenBot's preview; nothing of theirs is copied (§4).
import { useCallback, useEffect, useMemo, useState } from 'react'

import type { AddonCategory } from '../../shared/addon-manifest'
import { CATALOGUE, type CatalogueEntry } from '../../shared/connector-catalogue'
import {
  categoriesOf,
  CATEGORY_TITLE,
  CONNECTOR_GROUPS,
  connectorGroup,
  installAddress,
  matches,
  SHELF_TITLE,
  SHELVES,
  shelfOf,
  type ConnectorGroup,
  type Shelf,
  type ShelfItem
} from '../../shared/market-shelf'
import type { AgentDef, Connector } from '../../shared/protocol'
import type { View } from './state'
import { InstallCard, type Inspection } from './Addons'
import { Guide } from './ConnectorCatalogue'
import type { EngineClient } from './engine'
import { tileColor } from './frame-lib'
import { Eyes, Icon } from './ui'

interface Starter {
  id: string
  label: string
  description: string
}

const SHELF_ICON = {
  agents: 'users',
  skills: 'book',
  connectors: 'plug',
  templates: 'app'
} as const

const SHELF_LEAD: Record<Shelf, string> = {
  agents: 'Each one does one job, works through your approvals, and joins your team in one click.',
  skills: 'Know-how your agents can use: steps, checklists and examples for one kind of work.',
  connectors: 'The services you already use, each through its own sign-in, as you.',
  templates: 'A start for a website or an internal tool. Titan builds the rest with you.'
}

export function MarketplaceView({
  client,
  shelf = 'agents',
  signedIn,
  changed,
  onView,
  onProblem
}: {
  client: EngineClient | null
  shelf?: Shelf
  signedIn: boolean
  changed: number
  onView(view: View): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [find, setFind] = useState('')
  const [listing, setListing] = useState<{ items: ShelfItem[]; reachable: boolean } | null>(null)
  const [team, setTeam] = useState<AgentDef[]>([])
  const [connectors, setConnectors] = useState<Connector[]>([])
  const [starters, setStarters] = useState<Starter[]>([])
  const [open, setOpen] = useState<ShelfItem | null>(null)
  const [category, setCategory] = useState<AddonCategory | null>(null)

  const loadConnectors = useCallback(() => {
    client
      ?.get<{ connectors: Connector[] }>('/v1/connectors')
      .then((r) => setConnectors(r.connectors))
      .catch(() => undefined)
  }, [client])

  useEffect(() => {
    if (!client) return
    client
      .get<{ items: ShelfItem[]; reachable: boolean }>('/v1/shelf')
      .then(setListing)
      .catch(() => setListing({ items: [], reachable: false }))
    client
      .get<{ agents: AgentDef[] }>('/v1/agents')
      .then((r) => setTeam(r.agents))
      .catch(() => undefined)
    client
      .get<{ starters: Starter[] }>('/v1/apps')
      .then((r) => setStarters(r.starters ?? []))
      .catch(() => undefined)
    loadConnectors()
  }, [client, changed, loadConnectors])

  const items = listing?.items ?? []
  const counts: Record<Shelf, number> = {
    agents: items.filter((i) => shelfOf(i) === 'agents').length,
    skills: items.filter((i) => shelfOf(i) === 'skills').length,
    connectors: CATALOGUE.length + items.filter((i) => shelfOf(i) === 'connectors').length,
    templates: starters.length + items.filter((i) => shelfOf(i) === 'templates').length
  }
  const q = find.trim()
  const categories = categoriesOf(items.filter((i) => shelfOf(i) === shelf))
  // A category this shelf doesn't have (after a refresh) shows everything.
  const picked = category && categories.includes(category) ? category : null
  const onShelf = items.filter(
    (i) =>
      shelfOf(i) === shelf &&
      (!picked || i.page?.category === picked) &&
      (!q ||
        matches(
          q,
          i.title,
          i.description,
          i.name,
          i.page?.category ? CATEGORY_TITLE[i.page.category] : ''
        ))
  )

  return (
    <div className="mk-screen">
      <div className="mk-page">
        <header className="mk-head">
          <div className="mk-head-text">
            <h1 className="mk-title">Marketplace</h1>
            <p className="mk-lead">
              Agents, skills, connectors and app templates, written and checked by the Titan117
              team.
            </p>
          </div>
          <label className="mk-search">
            <Icon name="search" />
            <input
              aria-label="Search the marketplace"
              placeholder={`Search ${SHELF_TITLE[shelf].toLowerCase()}`}
              value={find}
              onChange={(e) => setFind(e.target.value)}
            />
          </label>
        </header>

        <div className="mk-tabs" role="tablist" aria-label="Shelves">
          {SHELVES.map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={s === shelf}
              className={s === shelf ? 'mk-tab on' : 'mk-tab'}
              onClick={() => {
                setFind('')
                setCategory(null)
                onView({ kind: 'marketplace', shelf: s })
              }}
            >
              <Icon name={SHELF_ICON[s]} /> {SHELF_TITLE[s]}
              {counts[s] > 0 && <span className="mk-tab-count">{counts[s]}</span>}
            </button>
          ))}
        </div>

        <div className="mk-shelf" key={shelf}>
          <p className="mk-shelf-lead">{SHELF_LEAD[shelf]}</p>

          {(shelf === 'agents' || shelf === 'skills') && (
            <>
              {categories.length > 1 && (
                <div className="mk-chips" role="radiogroup" aria-label="Categories">
                  <button
                    role="radio"
                    aria-checked={picked === null}
                    className={picked === null ? 'mk-chip on' : 'mk-chip'}
                    onClick={() => setCategory(null)}
                  >
                    All
                  </button>
                  {categories.map((c) => (
                    <button
                      key={c}
                      role="radio"
                      aria-checked={picked === c}
                      className={picked === c ? 'mk-chip on' : 'mk-chip'}
                      onClick={() => setCategory(c)}
                    >
                      {CATEGORY_TITLE[c]}
                    </button>
                  ))}
                </div>
              )}
              {onShelf.length > 0 ? (
                <div className="mk-grid">
                  {onShelf.map((item) => (
                    <ItemCard key={item.fullName} item={item} onOpen={() => setOpen(item)} />
                  ))}
                </div>
              ) : q && items.some((i) => shelfOf(i) === shelf) ? (
                <p className="mk-empty-line">
                  Nothing {picked ? `in ${CATEGORY_TITLE[picked]}` : 'on this shelf'} matches “{q}”.
                </p>
              ) : (
                <ComingSoon shelf={shelf} signedIn={signedIn} reachable={!!listing?.reachable} />
              )}
              {shelf === 'agents' && team.length > 0 && (
                <section className="mk-section">
                  <div className="mk-section-head">
                    <h2 className="mk-h2">Already on your team</h2>
                    <button className="mk-link" onClick={() => onView({ kind: 'agents' })}>
                      Open Agents
                    </button>
                  </div>
                  <div className="mk-team">
                    {team
                      .filter((a) => !q || matches(q, a.name, a.role))
                      .map((a) => (
                        <div key={a.name} className="mk-member">
                          <span className="mk-member-face">
                            <Eyes name={a.name} color={a.color} state="idle" size="chip" still />
                          </span>
                          <span className="mk-member-text">
                            <span className="mk-member-name">{a.name}</span>
                            <span className="mk-member-what">{a.role}</span>
                          </span>
                        </div>
                      ))}
                  </div>
                </section>
              )}
              {shelf === 'skills' && (
                <p className="mk-empty-line">
                  Skills you and your agents wrote are in{' '}
                  <button
                    className="mk-link"
                    onClick={() => onView({ kind: 'library', tab: 'skills' })}
                  >
                    Library › Skills
                  </button>
                  .
                </p>
              )}
            </>
          )}

          {shelf === 'connectors' && (
            <ConnectorShelf
              client={client}
              query={q}
              connected={connectors}
              onDone={loadConnectors}
              onSettings={() => onView({ kind: 'connectors' })}
              onProblem={onProblem}
            />
          )}

          {shelf === 'templates' && (
            <>
              <div className="mk-grid">
                {starters
                  .filter((s) => !q || matches(q, s.label, s.description))
                  .map((s) => (
                    <article key={s.id} className="mk-card">
                      <div className="mk-card-top">
                        <span className="mk-tile" style={{ background: tileColor(s.id) }}>
                          <Icon name={s.id === 'blank' ? 'plus' : 'app'} />
                        </span>
                        <span className="mk-by">by Titan117</span>
                      </div>
                      <h3 className="mk-card-title">{s.label}</h3>
                      <p className="mk-card-what">{s.description}</p>
                      <div className="mk-card-foot">
                        <span className="mk-kind">Website</span>
                        <button
                          className="mk-act"
                          aria-label={`Use ${s.label}`}
                          onClick={() => onView({ kind: 'apps', starter: s.id })}
                        >
                          Use
                        </button>
                      </div>
                    </article>
                  ))}
              </div>
              <p className="mk-empty-line">
                Internal tools for the sidebar (a CRM, stock, invoices) start from{' '}
                <button className="mk-link" onClick={() => onView({ kind: 'apps' })}>
                  Apps
                </button>
                . Checked templates from the team join this shelf later.
              </p>
            </>
          )}
        </div>
      </div>

      {open && (
        <AgentSheet
          item={open}
          client={client}
          onClose={() => setOpen(null)}
          onInstalled={() => setOpen(null)}
        />
      )}
    </div>
  )
}

function ComingSoon({
  shelf,
  signedIn,
  reachable
}: {
  shelf: 'agents' | 'skills'
  signedIn: boolean
  reachable: boolean
}): React.JSX.Element {
  return (
    <div className="mk-soon">
      <span className="mk-soon-icon" aria-hidden="true">
        <Icon name={SHELF_ICON[shelf]} />
      </span>
      <div>
        <p className="mk-soon-title">
          {shelf === 'agents'
            ? 'Our first agents are coming soon'
            : 'Our first skills are coming soon'}
        </p>
        <p className="mk-soon-text">
          {shelf === 'agents'
            ? 'The team is writing and checking agents for small companies: a bookkeeper, client replies, a morning brief and more. Each one says what it reads, what you get, and what it never does without your yes.'
            : 'Skills written and checked by the team will show here, each ready to give to an agent.'}
        </p>
        {!signedIn ? (
          <p className="mk-soon-note">Sign in to Titan117 to see the shelf.</p>
        ) : (
          !reachable && (
            <p className="mk-soon-note">
              The marketplace couldn’t be reached. Check your connection.
            </p>
          )
        )}
      </div>
    </div>
  )
}

function ItemCard({ item, onOpen }: { item: ShelfItem; onOpen(): void }): React.JSX.Element {
  return (
    <article className="mk-card mk-card-click">
      <button className="mk-card-hit" aria-label={`Open ${item.title}`} onClick={onOpen} />
      <div className="mk-card-top">
        <span className="mk-tile" style={{ background: tileColor(item.name) }}>
          <span className="mk-tile-letters">{item.title.slice(0, 2)}</span>
        </span>
        <span className="mk-by">
          <Icon name="check" /> by Titan117
        </span>
      </div>
      <h3 className="mk-card-title">{item.title}</h3>
      <p className="mk-card-what">{item.description}</p>
      <div className="mk-card-foot">
        <span className="mk-kind">
          {item.page?.category && `${CATEGORY_TITLE[item.page.category]} · `}
          {item.installs > 0 ? `${item.installs} teams` : `Version ${item.version}`}
          {item.rating !== null && ` · ★ ${item.rating}`}
        </span>
      </div>
    </article>
  )
}

/** One part of the page: its heading and the author's lines, as plain text. */
function PageList({ title, lines }: { title: string; lines: string[] }): React.JSX.Element | null {
  if (lines.length === 0) return null
  return (
    <section className="mk-part">
      <h3 className="mk-part-title">{title}</h3>
      <ul className="mk-lines">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </section>
  )
}

/**
 * One agent's (or skill's) page (decisions §86.15): what it is, what it reads,
 * what you get, what it never does without your yes, the skills it comes with
 * and what it works with, then Add to your team, which opens the permissions
 * card first.
 */
function AgentSheet({
  item,
  client,
  onClose,
  onInstalled
}: {
  item: ShelfItem
  client: EngineClient | null
  onClose(): void
  onInstalled(): void
}): React.JSX.Element {
  const [busy, setBusy] = useState(false)
  const [inspection, setInspection] = useState<Inspection | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const agent = item.type === 'agent'
  const page = item.page

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function check(): Promise<void> {
    if (!client) return
    setBusy(true)
    setProblem(null)
    try {
      const r = await client.send<{ inspection: Inspection }>('POST', '/v1/addons', {
        action: 'inspect',
        address: installAddress(item)
      })
      setInspection(r.inspection)
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  async function install(): Promise<void> {
    if (!client || !inspection) return
    setBusy(true)
    setProblem(null)
    try {
      await client.send('POST', '/v1/addons', { action: 'install', key: inspection.key })
      onInstalled()
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Something went wrong.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mk-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section
        className="mk-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="mk-sheet-title"
      >
        <header className="mk-sheet-head">
          <span className="mk-tile mk-tile-big" style={{ background: tileColor(item.name) }}>
            <span className="mk-tile-letters">{item.title.slice(0, 2)}</span>
          </span>
          <div className="mk-sheet-head-text">
            <h2 id="mk-sheet-title" className="mk-sheet-title">
              {item.title}
            </h2>
            <p className="mk-sheet-sub">
              <Icon name="check" /> by Titan117
              {page?.category ? ` · ${CATEGORY_TITLE[page.category]}` : ''} · version {item.version}
              {item.license ? ` · ${item.license}` : ''}
            </p>
          </div>
          <button className="mk-x" aria-label="Close" onClick={onClose}>
            <Icon name="x" />
          </button>
        </header>

        <div className="mk-sheet-body">
          <p className="mk-sheet-what">{item.description}</p>

          {!inspection && (
            <>
              <PageList title="What it reads" lines={page?.reads ?? []} />
              <PageList
                title={agent ? 'What you get' : 'What it’s for'}
                lines={page?.gives ?? []}
              />
              <div className="mk-never">
                <p className="mk-never-title">
                  <Icon name="shield" /> Never without your yes
                </p>
                {page && page.never.length > 0 && (
                  <ul className="mk-lines mk-never-lines">
                    {page.never.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                )}
                <p
                  className={
                    page && page.never.length > 0 ? 'mk-never-text mk-never-small' : 'mk-never-text'
                  }
                >
                  {agent
                    ? 'It works through your approvals, like every agent: it reads only the folders you allow, and sending, paying, deleting or changing anything waits for you.'
                    : 'A skill is know-how, not a program: the agent using it still asks before sending, paying, deleting or changing anything.'}
                </p>
              </div>
              {agent && item.comesWith.length > 0 && (
                <section className="mk-part">
                  <h3 className="mk-part-title">Comes with</h3>
                  <ul className="mk-skills" aria-label="Skills it comes with">
                    {item.comesWith.map((name) => (
                      <li key={name} className="mk-skill">
                        <Icon name="book" /> {name}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              {page && page.worksWith.length > 0 && (
                <section className="mk-part">
                  <h3 className="mk-part-title">Works with</h3>
                  <p className="mk-works">{page.worksWith.join(' · ')}</p>
                </section>
              )}
              <p className="mk-sheet-note">
                Before anything is added you see what it may do, its licence and our checks.
              </p>
            </>
          )}

          {problem && (
            <p className="note note-error" role="alert">
              {problem}
            </p>
          )}

          {inspection && (
            <InstallCard
              inspection={inspection}
              busy={busy}
              folder=""
              onFolder={() => undefined}
              onInstall={() => void install()}
              onCancel={() => setInspection(null)}
            />
          )}
        </div>

        {!inspection && (
          <footer className="mk-sheet-foot">
            <button
              className="mk-link"
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(`https://github.com/${item.fullName}`)
                  .then(() => setCopied(true))
                  .catch(() => undefined)
              }}
            >
              <Icon name="copy" /> {copied ? 'Copied' : 'Copy link'}
            </button>
            <span className="mk-spacer" />
            <button className="mk-main" disabled={busy} onClick={() => void check()}>
              {busy ? 'Checking…' : agent ? 'Add to your team' : 'Add to your skills'}
            </button>
          </footer>
        )}
      </section>
    </div>
  )
}

/** Today's connector catalogue, grouped (§86.9): Connect opens its guide. */
function ConnectorShelf({
  client,
  query,
  connected,
  onDone,
  onSettings,
  onProblem
}: {
  client: EngineClient | null
  query: string
  connected: Connector[]
  onDone(): void
  onSettings(): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [group, setGroup] = useState<ConnectorGroup | null>(null)
  const [open, setOpen] = useState<CatalogueEntry | null>(null)
  const taken = useMemo(() => new Set(connected.map((c) => c.name.toLowerCase())), [connected])
  const shown = CATALOGUE.filter(
    (e) => (!group || connectorGroup(e) === group) && (!query || matches(query, e.name, e.what))
  )
  const groups = CONNECTOR_GROUPS.filter((g) => CATALOGUE.some((e) => connectorGroup(e) === g))

  return (
    <>
      <div className="mk-chips" role="radiogroup" aria-label="Kinds of service">
        <button
          role="radio"
          aria-checked={group === null}
          className={group === null ? 'mk-chip on' : 'mk-chip'}
          onClick={() => setGroup(null)}
        >
          All
        </button>
        {groups.map((g) => (
          <button
            key={g}
            role="radio"
            aria-checked={group === g}
            className={group === g ? 'mk-chip on' : 'mk-chip'}
            onClick={() => setGroup(g)}
          >
            {g}
          </button>
        ))}
        <span className="mk-spacer" />
        <button className="mk-link" onClick={onSettings}>
          Your connected services
        </button>
      </div>

      {shown.length === 0 && (
        <p className="mk-empty-line">
          Not on the shelf. A service with its own MCP server can be added in{' '}
          <button className="mk-link" onClick={onSettings}>
            Settings › Connectors
          </button>
          .
        </p>
      )}

      {(group ? [group] : groups).map((g) => {
        const inGroup = shown.filter((e) => connectorGroup(e) === g)
        if (inGroup.length === 0) return null
        return (
          <section key={g} className="mk-section">
            {!group && <h2 className="mk-h2">{g}</h2>}
            <div className="mk-grid mk-grid-tight">
              {inGroup.map((e) => {
                const on = taken.has(e.name.toLowerCase())
                return (
                  <article key={e.id} className="mk-card mk-card-row">
                    <span className="mk-tile mk-tile-soft">
                      <Icon
                        name={
                          e.kind === 'mail' ? 'mail' : e.kind === 'calendar' ? 'calendar' : 'plug'
                        }
                      />
                    </span>
                    <span className="mk-row-text">
                      <span className="mk-card-title">{e.name}</span>
                      <span className="mk-card-what">{e.what}</span>
                    </span>
                    {on && <span className="mk-on">Connected</span>}
                    <button
                      className="mk-act"
                      aria-label={`Connect ${e.name}`}
                      onClick={() => setOpen(e)}
                    >
                      {on ? 'Add another' : 'Connect'}
                    </button>
                  </article>
                )
              })}
            </div>
          </section>
        )
      })}

      {open && (
        <div
          className="mk-back"
          onMouseDown={(ev) => ev.target === ev.currentTarget && setOpen(null)}
        >
          <section
            className="mk-sheet mk-sheet-narrow"
            role="dialog"
            aria-modal="true"
            aria-label={`Connect ${open.name}`}
          >
            <header className="mk-sheet-head">
              <span className="mk-tile mk-tile-soft">
                <Icon
                  name={
                    open.kind === 'mail' ? 'mail' : open.kind === 'calendar' ? 'calendar' : 'plug'
                  }
                />
              </span>
              <div className="mk-sheet-head-text">
                <h2 className="mk-sheet-title">Connect {open.name}</h2>
                <p className="mk-sheet-sub">{open.what}</p>
              </div>
              <button className="mk-x" aria-label="Close" onClick={() => setOpen(null)}>
                <Icon name="x" />
              </button>
            </header>
            <div className="mk-sheet-body">
              <Guide
                entry={open}
                taken={taken}
                client={client}
                onCancel={() => setOpen(null)}
                onDone={() => {
                  setOpen(null)
                  onDone()
                }}
                onProblem={onProblem}
              />
            </div>
          </section>
        </div>
      )}
    </>
  )
}
