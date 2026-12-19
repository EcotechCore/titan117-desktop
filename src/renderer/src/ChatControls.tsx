/**
 * The chat's own settings, in the quiet row under the message box (decisions §102): which
 * agent, which model and how hard it thinks, which folders, and when it asks. Each is a
 * small button that opens a menu upwards, over the chat.
 *
 * One menu component for all of them (`ChipMenu`), so every list in the row has the same
 * rows, spacing, keys and sound.
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type {
  AgentDef,
  CloudModel,
  Effort,
  EngineState,
  Environment,
  OwnKeyModel
} from '../../shared/protocol'
import { EFFORTS } from '../../shared/protocol'
import { MAX_ENVIRONMENT_FOLDERS } from '../../shared/environments'
import { vendorOf, type ModelVendor } from '../../shared/model-vendors'
import {
  CLOUD_SHOWN,
  MODEL_GROUPS as GROUPS,
  filterModels,
  modelChoices
} from './chat-controls-lib'
import {
  ASK_LEVELS,
  askLevelChange,
  askLevelLabel,
  askLevelOf,
  type AskLevel,
  type Protections
} from '../../shared/protections'
import type { UserAvatar } from '../../shared/avatars'
import { ChatAvatar } from './AvatarBuilder'
import type { EngineClient } from './engine'
import { folderName, modelName } from './format'
import type { IconName } from './icons'
import { Icon } from './ui'

/** A company's mark: our own small tile with its letters (shared/model-vendors.ts). */
export function VendorMark({ vendor }: { vendor: ModelVendor }): React.JSX.Element {
  return (
    <span
      className="vendor-mark"
      style={{ background: vendor.color, color: vendor.ink }}
      title={vendor.name}
      aria-hidden
    >
      {vendor.letters}
    </span>
  )
}

/**
 * A chip that opens a menu above itself. Esc and a click outside close it; the arrow keys,
 * Home and End move between its rows; closing puts the focus back on the chip.
 */
export function ChipMenu({
  label,
  title,
  lead,
  words,
  wide = false,
  right = false,
  className = '',
  children
}: {
  /** What the menu is, for a screen reader: "Model". */
  label: string
  title?: string
  /** An icon, a face or a mark in front of the words. */
  lead?: React.ReactNode
  /** What is chosen now. */
  words: string
  wide?: boolean
  /** Open from the chip's right edge (for chips at the end of the row). */
  right?: boolean
  className?: string
  children(close: () => void): React.ReactNode
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLSpanElement>(null)
  const id = useId()
  const triggerId = `${id}-chip`

  const close = (): void => {
    setOpen(false)
    document.getElementById(triggerId)?.focus()
  }

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent): void => {
      if (wrap.current && !wrap.current.contains(e.target as Node)) setOpen(false)
    }
    window.addEventListener('pointerdown', onDown)
    return () => window.removeEventListener('pointerdown', onDown)
  }, [open])

  const onKey = (e: React.KeyboardEvent): void => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      close()
      return
    }
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return
    // In a text field the arrows move the caret; only Down leaves it, for the first row.
    const inField = e.target instanceof HTMLInputElement && e.target.type !== 'checkbox'
    if (inField && e.key !== 'ArrowDown') return
    const rows = [
      ...(wrap.current?.querySelectorAll<HTMLElement>('.pick [data-row]:not(:disabled)') ?? [])
    ]
    if (!rows.length) return
    e.preventDefault()
    const at = rows.indexOf(document.activeElement as HTMLElement)
    const next =
      e.key === 'Home'
        ? 0
        : e.key === 'End'
          ? rows.length - 1
          : e.key === 'ArrowDown'
            ? Math.min(rows.length - 1, at + 1)
            : Math.max(0, at - 1)
    rows[next]?.focus()
  }

  return (
    <span className={`pick-wrap ${className}`} ref={wrap} onKeyDown={open ? onKey : undefined}>
      <button
        id={triggerId}
        type="button"
        className={open ? 'chip chip-menu open' : 'chip chip-menu'}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={`${label}: ${words}`}
        title={title ?? label}
        onClick={() => setOpen(!open)}
      >
        {lead}
        <span className="chip-words">{words}</span>
        <span className="chip-caret">
          <Icon name="chevron" />
        </span>
      </button>
      {open && (
        <div
          id={id}
          className={['pick', wide ? 'pick-wide' : '', right ? 'pick-right' : '']
            .filter(Boolean)
            .join(' ')}
          role="group"
          aria-label={label}
        >
          {children(close)}
        </div>
      )}
    </span>
  )
}

/** One row of a menu: a mark, a name with an optional second line, and a tick when chosen. */
export function PickRow({
  lead,
  name,
  detail,
  tag,
  on = false,
  disabled = false,
  onClick,
  after
}: {
  lead?: React.ReactNode
  name: string
  detail?: string
  tag?: string
  on?: boolean
  disabled?: boolean
  onClick(): void
  /** A second small button at the row's end (edit). */
  after?: React.ReactNode
}): React.JSX.Element {
  return (
    <div className={on ? 'pick-line on' : 'pick-line'}>
      <button
        type="button"
        data-row
        className="pick-row"
        role="menuitemradio"
        aria-checked={on}
        disabled={disabled}
        onClick={onClick}
      >
        {lead && <span className="pick-lead">{lead}</span>}
        <span className="pick-text">
          <span className="pick-name">{name}</span>
          {detail && <span className="pick-detail">{detail}</span>}
        </span>
        {tag && <span className="pick-tag">{tag}</span>}
        {on && (
          <span className="pick-check">
            <Icon name="check" />
          </span>
        )}
      </button>
      {after}
    </div>
  )
}

function PickHead({ children }: { children: React.ReactNode }): React.JSX.Element {
  return <p className="pick-head">{children}</p>
}

// ---------- agent ----------

export function AgentMenu({
  agents,
  value,
  colorOf,
  faceOf,
  note,
  onChoose
}: {
  agents: AgentDef[]
  value: string
  colorOf(name: string): string
  /** The avatar an agent wears, if the user gave it one. */
  faceOf(name: string): UserAvatar | null
  /** Why the agent can't be changed now, if it can't: shown instead of the list being live. */
  note?: string
  onChoose(name: string): void
}): React.JSX.Element {
  const list = agents.length ? agents : [{ name: 'Titan', id: 'titan', role: '' } as AgentDef]
  return (
    <ChipMenu
      label="Agent"
      title="The agent this chat goes to"
      words={value}
      lead={<ChatAvatar avatar={faceOf(value)} agent={value} agentColor={colorOf(value)} />}
      className="pick-agent"
    >
      {(close) => (
        <>
          <PickHead>{note ?? 'Who works on this chat'}</PickHead>
          <div className="pick-list" role="menu">
            {list.map((a) => (
              <PickRow
                key={a.id}
                lead={
                  <ChatAvatar avatar={faceOf(a.name)} agent={a.name} agentColor={colorOf(a.name)} />
                }
                name={a.name}
                detail={a.role || undefined}
                on={a.name === value}
                disabled={!!note && a.name !== value}
                onClick={() => {
                  close()
                  if (a.name !== value) onChoose(a.name)
                }}
              />
            ))}
          </div>
        </>
      )}
    </ChipMenu>
  )
}

// ---------- model ----------

export function ModelMenu({
  model,
  engine,
  cloud,
  own,
  onChoose,
  onMore
}: {
  model: string | null
  engine: EngineState
  cloud: CloudModel[]
  own: OwnKeyModel[]
  onChoose(model: string): void
  onMore(): void
}): React.JSX.Element {
  const [query, setQuery] = useState('')
  const ready = useMemo(
    () => engine.localModels.filter((m) => m.state === 'ready'),
    [engine.localModels]
  )
  const all = useMemo(
    () => modelChoices(ready, own, cloud, engine.cloudKey),
    [ready, own, cloud, engine.cloudKey]
  )
  const current = all.find((c) => c.id === model)
  const name = current?.name ?? modelName(model, engine)
  const vendor = model ? (current?.vendor ?? vendorOf(model, name)) : null
  const found = filterModels(all, query)

  return (
    <ChipMenu
      label="Model"
      title="The model this chat uses"
      words={model ? name : 'Choose a model'}
      lead={vendor ? <VendorMark vendor={vendor} /> : <Icon name="model" />}
      wide
      className="pick-model"
    >
      {(close) => (
        <>
          {all.length > 6 && (
            <label className="pick-search">
              <Icon name="search" />
              <span className="sr">Find a model</span>
              <input
                autoFocus
                value={query}
                placeholder="Find a model or a company"
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          )}
          <div className="pick-list" role="menu">
            {GROUPS.map((g) => {
              const inGroup = found.filter((c) => c.group === g.id)
              if (!inGroup.length) return null
              const shown = g.id === 'cloud' ? inGroup.slice(0, CLOUD_SHOWN) : inGroup
              return (
                <div key={g.id} className="pick-group">
                  <PickHead>{g.title}</PickHead>
                  {shown.map((c) => (
                    <PickRow
                      key={c.id}
                      lead={<VendorMark vendor={c.vendor} />}
                      name={c.name}
                      tag={c.tag || c.vendor.name}
                      on={c.id === model}
                      onClick={() => {
                        close()
                        setQuery('')
                        if (c.id !== model) onChoose(c.id)
                      }}
                    />
                  ))}
                  {shown.length < inGroup.length && (
                    <p className="pick-note">
                      {inGroup.length - shown.length} more: type to find one.
                    </p>
                  )}
                </div>
              )
            })}
            {found.length === 0 && (
              <p className="pick-note">
                {all.length === 0 ? 'No model is ready yet.' : 'No model matches.'}
              </p>
            )}
          </div>
          <button
            type="button"
            data-row
            className="pick-foot"
            onClick={() => {
              close()
              onMore()
            }}
          >
            <Icon name="model" /> All models, downloads and keys…
          </button>
        </>
      )}
    </ChipMenu>
  )
}

// ---------- effort ----------

const EFFORT_TEXT: Record<Effort, { label: string; detail: string }> = {
  low: { label: 'Low', detail: 'Quick answers. Costs the least.' },
  medium: { label: 'Medium', detail: 'Thinks a little before it acts.' },
  high: { label: 'High', detail: 'Thinks longest. Slower and costs more.' }
}

function effortLabel(effort: Effort | null | undefined): string {
  return effort ? EFFORT_TEXT[effort].label : 'Auto'
}

export function EffortMenu({
  value,
  note,
  onChoose
}: {
  value: Effort | null
  note?: string
  onChoose(effort: Effort | null): void
}): React.JSX.Element {
  return (
    <ChipMenu
      label="Effort"
      title="How hard the model thinks before it answers"
      words={effortLabel(value)}
      lead={<Icon name="gauge" />}
      className="pick-effort"
    >
      {(close) => (
        <>
          <PickHead>{note ?? 'How hard the model thinks'}</PickHead>
          <div className="pick-list" role="menu">
            <PickRow
              name="Auto"
              detail="The model’s own setting."
              on={!value}
              disabled={!!note && !!value}
              onClick={() => {
                close()
                if (value) onChoose(null)
              }}
            />
            {EFFORTS.map((e) => (
              <PickRow
                key={e}
                name={EFFORT_TEXT[e].label}
                detail={EFFORT_TEXT[e].detail}
                on={value === e}
                disabled={!!note && value !== e}
                onClick={() => {
                  close()
                  if (value !== e) onChoose(e)
                }}
              />
            ))}
          </div>
          <p className="pick-note">A model that can’t think harder works as it always does.</p>
        </>
      )}
    </ChipMenu>
  )
}

// ---------- folders (environments) ----------

type Draft = { id: string | null; name: string; folders: string[] }

export function EnvironmentMenu({
  client,
  folders,
  environments,
  value,
  note,
  onChoose,
  onProblem
}: {
  client: EngineClient | null
  /** The folders the user allowed: an environment can only hold these. */
  folders: string[]
  environments: Environment[]
  value: string | null
  note?: string
  onChoose(id: string | null): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const chosen = environments.find((e) => e.id === value) ?? null
  const words = chosen
    ? chosen.name
    : value
      ? 'Folders removed'
      : folders.length === 1
        ? folderName(folders[0]!)
        : 'All folders'

  return (
    <ChipMenu
      label="Folders"
      title="The folders this chat works in"
      words={words}
      lead={<Icon name="folder" />}
      wide
      className="pick-env"
    >
      {(close) => (
        <EnvironmentBody
          client={client}
          folders={folders}
          environments={environments}
          value={value}
          note={note}
          onChoose={onChoose}
          onProblem={onProblem}
          close={close}
        />
      )}
    </ChipMenu>
  )
}

/** What the folders menu shows; its form is forgotten when the menu closes. */
function EnvironmentBody({
  client,
  folders,
  environments,
  value,
  note,
  onChoose,
  onProblem,
  close
}: {
  client: EngineClient | null
  folders: string[]
  environments: Environment[]
  value: string | null
  note?: string
  onChoose(id: string | null): void
  onProblem(error: unknown): void
  close(): void
}): React.JSX.Element {
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const save = async (close: () => void): Promise<void> => {
    if (!client || !draft) return
    setSaving(true)
    setError('')
    try {
      const body = { name: draft.name, folders: draft.folders }
      const r = draft.id
        ? await client.send<{ environment: Environment }>(
            'PUT',
            `/v1/environments/${draft.id}`,
            body
          )
        : await client.send<{ environment: Environment }>('POST', '/v1/environments', body)
      setDraft(null)
      // A new set is what the chat uses next: that is why it was made here.
      if (!draft.id && !note) onChoose(r.environment.id)
      close()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That didn’t save.')
    } finally {
      setSaving(false)
    }
  }

  const remove = async (): Promise<void> => {
    if (!client || !draft?.id) return
    try {
      await client.send('DELETE', `/v1/environments/${draft.id}`)
      if (value === draft.id && !note) onChoose(null)
      setDraft(null)
    } catch (e) {
      onProblem(e)
    }
  }

  return draft ? (
    <form
      className="pick-form"
      onSubmit={(e) => {
        e.preventDefault()
        void save(close)
      }}
    >
      <PickHead>{draft.id ? 'Change this set of folders' : 'A new set of folders'}</PickHead>
      <label className="pick-field">
        <span className="sr">Name</span>
        <input
          autoFocus
          value={draft.name}
          maxLength={40}
          placeholder="Name, like Client work"
          onChange={(e) => setDraft({ ...draft, name: e.target.value })}
        />
      </label>
      <div className="pick-list pick-checks">
        {folders.length === 0 && (
          <p className="pick-note">No folder is allowed yet. Allow one first.</p>
        )}
        {folders.map((f) => {
          const on = draft.folders.includes(f)
          return (
            <label key={f} className="pick-check-row" title={f}>
              <input
                type="checkbox"
                data-row
                checked={on}
                disabled={!on && draft.folders.length >= MAX_ENVIRONMENT_FOLDERS}
                onChange={() =>
                  setDraft({
                    ...draft,
                    folders: on ? draft.folders.filter((x) => x !== f) : [...draft.folders, f]
                  })
                }
              />
              <span className="pick-text">
                <span className="pick-name">{folderName(f)}</span>
                <span className="pick-detail">{f}</span>
              </span>
            </label>
          )
        })}
      </div>
      <button
        type="button"
        data-row
        className="pick-foot"
        title="Opens the folder chooser. Only you can allow a folder."
        onClick={() => void window.titan117.addFolder()}
      >
        <Icon name="plus" /> Allow another folder…
      </button>
      {error && (
        <p className="pick-error" role="alert">
          {error}
        </p>
      )}
      <div className="pick-actions">
        {draft.id && (
          <button type="button" className="btn btn-quiet-danger" onClick={() => void remove()}>
            Delete
          </button>
        )}
        <span className="spacer" />
        <button type="button" className="btn" onClick={() => setDraft(null)}>
          Back
        </button>
        <button
          type="submit"
          className="btn btn-primary"
          disabled={saving || !draft.name.trim() || draft.folders.length === 0}
        >
          Save
        </button>
      </div>
    </form>
  ) : (
    <>
      <PickHead>{note ?? 'Where this chat may work'}</PickHead>
      <div className="pick-list" role="menu">
        <PickRow
          lead={<Icon name="folder" />}
          name="All allowed folders"
          detail={
            folders.length === 0
              ? 'None allowed yet'
              : folders.length === 1
                ? folderName(folders[0]!)
                : `${folders.length} folders`
          }
          on={!value}
          disabled={!!note && !!value}
          onClick={() => {
            close()
            if (value) onChoose(null)
          }}
        />
        {environments.map((env) => (
          <PickRow
            key={env.id}
            lead={<Icon name="box" />}
            name={env.name}
            detail={env.folders.map(folderName).join(', ')}
            on={env.id === value}
            disabled={!!note && env.id !== value}
            onClick={() => {
              close()
              if (env.id !== value) onChoose(env.id)
            }}
            after={
              <button
                type="button"
                className="pick-edit"
                aria-label={`Change ${env.name}`}
                title="Change or delete"
                onClick={() => {
                  setError('')
                  setDraft({ id: env.id, name: env.name, folders: env.folders })
                }}
              >
                <Icon name="pencil" />
              </button>
            }
          />
        ))}
      </div>
      <button
        type="button"
        data-row
        className="pick-foot"
        onClick={() => {
          setError('')
          setDraft({ id: null, name: '', folders: [] })
        }}
      >
        <Icon name="plus" /> New set of folders…
      </button>
      <button
        type="button"
        data-row
        className="pick-foot"
        title="Opens the folder chooser. Only you can allow a folder."
        onClick={() => {
          close()
          void window.titan117.addFolder()
        }}
      >
        <Icon name="folder" /> Allow a folder…
      </button>
    </>
  )
}

// ---------- when it asks ----------

export function AskMenu({
  client,
  changed,
  onSettings,
  onProblem
}: {
  client: EngineClient | null
  /** Anything that changes when protections may have changed elsewhere: read again. */
  changed?: unknown
  onSettings(): void
  onProblem(error: unknown): void
}): React.JSX.Element {
  const [level, setLevel] = useState<AskLevel>('changes')
  useEffect(() => {
    if (!client) return
    let live = true
    client
      .get<{ protections: Protections }>('/v1/protections')
      .then((r) => live && setLevel(askLevelOf(r.protections)))
      .catch(() => undefined)
    return () => {
      live = false
    }
  }, [client, changed])

  const choose = (next: Exclude<AskLevel, 'none'>): void => {
    if (!client) return
    client
      .send<{ protections: Protections }>('PUT', '/v1/protections', askLevelChange(next))
      .then((r) => setLevel(askLevelOf(r.protections)))
      .catch(onProblem)
  }

  const icon: IconName = level === 'changes' ? 'lock' : 'shield'
  return (
    <ChipMenu
      label="When it asks"
      title="When agents stop and ask you first"
      words={askLevelLabel(level)}
      lead={<Icon name={icon} />}
      right
      wide
      className={level === 'none' ? 'pick-ask chip-ask warn' : 'pick-ask chip-ask'}
    >
      {(close) => (
        <>
          <PickHead>When agents stop and ask you</PickHead>
          <div className="pick-list" role="menu">
            {ASK_LEVELS.map((l) => (
              <PickRow
                key={l.id}
                lead={<Icon name={l.id === 'changes' ? 'lock' : 'shield'} />}
                name={l.label}
                detail={l.detail}
                on={level === l.id}
                onClick={() => {
                  close()
                  if (level !== l.id) choose(l.id as Exclude<AskLevel, 'none'>)
                }}
              />
            ))}
          </div>
          {level === 'none' && (
            <p className="pick-note">
              Now: it doesn’t ask, not even before paying and deleting. Choose one above to switch
              asking back on.
            </p>
          )}
          <button
            type="button"
            data-row
            className="pick-foot"
            onClick={() => {
              close()
              onSettings()
            }}
          >
            <Icon name="shield" /> Every protection, in Settings…
          </button>
        </>
      )}
    </ChipMenu>
  )
}
