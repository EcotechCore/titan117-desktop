// One task: your messages, the agent's steps folded under one line, approval
// cards and the answer (design.md §6, layout v2, decisions §67).
import { useEffect, useRef, useState } from 'react'

import {
  FREE_MODEL,
  type Approval,
  type ApprovalAnswer,
  type Compaction,
  type PictureRef,
  type TaskDetail,
  type ToolCall
} from '../../shared/protocol'
import { createCardKeyGate } from './card-keys-lib'
import { diffCounts } from './code-lib'
import { Diff } from './Diff'
import { Markdown } from './Markdown'
import { PartView, QuestionCard, type PartContext } from './Parts'
import { partsOf } from './parts-lib'
import { questionOf } from '../../shared/chat-parts'
import { pullRequestUrl } from './links-lib'
import { stateOf } from './avatar/look'
import { Icon } from './ui'
import type { EngineClient } from './engine'
import { rememberedUnder } from './learning-lib'
import type { Memory } from '../../shared/protocol'
import { ChatAvatar } from './AvatarBuilder'
import { useAvatars } from './avatar/avatars-client'
import { CodeUndo } from './CodeUndo'
import { lastCompaction } from './context-lib'
import {
  age,
  callsOf,
  clipOutput,
  compactedBefore,
  duration,
  filesMade,
  handOverLine,
  smallUsd,
  stretches,
  turns,
  turnSummary,
  type Stretch,
  type Turn
} from './layout-lib'

/** A picture the user put in a message (decisions §80): a crop of their screen. */
function MessagePicture({
  client,
  taskId,
  picture
}: {
  client: EngineClient
  taskId: string
  picture: PictureRef
}): React.JSX.Element {
  const [src, setSrc] = useState<string | null | 'gone'>(null)
  useEffect(() => {
    client
      .get<{ dataUrl: string }>(`/v1/tasks/${taskId}/picture?id=${encodeURIComponent(picture.id)}`)
      .then((r) => setSrc(r.dataUrl))
      .catch(() => setSrc('gone'))
  }, [client, taskId, picture.id])
  if (src === 'gone')
    return <span className="bubble-picture-gone">A picture that isn’t on this laptop</span>
  return src ? (
    <img
      className="bubble-picture"
      src={src}
      alt={`Part of your screen, ${picture.width}×${picture.height}`}
    />
  ) : (
    <span
      className="bubble-picture bubble-picture-wait"
      style={{ aspectRatio: `${picture.width} / ${picture.height}` }}
    />
  )
}

const TOOL_LABEL: Record<string, string> = {
  list_folder: 'List folder',
  read_file: 'Read file',
  write_file: 'Write file',
  search_files: 'Search files',
  move_file: 'Move',
  make_folder: 'New folder',
  delete_file: 'Delete',
  agent_hand_over: 'Give the chat to',
  agent_delegate: 'Hand out parts',
  show: 'Show',
  ask_user: 'Ask you',
  web_search: 'Search the web',
  artifact_create: 'Make',
  artifact_update: 'Change',
  image_create: 'Make an image',
  video_create: 'Make a video',
  run_command: 'Command',
  run_code: 'Script',
  web_fetch: 'Read page',
  browser_open: 'Browser',
  browser_view: 'Browser · read page',
  browser_click: 'Browser · click',
  browser_type: 'Browser · fill',
  browser_select: 'Browser · choose',
  browser_back: 'Browser · back',
  memory_search: 'Memory',
  memory_save: 'Remember',
  memory_forget: 'Forget',
  skill_read: 'Skill',
  skill_save: 'Save skill',
  past_tasks: 'Past tasks',
  speak: 'Read aloud',
  transcribe: 'Transcribe',
  code_task: 'Coding engine',
  git_status: 'Git status',
  git_diff: 'Git diff',
  git_branch: 'Branch',
  git_commit: 'Commit',
  git_push: 'Push',
  pull_request: 'Pull request'
}

/** The user's own coding tools (13.14), by the id code_task gets. */
const OWN_TOOL_LABEL: Record<string, string> = {
  'claude-code': 'Claude Code (your plan)',
  codex: 'Codex (your plan)',
  cursor: 'Cursor’s agent (your plan)',
  grok: 'Grok (your plan)'
}

function stepLabel(call: ToolCall): string {
  const own = call.name === 'code_task' ? OWN_TOOL_LABEL[String(call.input.tool ?? '')] : undefined
  const what = own ?? TOOL_LABEL[call.name] ?? call.name.replace(/_/g, ' ')
  const detail = [
    'path',
    'command',
    'url',
    'query',
    'name',
    'text',
    'from',
    'request',
    'message',
    'title'
  ].map((k) => call.input[k])
  const first = detail.find((d) => typeof d === 'string' && d) as string | undefined
  return first ? `${what} · ${first.length > 90 ? `${first.slice(0, 90)}…` : first}` : what
}

/** The picture a card carries (decisions §89.3): the spot a click would land on. */
function cardPicture(input: Record<string, unknown>): PictureRef | null {
  const p = input.picture as Partial<PictureRef> | null | undefined
  return p &&
    typeof p.id === 'string' &&
    typeof p.width === 'number' &&
    typeof p.height === 'number'
    ? (p as PictureRef)
    : null
}

/** The words a card wants on its yes and no buttons: short plain text only. */
function cardButtons(input: Record<string, unknown>): { yes: string; no: string } | null {
  const b = input.buttons as { yes?: unknown; no?: unknown } | undefined
  if (!b || typeof b.yes !== 'string' || typeof b.no !== 'string') return null
  if (!b.yes.trim() || !b.no.trim() || b.yes.length > 24 || b.no.length > 24) return null
  return { yes: b.yes, no: b.no }
}

/**
 * The plan card of a task that uses desktop apps may offer a third button, "Show me first"
 * (decisions §92.5): Titan marks on the screen what it would do, and does nothing.
 */
function previewButton(input: Record<string, unknown>): string | null {
  const b = input.buttons as { preview?: unknown } | undefined
  return b && typeof b.preview === 'string' && b.preview.trim() && b.preview.length <= 24
    ? b.preview
    : null
}

/** A waiting card: a question with options (decisions §108.6), or an approval. */
function AskCard({
  approval,
  onAnswer,
  client
}: {
  approval: Approval
  onAnswer(id: string, answer: ApprovalAnswer): void
  client?: EngineClient | null
}): React.JSX.Element {
  const question = questionOf(approval.input)
  return question ? (
    <QuestionCard
      approval={approval}
      question={question}
      client={client ?? null}
      onSkip={() => onAnswer(approval.id, 'deny')}
    />
  ) : (
    <ApprovalCard approval={approval} onAnswer={onAnswer} client={client} />
  )
}

export function ApprovalCard({
  approval,
  onAnswer,
  client
}: {
  approval: Approval
  onAnswer(id: string, answer: ApprovalAnswer): void
  /** To show a card's picture; without it the card asks in words only. */
  client?: EngineClient | null
}): React.JSX.Element {
  const picture = cardPicture(approval.input)
  const content = typeof approval.input.content === 'string' ? approval.input.content : null
  const code = typeof approval.input.code === 'string' ? approval.input.code : null
  const steps = typeof approval.input.steps === 'string' ? approval.input.steps : null
  const review = content ?? code ?? steps
  // A change from the coding engine: its diff, to review before saying yes (13.3).
  const diff =
    typeof approval.input.diff === 'string' && approval.input.diff ? approval.input.diff : null
  const body = typeof approval.input.body === 'string' ? approval.input.body : null
  // An app build's plan (6.7): read it before saying yes.
  const plan = typeof approval.input.plan === 'string' ? approval.input.plan : null
  const counts = diff ? diffCounts(diff) : null
  // A card may name its own two buttons (decisions §92.2: "Go on" and "Stop").
  const buttons = cardButtons(approval.input)
  const preview = client ? previewButton(approval.input) : null
  // The agent waits while you type in its browser (decisions §102.7): if the browser was
  // closed by mistake, it comes back from here, on the page it was on.
  const yourTurn = approval.input.browser === true
  const [browser, setBrowser] = useState<'idle' | 'opening' | 'open' | string>('idle')
  const reopen = (): void => {
    if (!client) return
    setBrowser('opening')
    client
      .send('POST', `/v1/tasks/${approval.taskId}/browser`, {})
      .then(() => setBrowser('open'))
      .catch((e: unknown) =>
        setBrowser(e instanceof Error ? e.message : 'The browser didn’t open.')
      )
  }
  // Keys typed before the card opened never answer it (decisions §100.14).
  const cardRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const gate = createCardKeyGate(performance.now())
    const inCard = (e: KeyboardEvent): boolean =>
      e.target instanceof Node && !!cardRef.current?.contains(e.target)
    const down = (e: KeyboardEvent): void => {
      if (!gate.down(e) && inCard(e)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    const up = (e: KeyboardEvent): void => {
      if (!gate.up(e) && inCard(e)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('keydown', down, true)
    window.addEventListener('keyup', up, true)
    return () => {
      window.removeEventListener('keydown', down, true)
      window.removeEventListener('keyup', up, true)
    }
  }, [approval.id])
  return (
    <div className="approval" role="group" aria-label="Approval needed" ref={cardRef}>
      <p className="approval-q">
        {yourTurn
          ? 'Your turn in the browser:'
          : approval.risk === 'external'
            ? 'This always needs your OK:'
            : 'Allow this?'}
      </p>
      <p className="approval-what">{approval.summary}</p>
      {client && picture && (
        <div className="approval-picture">
          <MessagePicture client={client} taskId={approval.taskId} picture={picture} />
        </div>
      )}
      {diff !== null && counts && (
        <details className="approval-review" open>
          <summary>
            Review the change · <span className="diff-add-n">+{counts.added}</span>{' '}
            <span className="diff-del-n">−{counts.removed}</span>
          </summary>
          <Diff text={diff} max={400} />
        </details>
      )}
      {plan !== null && (
        <details className="approval-review" open>
          <summary>Review the plan</summary>
          <pre className="cmd approval-plan">{plan}</pre>
        </details>
      )}
      {body !== null && (
        <details className="approval-review" open>
          <summary>Review the pull request</summary>
          <pre className="cmd">{body.length > 4000 ? `${body.slice(0, 4000)}\n…` : body}</pre>
        </details>
      )}
      {review !== null && (
        <details className="approval-review" open={code !== null}>
          <summary>
            {code !== null
              ? 'Review the script'
              : steps !== null
                ? 'Review the skill'
                : 'Review what will be written'}
          </summary>
          <pre className="cmd">{review.length > 4000 ? `${review.slice(0, 4000)}\n…` : review}</pre>
        </details>
      )}
      <div className="approval-actions">
        <button className="btn btn-primary" onClick={() => onAnswer(approval.id, 'approve')}>
          {buttons?.yes ?? 'Approve'}
        </button>
        {approval.canAlways && (
          <button className="btn" onClick={() => onAnswer(approval.id, 'always')}>
            {approval.alwaysLabel ?? 'Always in this task'}
          </button>
        )}
        {preview && client && (
          <button
            className="btn"
            title="Titan marks on your screen where it would click and what it would type. Nothing is done until you say Do it."
            onClick={() =>
              void client
                .send('POST', `/v1/approvals/${approval.id}`, { answer: 'preview' })
                .catch(() => undefined)
            }
          >
            {preview}
          </button>
        )}
        {yourTurn && client && (
          <button
            className="btn"
            disabled={browser === 'opening'}
            title="Opens Titan’s browser again on the page it was on, if you closed it."
            onClick={reopen}
          >
            <Icon name="globe" /> Open the browser again
          </button>
        )}
        <button className="btn" onClick={() => onAnswer(approval.id, 'deny')}>
          {buttons?.no ?? 'Deny'}
        </button>
      </div>
      {yourTurn && (
        <p className="approval-note" role="status">
          {browser === 'open'
            ? 'The browser is open. Type what it needs there, then say Done here.'
            : browser === 'idle' || browser === 'opening'
              ? 'What you type there stays in the browser: Titan doesn’t see or keep passwords.'
              : browser}
        </p>
      )}
    </div>
  )
}

type StepState = 'done' | 'running' | 'waiting' | 'refused'

function Step({
  call,
  state,
  link,
  output
}: {
  call: ToolCall
  state: StepState
  /** Where the step's result lives, e.g. the pull request it opened. */
  link?: { url: string; label: string } | null
  /** What the tool answered (decisions §108.4): the step opens to it. Plain text, never run. */
  output?: string | null
}): React.JSX.Element {
  const [open, setOpen] = useState(false)
  const shown = output ? clipOutput(output) : ''
  const label = stepLabel(call)
  const said =
    state === 'done'
      ? 'Done'
      : state === 'refused'
        ? 'Not run'
        : state === 'waiting'
          ? 'Needs you'
          : 'Working'
  return (
    <li className="step-item">
      <div className={`step step-${state}`}>
        <span className="step-mark" aria-hidden="true">
          {state === 'done' && <Icon name="check" />}
          {state === 'refused' && <Icon name="x" />}
        </span>
        {shown ? (
          <button
            className="step-text step-open"
            aria-expanded={open}
            title={open ? 'Hide what it answered' : 'Show what it answered'}
            onClick={() => setOpen(!open)}
          >
            {label}
          </button>
        ) : (
          <span className="step-text">{label}</span>
        )}
        {link && (
          <a
            className="step-link"
            href={link.url}
            target="_blank"
            rel="noreferrer"
            title={link.url}
          >
            {link.label}
          </a>
        )}
        <span className="step-state">{said}</span>
        {shown && (
          <span className={open ? 'worked-chev open' : 'worked-chev'} aria-hidden="true">
            ›
          </span>
        )}
      </div>
      {open && shown && <pre className="cmd step-output">{shown}</pre>}
    </li>
  )
}

/** One ask's answer: "Titan worked for 48s · 6 steps · $0.004 ›", the steps, then the answer. */
function Reply({
  turn,
  agent,
  ownFace,
  last,
  detail,
  colorOf,
  streaming,
  results,
  pending,
  onAnswer,
  onReadAloud,
  onOpenFile,
  parts,
  client
}: {
  /** One agent's stretch of a turn: its messages and its tools' answers. */
  turn: Turn
  /** Who wrote this stretch (decisions §108.1): the name and the face on its line. */
  agent: string
  /** Several agents wrote in this chat: each wears its own face, never the chat's. */
  ownFace: boolean
  /** The chat's last stretch: the one that is working, when the chat is. */
  last: boolean
  detail: TaskDetail
  colorOf(agent: string): string
  streaming: string
  results: Map<string, { isError: boolean; output: string }>
  pending: Map<string, Approval>
  onAnswer(id: string, answer: ApprovalAnswer): void
  onReadAloud?(text: string): void
  onOpenFile?(path: string): void
  /** What the parts' visuals may use (decisions §108.4). */
  parts: PartContext
  client?: EngineClient | null
}): React.JSX.Element | null {
  const { task } = detail
  const active = last && (task.status === 'running' || task.status === 'waiting')
  // Folded once it's done; open while it works, so the running step shows.
  const [open, setOpen] = useState<boolean | null>(null)
  const unfolded = open ?? active
  const calls = callsOf(turn)
  const assistant = turn.replies.filter((m) => m.message.role === 'assistant')
  const final = assistant[assistant.length - 1]
  const finalMessage = final?.message.role === 'assistant' ? final.message : null
  const answer =
    finalMessage && !finalMessage.toolCalls?.length && finalMessage.text ? finalMessage.text : null
  // Words said between steps stay with the steps.
  const between = assistant.filter((m) => m !== final || !answer)
  const foldable =
    calls.length > 0 || between.some((m) => m.message.role === 'assistant' && m.message.text)
  const { avatarOf, agentAvatar } = useAvatars(client ?? null)
  const summary = turnSummary(turn, detail.activity, null)
  const files = filesMade(turn.replies)
  const head = active
    ? `${agent} is working${calls.length ? ` · step ${calls.length}` : ''}`
    : `${agent} ${calls.length ? 'worked for' : 'answered in'} ${duration(summary.seconds)}${
        calls.length ? ` · ${calls.length} step${calls.length === 1 ? '' : 's'}` : ''
      } · ${task.model === FREE_MODEL ? 'free, no AI used' : smallUsd(summary.costUsd)}`
  if (!turn.replies.length && !active) return null

  return (
    <div className="reply">
      <button
        className="worked"
        aria-expanded={foldable ? unfolded : undefined}
        disabled={!foldable}
        onClick={() => setOpen(!unfolded)}
      >
        <ChatAvatar
          avatar={ownFace ? agentAvatar(agent) : avatarOf(task.id, agent)}
          agent={agent}
          agentColor={colorOf(agent)}
          state={last ? stateOf(task.status) : 'idle'}
        />
        <span className={active ? 'worked-text grad-text' : 'worked-text'}>{head}</span>
        {foldable && (
          <span className={unfolded ? 'worked-chev open' : 'worked-chev'} aria-hidden="true">
            ›
          </span>
        )}
      </button>
      {unfolded && foldable && (
        <ul className="steps">
          {between.map((m) =>
            m.message.role !== 'assistant' ? null : (
              <li key={m.id} className="step-group">
                {m.message.text && <p className="step-say">{m.message.text}</p>}
                {(m.message.toolCalls ?? []).length > 0 && (
                  <ul>
                    {(m.message.toolCalls ?? []).map((call) => {
                      const result = results.get(call.id)
                      const state: StepState = result
                        ? result.isError
                          ? 'refused'
                          : 'done'
                        : pending.has(call.id)
                          ? 'waiting'
                          : active
                            ? 'running'
                            : 'refused'
                      // A pull request it opened or prepared: a link to it (GitHub's page).
                      const url =
                        result && !result.isError && call.name === 'pull_request'
                          ? (pullRequestUrl(result.output) ??
                            /https:\/\/github\.com\/\S+\/compare\/\S+/.exec(result.output)?.[0] ??
                            null)
                          : null
                      const link = url
                        ? {
                            url,
                            label: /\/pull\/\d+/.test(url) ? 'Open on GitHub' : 'Create on GitHub'
                          }
                        : null
                      return (
                        <Step
                          key={call.id}
                          call={call}
                          state={state}
                          link={link}
                          output={result?.output}
                        />
                      )
                    })}
                  </ul>
                )}
              </li>
            )
          )}
        </ul>
      )}
      {partsOf(turn.replies).map((part) => (
        <PartView key={`${part.kind}-${part.id}`} part={part} ctx={parts} />
      ))}
      {calls.map((call) => {
        const approval = pending.get(call.id)
        return approval ? (
          <AskCard key={approval.id} approval={approval} onAnswer={onAnswer} client={client} />
        ) : null
      })}
      {answer && (
        <div className="reply-text">
          <Markdown text={answer} />
        </div>
      )}
      {active && streaming && (
        <div className="reply-text">
          <Markdown text={streaming} />
        </div>
      )}
      {files.length > 0 && (
        <div className="made-card">
          <Icon name="file" />
          <span className="made-text">
            {files.length === 1 ? '1 file made: ' : `${files.length} files made: `}
            {files.map((f, i) => (
              <span key={f.path}>
                {i > 0 && ', '}
                {onOpenFile && files.length > 1 ? (
                  <button
                    className="made-name made-open mono"
                    title={`Open ${f.path}`}
                    onClick={() => onOpenFile(f.path)}
                  >
                    {f.name}
                  </button>
                ) : (
                  <span className="made-name mono" title={f.path}>
                    {f.name}
                  </span>
                )}
              </span>
            ))}
          </span>
          {onOpenFile && files.length === 1 && (
            <button className="btn" onClick={() => onOpenFile(files[0].path)}>
              Open
            </button>
          )}
        </div>
      )}
      {answer && final && (
        <div className="reply-meta">
          {onReadAloud && (
            <button className="meta-btn" onClick={() => onReadAloud(answer)}>
              <Icon name="speaker" /> Read aloud
            </button>
          )}
          <span className="faint">{age(final.createdAt)}</span>
        </div>
      )}
    </div>
  )
}

/**
 * What was remembered from the user's own words in this task (decisions §100.3), and Undo,
 * which forgets it (an older preference it replaced is used again).
 */
function useRemembered(
  client: EngineClient | null,
  taskId: string,
  stamp: string
): [Memory[], (id: string) => void] {
  const [items, setItems] = useState<Memory[]>([])
  useEffect(() => {
    let live = true
    client
      ?.get<{ memories: Memory[] }>(`/v1/memory?task=${encodeURIComponent(taskId)}`)
      .then((r) => live && setItems(r.memories))
      .catch(() => live && setItems([]))
    return () => {
      live = false
    }
  }, [client, taskId, stamp])
  const forget = (id: string): void => {
    setItems((list) => list.filter((m) => m.id !== id))
    void client?.send('DELETE', `/v1/memory/${id}`).catch(() => undefined)
  }
  return [items, forget]
}

export function TaskView({
  detail,
  streaming,
  colorOf,
  onAnswer,
  onReadAloud,
  onOpenFile,
  onOpenArtifact,
  onOpenTask,
  client
}: {
  detail: TaskDetail
  streaming: string
  /** Each agent's own colour, for its face (Titan's is tomato). */
  colorOf(agent: string): string
  onAnswer(id: string, answer: ApprovalAnswer): void
  onReadAloud?(text: string): void
  /** Opens a file the task made in the right panel. */
  onOpenFile?(path: string): void
  /** Opens an artifact beside the chat, from its card (decisions §108.4). */
  onOpenArtifact?(id: string): void
  /** Opens a part handed to another agent, from its card. */
  onOpenTask?(id: string): void
  /** Loads the images the task made; without it they aren't shown. */
  client?: EngineClient | null
}): React.JSX.Element {
  const { task, messages, approvals } = detail
  // Where the model's reading starts (decisions §107.2): above the first turn it still
  // reads word for word. The chat above the line stays as it was.
  const compaction = lastCompaction(detail.compactions)
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [messages.length, streaming, approvals.length, task.status])

  const usedCodeEngine = messages.some(({ message }) =>
    message.role === 'assistant'
      ? (message.toolCalls ?? []).some((call) => call.name === 'code_task')
      : false
  )
  const results = new Map<string, { isError: boolean; output: string }>()
  for (const { message } of messages)
    if (message.role === 'tool')
      results.set(message.callId, { isError: !!message.isError, output: message.output })
  const pending = new Map(approvals.filter((a) => a.status === 'pending').map((a) => [a.callId, a]))
  const active = task.status === 'running' || task.status === 'waiting'
  const toolCallIds = new Set<string>()
  for (const { message } of messages)
    if (message.role === 'assistant')
      for (const call of message.toolCalls ?? []) toolCallIds.add(call.id)
  const all = turns(messages)
  const asks = messages
    .filter((m) => m.message.role === 'user')
    .map((m) => ({ id: m.id, createdAt: m.createdAt }))
  const [remembered, forget] = useRemembered(
    client ?? null,
    task.id,
    `${messages.length}:${task.status}`
  )
  const under = rememberedUnder(asks, remembered)

  const parts: PartContext = {
    client: client ?? null,
    taskId: task.id,
    handed: detail.parts ?? [],
    colorOf,
    onOpenArtifact,
    onOpenTask
  }

  // Who wrote what (decisions §108.1): each turn split where the agent changes. The agent
  // that has the chat now gets a line as soon as it works, before it has written anything.
  const split: Stretch[][] = all.map((turn) => stretches(turn, task.agent))
  const lastSplit = split[split.length - 1]
  if (active && lastSplit && lastSplit[lastSplit.length - 1]?.agent !== task.agent)
    lastSplit.push({ agent: task.agent, replies: [] })
  const several = new Set(split.flat().map((s) => s.agent)).size > 1
  /** The stretch before a turn's first one, for the line where the user switched agent. */
  const before = (i: number): Stretch | null => {
    for (let k = i - 1; k >= 0; k--) if (split[k].length) return split[k][split[k].length - 1]
    return null
  }

  return (
    <div className="thread">
      {all.map((turn, i) => (
        <div key={turn.ask?.id ?? turn.replies[0]?.id ?? i} className="turn">
          {compaction && i === compactedBefore(all, compaction.upToSeq) && (
            <CompactedLine compaction={compaction} />
          )}
          {(() => {
            const was = before(i)
            const first = split[i][0]
            return was && first && was.agent !== first.agent ? (
              <HandOverLine text={handOverLine(was, first.agent)} />
            ) : null
          })()}
          {turn.ask?.message.role === 'user' && (
            <div className="bubble">
              {client && turn.ask.message.pictures?.length ? (
                <div className="bubble-pictures">
                  {turn.ask.message.pictures.map((p) => (
                    <MessagePicture key={p.id} client={client} taskId={task.id} picture={p} />
                  ))}
                </div>
              ) : null}
              {turn.ask.message.text}
            </div>
          )}
          {turn.ask &&
            under.get(turn.ask.id)?.map((m) => (
              <p key={m.id} className="learn-remembered" role="status">
                <Icon name="brain" />
                <span>
                  Remembered: <strong>{m.text}</strong>
                </span>
                <button className="learn-undo" onClick={() => forget(m.id)}>
                  Undo
                </button>
              </p>
            ))}
          {split[i].map((stretch, k) => (
            <div key={stretch.replies[0]?.id ?? `now-${k}`} className="stretch">
              {k > 0 && <HandOverLine text={handOverLine(split[i][k - 1], stretch.agent)} />}
              <Reply
                turn={{ ask: k === 0 ? turn.ask : null, replies: stretch.replies }}
                agent={stretch.agent}
                ownFace={several}
                last={i === all.length - 1 && k === split[i].length - 1}
                detail={detail}
                colorOf={colorOf}
                streaming={streaming}
                results={results}
                pending={pending}
                onAnswer={onAnswer}
                onReadAloud={onReadAloud}
                onOpenFile={onOpenFile}
                parts={parts}
                client={client}
              />
            </div>
          ))}
          {split[i].length === 0 && (
            <Reply
              turn={turn}
              agent={task.agent}
              ownFace={several}
              last={i === all.length - 1}
              detail={detail}
              colorOf={colorOf}
              streaming={streaming}
              results={results}
              pending={pending}
              onAnswer={onAnswer}
              onReadAloud={onReadAloud}
              onOpenFile={onOpenFile}
              parts={parts}
              client={client}
            />
          )}
        </div>
      ))}

      {/* Asks that aren't one of the agent's own steps: the coding engine's commands and changes. */}
      {approvals
        .filter((a) => a.status === 'pending' && !toolCallIds.has(a.callId))
        .map((approval) => (
          <AskCard key={approval.id} approval={approval} onAnswer={onAnswer} client={client} />
        ))}

      {compaction && compactedBefore(all, compaction.upToSeq) === all.length && (
        <CompactedLine compaction={compaction} />
      )}

      {active && all.length === 0 && <p className="working">Working</p>}

      {/* Undo for the task's last coding job (decisions §109, batch 4), once it has stopped working. */}
      {client && !active && usedCodeEngine && (
        <CodeUndo
          client={client}
          query={`task=${encodeURIComponent(task.id)}`}
          refresh={`${messages.length}:${task.status}`}
        />
      )}

      {task.note && (
        <p className={task.status === 'error' ? 'note note-error' : 'note'} role="status">
          {task.note}
        </p>
      )}
      <div ref={end} />
    </div>
  )
}

/** Where the chat changed agent (decisions §108.3): a quiet line, as wide as the chat. */
function HandOverLine({ text }: { text: string }): React.JSX.Element {
  return (
    <div className="compacted-line hand-over-line" role="note">
      <span className="compacted-rule" />
      <span className="compacted-text">
        <Icon name="users" />
        {text}
      </span>
      <span className="compacted-rule" />
    </div>
  )
}

/**
 * The line in the chat where a compaction's summary ends (decisions §107.2): everything
 * above it is still there to read, and the model reads the summary in its place.
 */
function CompactedLine({ compaction }: { compaction: Compaction }): React.JSX.Element {
  const [open, setOpen] = useState(false)
  return (
    <div className="compacted" role="note">
      <div className="compacted-line">
        <span className="compacted-rule" />
        <span className="compacted-text">
          <Icon name="sparkles" />
          {compaction.auto
            ? 'The chat got long, so the messages above were summarised for the model'
            : 'You compacted the chat: the messages above were summarised for the model'}
        </span>
        <button className="compacted-more" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? 'Hide summary' : 'Show summary'}
        </button>
        <span className="compacted-rule" />
      </div>
      {open && (
        <div className="compacted-summary">
          <Markdown text={compaction.summary} />
        </div>
      )}
    </div>
  )
}
