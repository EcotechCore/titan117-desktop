/**
 * The local API's shapes, shared by the engine and the window (architecture
 * §3). Types only: nothing here may import from the engine or from Node.
 */

import type { AwakeMode } from './awake'

export const LOCAL_API_VERSION = 1

/** How risky a tool is (guardrails §4). */
export type Risk =
  /** Reads inside allowed folders. Runs without asking; always logged. */
  | 'read'
  /** Changes something on the laptop. Asks, unless the user allowed it for this task. */
  | 'write'
  /** Publish, send, post, pay, delete, push. Always asks, whatever the settings. */
  | 'external'

export type TaskStatus = 'running' | 'waiting' | 'done' | 'stopped' | 'error'

/**
 * Where a task was started when not at the laptop (decisions §89.6): a paired browser or
 * phone, a chat channel, or a schedule or trigger. Desktop apps are used only in a task
 * started on the laptop or from a paired device.
 */
export type TaskOrigin = 'device' | 'chat' | 'automation'

export type TaskMode = 'normal' | 'research' | 'guide'

export interface Task {
  id: string
  title: string
  agent: string
  model: string
  status: TaskStatus
  /** Why a task stopped or failed, in plain words. */
  note: string | null
  steps: number
  costUsd: number
  /**
   * Deep research (feature 16.8) runs with a bigger budget and its own instructions.
   * `guide` is Show me how (decisions §92.6): Titan looks at the screen and draws on it,
   * and never acts.
   */
  mode: TaskMode
  /** The task this one is a part of, when a manager agent handed it out (4.6). */
  parentId: string | null
  /** The laptop this conversation was carried from by sync (decisions §65.3), if any. */
  syncedFrom?: string | null
  /** The allowed folder the task first worked in (decisions §67), for the sidebar; null until then. */
  folder?: string | null
  /** Null or absent: started on the laptop. */
  startedFrom?: TaskOrigin | null
  /**
   * A desktop task (decisions §99): spoken with the talk key at the laptop, so it is done
   * in the user's own apps. The computer tools are always shown; Titan's own browser isn't.
   */
  desktop?: boolean
  /** How hard the model thinks, chosen in the chat (decisions §102.1); absent: its own default. */
  effort?: Effort | null
  /** The environment the task works in (decisions §102.2), by id; absent: every allowed folder. */
  environment?: string | null
  createdAt: number
  updatedAt: number
}

/**
 * How hard a model thinks before it answers (decisions §102.1), for models that can. Chosen
 * in the chat; `null` leaves the model's own default, which is what every task had before.
 */
export const EFFORTS = ['low', 'medium', 'high'] as const
export type Effort = (typeof EFFORTS)[number]

export function isEffort(value: unknown): value is Effort {
  return typeof value === 'string' && (EFFORTS as readonly string[]).includes(value)
}

/**
 * An environment (decisions §102.2): a named set of folders a chat works in. Its folders are
 * always folders the user already allowed; a task in an environment may use only those.
 */
export interface Environment {
  id: string
  name: string
  folders: string[]
}

/** What a chat used, for the Chats list (decisions §102.9): sizes and names only. */
export interface TaskUsage {
  /** The characters of its messages: four make a token, as the context meter counts. */
  chars: number
  /** Every agent that worked in it, parts included, the first one first. */
  agents: string[]
}

export interface ToolCall {
  id: string
  name: string
  input: Record<string, unknown>
}

/**
 * A picture the user put in a message (decisions §80): a crop of the screen
 * from "Ask about the screen". Kept in the laptop's database with its task;
 * the model gets it with the message.
 */
export interface PictureRef {
  id: string
  mime: 'image/png' | 'image/jpeg'
  width: number
  height: number
}

/** At most this many pictures in one message, and the latest this many go to the model. */
export const MAX_PICTURES = 3

export type ChatMessage =
  | { role: 'user'; text: string; pictures?: PictureRef[] }
  | {
      role: 'assistant'
      text: string
      toolCalls?: ToolCall[]
      /**
       * The provider's own content blocks for this turn, sent back unchanged on
       * the next turn (Anthropic's thinking blocks must be). Only that provider reads it.
       */
      raw?: { source: 'anthropic'; content: unknown[]; prefix?: string }
      /**
       * What the model thought before it answered, as words, when its provider sends them
       * (decisions §108.4). Shown folded in the chat; never sent back to a model.
       */
      thinking?: string
      /**
       * A free action's answer, which repeats tool results without their
       * untrusted frame: shown to the user, never sent to a model (decisions §73).
       */
      free?: true
    }
  | {
      role: 'tool'
      callId: string
      name: string
      output: string
      isError?: boolean
      /** A screenshot the tool took for the model (decisions §89.7). */
      pictures?: PictureRef[]
    }

export interface StoredMessage {
  id: string
  taskId: string
  seq: number
  createdAt: number
  message: ChatMessage
  /**
   * The chat's agent when this message was saved (decisions §108.1). A chat can change
   * agent, so each reply keeps its own. Missing on messages from before this.
   */
  agent?: string
}

export type ApprovalStatus = 'pending' | 'approved' | 'denied' | 'expired'
export type ApprovalAnswer = 'approve' | 'always' | 'deny'

export interface Approval {
  id: string
  taskId: string
  callId: string
  tool: string
  risk: Risk
  /** One line: what will happen if the user approves. */
  summary: string
  input: Record<string, unknown>
  status: ApprovalStatus
  /** Whether "always" is offered (never for external actions or the always-ask list). */
  canAlways: boolean
  /** What "always" means here when it isn't "always in this task", e.g. a command in a folder. */
  alwaysLabel: string | null
  answeredBy: string | null
  createdAt: number
  answeredAt: number | null
}

export type ActivityKind = 'task' | 'model' | 'tool' | 'approval' | 'refused' | 'budget' | 'error'

export interface Activity {
  id: string
  taskId: string
  at: number
  kind: ActivityKind
  agent: string
  model: string | null
  tool: string | null
  summary: string
  costUsd: number
  approvedBy: string | null
  /**
   * A small picture of the screen around a click in a desktop app (decisions §89.10). Only
   * its id is here: the picture is kept on this laptop with the task, never sent to a model
   * or anywhere else, and deleted with the task.
   */
  picture?: PictureRef
}

export type ModelFit = 'runs well' | 'runs slowly' | 'too big'

export interface LocalModel {
  id: string
  name: string
  sizeBytes: number
  licence: string
  note: string
  fit: ModelFit
  state: 'not downloaded' | 'downloading' | 'ready'
  downloadedBytes: number
}

export interface CloudModel {
  id: string
  name: string
  /** US dollars per million tokens, from OpenRouter's own list. */
  inputPerMillion: number
  outputPerMillion: number
  contextLength: number
  /** Whether the model takes pictures (OpenRouter's `input_modalities`); unknown when left out. */
  seesPictures?: boolean
}

export interface Estimate {
  free: boolean
  /** Estimated provider cost in US dollars; null when the price is unknown. */
  usd: number | null
  label: string
}

export interface EngineState {
  apiVersion: number
  appVersion: string
  folders: string[]
  defaultModel: string | null
  /** Whether cloud models can be used now. Never a key or token itself. */
  cloudKey: boolean
  /** Whether the engine can reach the internet now (1.22). */
  online: boolean
  /** Where OpenRouter calls go: the user's own key, our credits proxy, a development key, or nowhere. */
  cloudVia: 'own' | 'credits' | 'dev' | null
  /** Which of the user's own API keys are saved (features 2.9, 11.5). Never the keys themselves. */
  ownKeys: Record<KeyProvider, boolean>
  hardware: { ramBytes: number; vramBytes: number; gpu: string | null }
  /** Why local models can't run on this laptop, or null when they can. */
  localProblem: string | null
  /** True while the engine is still finding out whether local models can run. */
  localChecking: boolean
  tasks: Task[]
  /** Each listed task's latest text from you or the agent, for the Chats list (decisions §86.5). */
  lastTexts?: Record<string, string>
  /** What each listed task used (decisions §102.9). */
  usage?: Record<string, TaskUsage>
  /** The user's environments (decisions §102.2). */
  environments?: Environment[]
  approvals: Approval[]
  localModels: LocalModel[]
}

/**
 * What a task's last model call carried besides its messages (decisions §98, the context
 * meter), in characters, measured by the runtime as it sent them. Never sent anywhere.
 */
export interface ContextParts {
  /** The agent's instructions and rules. */
  system: number
  /** What it remembers (memory). */
  memory: number
  /** Saved skills, past tasks and the team it may hand parts to. */
  skills: number
  /** The tools' descriptions. */
  tools: number
  /** When it was measured. */
  at: number
}

/**
 * A compaction of a chat (decisions §107.2): from here on a model is given `summary` in
 * place of every message up to `upToSeq`. The messages themselves are never changed.
 */
export interface Compaction {
  id: string
  taskId: string
  /** The last message the summary stands in for. */
  upToSeq: number
  /** The notes a model wrote on that part. */
  summary: string
  /** The model that wrote them. */
  model: string
  /** By itself, because the chat was getting too long; false: the user asked. */
  auto: boolean
  costUsd: number
  createdAt: number
}

export interface TaskDetail {
  task: Task
  messages: StoredMessage[]
  /** The chat's compactions, oldest first; a model reads from the latest one on (§107.2). */
  compactions?: Compaction[]
  approvals: Approval[]
  activity: Activity[]
  /** Parts handed to other agents (4.6). */
  parts?: Task[]
  /** Briefs and answers between agents in this work (4.7). */
  talk?: AgentMessage[]
}

export type EngineEvent =
  | { type: 'task'; task: Task }
  | { type: 'message'; message: StoredMessage }
  | { type: 'compaction'; compaction: Compaction }
  | { type: 'delta'; taskId: string; text: string }
  | { type: 'approval'; approval: Approval }
  | { type: 'activity'; activity: Activity }
  | { type: 'folders'; folders: string[] }
  | { type: 'environments'; environments: Environment[] }
  | { type: 'localModel'; model: LocalModel }
  | {
      type: 'local'
      hardware: EngineState['hardware']
      localProblem: string | null
      localModels: LocalModel[]
    }
  | { type: 'settings'; defaultModel: string | null }
  /** Memory, skills, past-task records or connectors changed: the window reloads that list. */
  | {
      type: 'changed'
      what:
        | 'memory'
        | 'skills'
        | 'records'
        | 'connectors'
        | 'artifacts'
        | 'reports'
        | 'documents'
        | 'apps'
        | 'sidebar'
        | 'agents'
        | 'automations'
        | 'marketing'
        | 'addons'
    }
  /** The engine went offline or came back online (1.22). */
  | { type: 'online'; online: boolean }
  /** An error was caught (19.2): the window may offer to send a report. */
  | { type: 'error'; errorId: string; source: string }
  /** An agent made or changed an artifact: the window opens it beside the chat. */
  | { type: 'artifact'; artifact: Artifact }

/** Error codes the local API answers with. Never stack traces. */
export type ApiErrorCode =
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN_ORIGIN'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'BAD_REQUEST'
  | 'CONFLICT'
  | 'LOCKED'
  | 'INTERNAL'

export const LOCAL_MODEL_PREFIX = 'local:'
export const CLOUD_MODEL_PREFIX = 'openrouter:'

/** Model providers the user can add their own API key for (features 2.9, 11.5). */
export const MODEL_KEY_PROVIDERS = ['openrouter', 'anthropic', 'openai', 'google'] as const
/** Search providers the user can add their own key for (feature 16.3, decisions §44). */
export const SEARCH_KEY_PROVIDERS = ['exa', 'tavily', 'brave'] as const
export type SearchKeyProvider = (typeof SEARCH_KEY_PROVIDERS)[number]
/** Hosting for publishing apps (6.15, decisions §56.18): the user's own account. */
export const HOSTING_KEY_PROVIDERS = ['cloudflare'] as const
/** Site checks (decisions §60): the user's own free Google API key for PageSpeed Insights. */
export const SITE_KEY_PROVIDERS = ['pagespeed'] as const
/** Email providers for newsletters (15.5, decisions §63): the user's own account. */
export const MAIL_KEY_PROVIDERS = ['brevo', 'postmark'] as const
export const KEY_PROVIDERS = [
  ...MODEL_KEY_PROVIDERS,
  ...SEARCH_KEY_PROVIDERS,
  ...HOSTING_KEY_PROVIDERS,
  ...SITE_KEY_PROVIDERS,
  ...MAIL_KEY_PROVIDERS
] as const
export type KeyProvider = (typeof KEY_PROVIDERS)[number]

/** Model ids for the user's own keys: `anthropic:claude-…`, `openai:…`, `google:gemini-…`. */
export const OWN_KEY_PREFIXES = {
  anthropic: 'anthropic:',
  openai: 'openai:',
  google: 'google:'
} as const
export type DirectProvider = keyof typeof OWN_KEY_PREFIXES

/** A model reachable with one of the user's own keys. Billed by the provider, not in credits. */
export interface OwnKeyModel {
  /** Our id, with the provider prefix. */
  id: string
  name: string
  provider: DirectProvider
}

/** A memory (features 3.2-3.4). Scope `shared` or `agent:<name>`. */
export type MemoryKind = 'fact' | 'preference' | 'profile' | 'note'

export interface Memory {
  id: string
  scope: string
  kind: MemoryKind
  text: string
  /** Who wrote it: "you", or an agent and the task it came from. */
  source: string
  taskId: string | null
  createdAt: number
  updatedAt: number
  /** A newer preference about the same thing replaced it (decisions §100.3); kept until cleared. */
  replacedBy?: string | null
}

/** A learned skill (feature 3.5): a Markdown file the user can read and edit. */
export interface Skill {
  name: string
  description: string
  source: string
  body: string
  updatedAt: number
}

/** What an agent may use, in groups of tools (4.1, decisions §59). */
export type ToolGroup =
  | 'files'
  | 'shell'
  | 'web'
  | 'browser'
  | 'computer'
  | 'documents'
  | 'artifacts'
  | 'code'
  | 'apps'
  | 'servers'
  | 'memory'
  | 'speech'
  | 'media'
  | 'sites'
  | 'automation'
  | 'marketing'
  | 'security'
  | 'security_active'
  | 'connectors'
  | 'addons'

/** What a task may do in a desktop app (decisions §89.4). */
export type ComputerAppLevel = 'full' | 'click' | 'view' | 'never'

/** One app the user chose in Settings → Computer use: the program and who signed it then. */
export interface ComputerAppChoice {
  path: string
  /** The signer then, or '' for a program that isn't signed. */
  signer: string
  /** What it called itself then, for the list in Settings. */
  name: string
}

/** The user's own changes to computer use, made only in Settings on the laptop (decisions §89.4). */
export interface ComputerUseSettings {
  /** View-only apps the user raised to full. */
  raised: ComputerAppChoice[]
  /** Apps the user never wants used. */
  never: ComputerAppChoice[]
  /** What one computer-use task may spend before it stops and asks, in US dollars (§89.8). */
  taskLimitUsd: number
  /**
   * The model for a computer-use task (§89.7): null for the default, `COMPUTER_MODEL_OF_TASK`
   * to keep the model the task started with, or the id of the model the user picked.
   */
  model: string | null
  /**
   * How a task's model acts in desktop apps (decisions §90.6). `lines`: short lines that
   * run as it writes them. `tools`: tool calls only, as before. `auto`: lines, except for
   * Claude on the user's own Anthropic key, which keeps Claude's computer toolset.
   */
  lines: ComputerLines
  /**
   * "Go on after I say yes" (decisions §90.13), off by default: after a card answered yes,
   * the rest of the reply's lines run instead of stopping for a new look. Each line still
   * goes through the permission layer, and each further final step still asks.
   */
  goOn: boolean
  /**
   * The small model's quick checks (decisions §90.9). `auto`: Claude Haiku 5.5 on the
   * user's Anthropic key, otherwise a cheap model through credits when the task runs on
   * credits, otherwise none. `off`: none. It only ever adds a stop, a question or a new look.
   */
  checks: ComputerChecks
  /**
   * Titan on the screen (decisions §92.3, §92.4): the companion and the drawings, on a
   * see-through overlay that takes no click and no key. `tasks`: while a task uses desktop
   * apps. `always`: also when none does, out of the way. `off`: nothing is drawn; the bar
   * with Stop, and Esc twice, stay.
   */
  overlay: ComputerOverlayMode
  /**
   * Pointer tolerance (decisions §100.12): `standard`, any move of the user's own pointer
   * pauses a task; `assistive`, for a head pointer, eye tracker or gamepad, small drift
   * doesn't, while a deliberate move, a click or a key still does.
   */
  pointer: ComputerPointer
}

export type ComputerOverlayMode = 'tasks' | 'always' | 'off'
export type ComputerPointer = 'standard' | 'assistive'

/** The six clocks of the timing log (decisions §100.9), in milliseconds. */
export type ComputerClock = 'picture' | 'sending' | 'firstWord' | 'running' | 'app' | 'nextPicture'

/**
 * One action's times in the timing log (decisions §100.9): times and the command's name
 * only, never a picture, typed text or a window's title. A clock that couldn't be read is null.
 */
export interface ComputerTiming {
  taskId: string
  /** When the action was done, on this laptop's clock. */
  at: number
  /** The model turn, counted from 1 in its task, and the action's place in it. */
  turn: number
  n: number
  /** The command's name only: `click`, `type`, `key`… */
  command: string
  ms: Record<ComputerClock, number | null>
}

export type ComputerLines = 'auto' | 'lines' | 'tools'
export type ComputerChecks = 'auto' | 'off'

/** In `ComputerUseSettings.model`: always the model the task itself was started with. */
export const COMPUTER_MODEL_OF_TASK = 'task'

/** An open app as Settings → Computer use shows it. */
export interface ComputerAppView {
  path: string
  name: string
  signer: string
  /** What our own list says, before the user's changes. */
  builtIn: ComputerAppLevel
  level: ComputerAppLevel
  /** The warning shown before a view-only app is raised; null when it can't be raised. */
  raiseWarning: string | null
  /** Titan117 itself: never, and not offered. */
  own: boolean
}

export interface ComputerSettingsState {
  /** Why desktop apps can't be read on this laptop, or null. */
  problem: string | null
  settings: ComputerUseSettings
  /** The apps that are open now; empty when there is a problem. */
  apps: ComputerAppView[]
  /** Raised apps whose program has changed since: the raise is off. */
  stale: string[]
  /**
   * The model a computer-use task uses when the user picked none (§89.7): Claude Sonnet 5.5
   * with the user's own Anthropic key, null without one (the task's own model is kept).
   */
  defaultModel: { id: string; name: string } | null
}

export const TOOL_GROUPS: { id: ToolGroup; label: string }[] = [
  { id: 'files', label: 'Files in the allowed folders' },
  { id: 'shell', label: 'Commands and scripts' },
  { id: 'web', label: 'Web search and pages' },
  { id: 'browser', label: 'The browser' },
  { id: 'computer', label: 'Your desktop apps (computer use)' },
  { id: 'documents', label: 'Your documents' },
  { id: 'artifacts', label: 'Artifacts (reports, tables, slides)' },
  { id: 'code', label: 'Code and git' },
  { id: 'apps', label: 'The app builder and sidebar apps' },
  { id: 'servers', label: 'Your servers' },
  { id: 'memory', label: 'Memory, skills and past tasks' },
  { id: 'speech', label: 'Speech' },
  { id: 'media', label: 'Images and video (cost credits)' },
  { id: 'sites', label: 'Site checks (QA and SEO)' },
  { id: 'automation', label: 'Schedules, web watches and recordings' },
  { id: 'marketing', label: 'Brand kit, posts and promo videos' },
  { id: 'security', label: 'Security testing (defensive: scan, recon, report)' },
  { id: 'security_active', label: 'Active security testing (offensive, owned targets only)' },
  { id: 'connectors', label: 'Your connectors' },
  { id: 'addons', label: 'Add-on tools (installed or made by Titan)' }
]

/** An agent (4.1): a Markdown file with a short header, or one of ours built in (4.2). */
export interface AgentDef {
  /** The file name: the name in small letters, with dashes. */
  id: string
  /** Unique; also the agent's memory scope, so it never changes (clone to rename). */
  name: string
  /** One line: what it does. */
  role: string
  /** The sidebar group it appears under; empty for none. */
  team: string
  color: string
  /** Its own model, or null for the one chosen in the window. */
  model: string | null
  /** A cheaper model for the steps after the plan (smart routing, 2.4). */
  fastModel: string | null
  tools: ToolGroup[]
  /** "shared": shared memory and its own; "own": its own only. */
  memory: 'shared' | 'own'
  /** May hand parts of a task to other agents (4.6). */
  manager: boolean
  /** Tools that ask every time for this agent, even ones that normally run at once. */
  alwaysAsk: string[]
  /** Skills offered to it first. */
  skills: string[]
  instructions: string
  builtIn: boolean
  /** Who wrote it: Titan117, you, or Titan in a task. */
  source: string
  updatedAt: number
}

/**
 * One message between agents in a piece of work (4.7): a brief, an answer, or a post on
 * the task's board (decisions §109, batch 5).
 */
export interface AgentMessage {
  id: string
  /** The task the work started in. */
  rootTaskId: string
  /** The part's own task. */
  taskId: string
  from: string
  to: string
  kind: 'brief' | 'answer' | 'post'
  text: string
  at: number
}

/** How a past task was solved (feature 3.13). */
export interface TaskRecord {
  id: string
  taskId: string
  agent: string
  goal: string
  outcome: string
  steps: string
  failed: string
  worked: string
  places: string
  createdAt: number
}

/** An MCP connector the user added (feature 3.6). Its secrets stay in the keychain. */
export interface Connector {
  id: string
  name: string
  /** A program, an MCP server's address, the user's mailbox or a calendar (decisions §76). */
  kind: 'stdio' | 'http' | 'mail' | 'calendar'
  command: string | null
  args: string[]
  url: string | null
  enabled: boolean
  /** The names of the secrets it uses (never the values). */
  secretNames: string[]
  /** Signed in through the service's own page. */
  signedIn: boolean
  status: 'off' | 'connecting' | 'signin' | 'ready' | 'error'
  error: string | null
  tools: { name: string; description: string; risk: Risk }[]
  createdAt: number
}

/** Where web searches come from (features 16.2, 16.3; decisions §44). */
export type SearchSource = 'auto' | 'credits' | SearchKeyProvider

export interface SiteLists {
  /** Search and read only these sites (empty: any site). */
  only: string[]
  /** Never search or read these. */
  blocked: string[]
}

export interface SearchSettings {
  source: SearchSource
  /** Two-letter country code, e.g. "RO"; empty for none. */
  country: string
  /** Two-letter language code, e.g. "ro"; empty for none. */
  language: string
  /** Trusted and blocked sites per agent (feature 16.9). */
  sites: Record<string, SiteLists>
}

export interface SearchResult {
  title: string
  url: string
  snippet: string
  published?: string
}

/** Artifact types (features 17.2-17.7, decisions §44). */
export const ARTIFACT_KINDS = [
  'document',
  'page',
  'spreadsheet',
  'chart',
  'diagram',
  'slides'
] as const
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number]

export interface Artifact {
  id: string
  taskId: string | null
  kind: ArtifactKind
  title: string
  /** The current version's number (1, 2, ...). */
  version: number
  /** The public link when shared (feature 17.13), or null. */
  shareUrl: string | null
  /** Who made the first version ("you", or an agent's name); in lists only (decisions §86.8). */
  madeBy?: string
  createdAt: number
  updatedAt: number
}

export interface ArtifactVersion {
  artifactId: string
  version: number
  /** Markdown, HTML, JSON (spreadsheet, chart) or Mermaid, by kind. */
  content: string
  /** Who made this version: "you", or an agent. */
  author: string
  note: string
  createdAt: number
}

export interface ArtifactDetail {
  artifact: Artifact
  current: ArtifactVersion
  versions: Omit<ArtifactVersion, 'content'>[]
}

/** Error reports (features 19.1-19.11, decisions §22, §45). */
export type ReportMode = 'ask' | 'auto' | 'never'

export interface ErrorReport {
  id: string
  appVersion: string
  os: string
  feature: string
  message: string
  stack: string
  logLines: string[]
  note: string
}

export interface QueuedReport {
  id: string
  status: 'draft' | 'queued' | 'sent'
  report: ErrorReport
  ref: string | null
  /** Set when a release fixed it (19.5): "Fixed in 1.4". */
  fixedIn: string | null
  problem: string | null
  createdAt: number
  sentAt: number | null
}

export interface CaughtError {
  id: string
  at: number
  source: string
  message: string
}

/** Setup and health (features 1.4, 1.12, 1.13, 1.20, 1.21). */
export type SetupInterest = 'everyday' | 'documents' | 'research' | 'apps' | 'marketing'

export interface SetupCheck {
  id: string
  area: string
  title: string
  status: 'ready' | 'missing' | 'problem' | 'suggested'
  detail: string
  /** How to fix it: open a view, the folder dialog, the account, a web page, or a report. */
  fix: {
    kind: 'view' | 'folder' | 'account' | 'link' | 'report'
    target?: string
    label: string
  } | null
}

export interface SetupComponent {
  id: string
  name: string
  bytes: number
}

export interface SetupState {
  /** The first-launch wizard has been finished or skipped. */
  done: boolean
  interests: SetupInterest[]
  hardware: {
    os: string
    cpu: string
    cores: number
    ramBytes: number
    vramBytes: number
    gpu: string | null
    diskFreeBytes: number | null
    diskTotalBytes: number | null
  }
  checks: SetupCheck[]
  components: SetupComponent[]
  /** When the health check last ran, or null. */
  checkedAt: number | null
  /** Desktop notifications on (1.9). */
  notifications?: boolean
  /** Cost limits the user sets, and what today cost so far (decisions §72). */
  limits?: CostLimits
  creditsToday?: number
  takeover?: TakeoverMode
  /** When the computer is kept awake (1.5, decisions §72). */
  awake?: AwakeMode
  /** The user's own rules (decisions §77). */
  rules?: Rules
}

/** A rule: off, ask when it applies, or refuse a clear break (decisions §77). */
export type RuleMode = 'off' | 'ask' | 'never'

/** The user's own rules, set only in the window (decisions §77). */
export interface Rules {
  /** Who may be written to: mails, invites, messages, newsletters. */
  people: { mode: RuleMode; allowed: string[] }
  /** Payments, orders, refunds and invoices over an amount. */
  money: { mode: RuleMode; limit: number | null; currency: string }
}

/** Credits for one US dollar of provider cost: cost plus 50%, one credit per cent (decisions §71). */
export const CREDITS_PER_USD = 150

/** When a free action fails (decisions §73): AI carries on within its limit, asks first, or never. */
export type TakeoverMode = 'auto' | 'ask' | 'never'
/** The "model" of a task that ran without AI. */
export const FREE_MODEL = 'none'

/** Cost limits in credits; null leaves ours (a task) or none (a day). */
export interface CostLimits {
  task: number | null
  scheduled: number | null
  /** AI carrying on after a free action failed (decisions §73). */
  takeover: number | null
  /** Everything on this laptop in one day. */
  day: number | null
}

/** A document folder (features 7.1, 7.7, 7.8; decisions §51): an allowed folder the folder agent reads. */
export interface DocFolder {
  path: string
  /** Read into the index, and watched for changes. */
  indexed: boolean
  /** Agents may read it but never change it (on by default). */
  readOnly: boolean
  /** What's inside may reach local models only. */
  localOnly: boolean
}

export interface DocFolderStatus extends DocFolder {
  files: number
  ok: number
  problems: number
  /** Pages with no readable text, even after OCR (blank pages, faint scans). */
  scannedPages: number
  passages: number
  /** Passages that can also be found by meaning. */
  withMeaning: number
  progress: { done: number; total: number } | null
  errors: { path: string; error: string }[]
}

/**
 * A file the folder agent has read, for the Library's Recent list (decisions §86.8):
 * newest change first. Only files read without a problem, in folders that are on.
 */
export interface DocRecent {
  path: string
  /** The path inside its folder, e.g. "Contracts/Lease 2025.pdf". */
  file: string
  folder: string
  /** The document's own title, when it has one. */
  title: string
  pages: number
  /** When the file last changed on disk. */
  modifiedAt: number
}

/** A passage the folder agent found, with what a citation needs. */
export interface DocHit {
  path: string
  /** The path inside its folder, e.g. "Contracts/Lease 2025.pdf". */
  file: string
  folder: string
  page: number
  /** "page 3", "slide 2", "sheet \"Totals\"", "section \"Prices\"". */
  label: string
  text: string
  score: number
}

/**
 * Learned tasks (decisions §74): how a recipe was made. `recording`: a finished computer-use
 * task turned into a desktop recording (decisions §101.4), which the recipe replays.
 */
export type RecipeWay = 'steps' | 'ai' | 'small' | 'recording'

/**
 * The control a desktop step used (decisions §101.2): the app, and the control's id, name and
 * kind, as a recording finds it again (§89.9). Never its value.
 */
export interface StepControl {
  app: { path: string; name: string }
  id?: string
  name?: string
  kind: string
  index?: number
  window?: string
}

/** One step of a finished task, as its record keeps it (decisions §101.2). */
export interface RecordedStep {
  tool: string
  input: Record<string, unknown>
  control?: StepControl
}

/** What the Learning screen shows of the step records (decisions §101.2). */
export interface StepRecordsView {
  /** How many finished tasks have their steps kept. */
  count: number
  /** How many are older than 30 days and wait for the user's answer. */
  older: number
  days: number
  /** Finished tasks that couldn't be learned, each with its one line. */
  notLearned: { taskId: string; request: string; reason: string; at: number }[]
}

/** What one learned task saved, counted on this laptop only (decisions §101.8). */
export interface RecipeSaving {
  recipeId: string
  /** What the first run with AI cost, and how long it took (null: not measured). */
  firstCostUsd: number
  firstMs: number | null
  runs: number
  /** Runs that ended by themselves, passed their check and weren't called wrong. */
  right: number
  /** What repairs and AI steps cost since. */
  sinceCostUsd: number
  savedUsd: number
  /** Only from measured times: the AI run's time minus each right replay's. */
  savedMs: number
}

export interface Savings {
  recipes: RecipeSaving[]
  /** This calendar month, from right runs only. */
  month: { savedUsd: number; savedMs: number; right: number }
  /** "Saved $41 and 6 hours this month", or null when nothing was measured yet. */
  line: string | null
}

export interface RecipeInput {
  name: string
  label: string
  default: string
}

export interface RecipeTest {
  value: string
  is: 'empty' | 'notEmpty' | 'contains' | 'equals'
  text?: string
}

export interface RecipeStep {
  tool: string
  input: Record<string, unknown>
  label?: string
  /** Once for each of a kept list, as {{item}}. */
  each?: string
  when?: RecipeTest
  save?: { as: string; kind: 'text' | 'lines' }
}

export interface Recipe {
  id: string
  name: string
  /** A sentence that runs it, with {input} for a value; empty for none. */
  phrase: string
  way: RecipeWay
  state: 'draft' | 'ready' | 'paused'
  takeover: TakeoverMode
  inputs: RecipeInput[]
  steps: RecipeStep[]
  checks: RecipeTest[]
  answer: string | null
  /** The one step that uses AI, at the end. */
  finish: { instruction: string; model: string | null } | null
  stepsText: string[]
  fromTask: string | null
  /** What AI cost for the task it was learned from, and what learning it cost. */
  aiCostUsd: number
  learnCostUsd: number
  createdAt: number
  /** Learned by itself when the task finished (decisions §101.3), not by the user's choice. */
  auto?: boolean
  /** The desktop recording it replays, when it came from a computer-use task (§101.4). */
  recording?: string
}

export interface RecipeRun {
  recipeId: string
  taskId: string
  result: 'running' | 'ok' | 'failed' | 'rescued' | 'refused'
  verdict: 'right' | 'wrong' | null
  at: number
  /** How long the run took, once it ended. */
  ms?: number | null
}

/** A request the user keeps making. */
export interface Repeat {
  taskId: string
  text: string
  count: number
  costUsd: number
}

/** What the window offers on a task. */
export interface TaskLearning {
  canLearn: boolean
  learned: Recipe | null
  run: (RecipeRun & { recipe: Recipe }) | null
  repeat: Repeat | null
  /**
   * The task's last line (decisions §101.3, §101.8): "Learned. Next time this is free.", why
   * it couldn't be learned, or after a run "Free this time. $0.06 the first time."
   */
  line?: string | null
}

/** One way to learn, as measured on this laptop. */
export interface TrialRow {
  way: RecipeWay
  recipes: number
  runs: number
  right: number
  wrong: number
  failed: number
  rescued: number
  refused: number
  costUsd: number
  aiCostUsd: number
  learnCostUsd: number
}
