// What happens, and the free conditions (decisions §76), for the Automations form.
import {
  RULES,
  usable,
  WHATS,
  type ConditionDraft,
  type EventDraft,
  type EventKind,
  type SourceRow
} from './event-draft'

export function EventFields({
  kind,
  draft,
  sources,
  onChange
}: {
  kind: EventKind
  draft: EventDraft
  sources: SourceRow[]
  onChange(next: EventDraft): void
}): React.JSX.Element {
  const set = (patch: Partial<EventDraft>): void => onChange({ ...draft, ...patch })
  const list = usable(sources, kind)
  const connector = list.some((s) => s.name === draft.connector) ? draft.connector : list[0]?.name
  const tools = list.find((s) => s.name === connector)?.tools ?? []
  const whats = WHATS[kind]
  const what = draft.what || whats?.[0][0]
  if (kind !== 'repository' && !list.length)
    return (
      <span className="muted">
        {kind === 'mail'
          ? 'Connect a mailbox on the Connectors screen first.'
          : kind === 'calendar'
            ? 'Connect a calendar on the Connectors screen first.'
            : 'Connect a service on the Connectors screen first.'}
      </span>
    )
  return (
    <>
      {kind === 'repository' ? (
        <input
          className="search"
          aria-label="Repository"
          placeholder="owner/name"
          value={draft.repo}
          onChange={(e) => set({ repo: e.target.value })}
        />
      ) : (
        <select
          aria-label="Connector"
          value={connector}
          onChange={(e) => set({ connector: e.target.value, tool: '' })}
        >
          {list.map((s) => (
            <option key={s.name}>{s.name}</option>
          ))}
        </select>
      )}
      {whats && (
        <select
          aria-label="What happens"
          value={what}
          onChange={(e) => set({ what: e.target.value })}
        >
          {whats.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      )}
      {kind === 'calendar' && what === 'starting' && (
        <input
          className="search short"
          type="number"
          min={5}
          max={1440}
          aria-label="Minutes before"
          title="Minutes before"
          value={draft.minutes}
          onChange={(e) => set({ minutes: Number(e.target.value) })}
        />
      )}
      {kind === 'connector' && (
        <>
          <select
            aria-label="Reading tool"
            value={tools.includes(draft.tool) ? draft.tool : tools[0]}
            onChange={(e) => set({ tool: e.target.value })}
          >
            {tools.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <input
            className="search mono"
            aria-label="Input for the tool"
            placeholder='{"query":"…"} (optional)'
            value={draft.input}
            onChange={(e) => set({ input: e.target.value })}
          />
        </>
      )}
    </>
  )
}

export function Conditions({
  list,
  fileOnly,
  onChange
}: {
  list: ConditionDraft[]
  /** A folder: only the file's name can be looked at. */
  fileOnly: boolean
  onChange(next: ConditionDraft[]): void
}): React.JSX.Element {
  const rules = fileOnly ? RULES.filter(([r]) => r.startsWith('title:')) : RULES
  return (
    <>
      <p className="muted">
        Only when all of these hold. They are checked on this laptop without AI, so nothing is spent
        on the rest.
      </p>
      {list.map((c, i) => (
        <div key={i} className="add-row">
          <select
            aria-label="Condition"
            value={c.rule}
            onChange={(e) =>
              onChange(list.map((x, n) => (n === i ? { ...x, rule: e.target.value } : x)))
            }
          >
            {rules.map(([value, label]) => (
              <option key={value} value={value}>
                {fileOnly ? label.replace('title', 'file name') : label}
              </option>
            ))}
          </select>
          <input
            className="search"
            aria-label="Condition value"
            placeholder={rules.find(([r]) => r === c.rule)?.[2]}
            value={c.value}
            onChange={(e) =>
              onChange(list.map((x, n) => (n === i ? { ...x, value: e.target.value } : x)))
            }
          />
          <button className="btn" onClick={() => onChange(list.filter((_, n) => n !== i))}>
            Remove
          </button>
        </div>
      ))}
      {list.length < 5 && (
        <button
          className="btn"
          onClick={() => onChange([...list, { rule: rules[0][0], value: '' }])}
        >
          Add a condition
        </button>
      )}
    </>
  )
}
