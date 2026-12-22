// What the window knows, kept in step with the engine's events.
import type {
  Activity,
  Approval,
  CloudModel,
  OwnKeyModel,
  EngineEvent,
  EngineState,
  LocalModel,
  StoredMessage,
  Task,
  TaskDetail,
  TaskUsage
} from '../../shared/protocol'

export type View =
  | { kind: 'start' }
  | { kind: 'task'; id: string }
  | { kind: 'approvals' }
  | { kind: 'models' }
  | { kind: 'memory' }
  /** Learning (decisions §100.1): what Titan knows, app notes, learned tasks, skills, past tasks. */
  | { kind: 'learning'; tab?: import('./learning-lib').LearningTab }
  /** The skill library (decisions §81): revisions, pins and Try. */
  | { kind: 'skills' }
  | { kind: 'connectors' }
  | { kind: 'addons' }
  | { kind: 'artifacts' }
  | { kind: 'search' }
  | { kind: 'setup' }
  /** Folder reading: which allowed folders the folder agent reads (7.1, 7.7, 7.8). */
  | { kind: 'documents' }
  /**
   * The Library (decisions §86.8): Documents (in one folder, when chosen), Made
   * by agents (by one agent, when chosen) or Skills.
   */
  | {
      kind: 'library'
      tab?: 'documents' | 'made' | 'skills'
      folder?: string
      agent?: string
    }
  | { kind: 'code' }
  /** Apps; with a starter, the new-app form opens with it (the marketplace's App templates). */
  | { kind: 'apps'; starter?: string }
  /** Our own marketplace (decisions §86.9), on one of its four shelves. */
  | { kind: 'marketplace'; shelf?: 'agents' | 'skills' | 'connectors' | 'templates' }
  /** The team (4.2-4.4) and comparing models (2.8). */
  | { kind: 'agents' }
  | { kind: 'compare' }
  /** Schedules and web watches on a calendar (phase 13, decisions §86.6). */
  | { kind: 'automations' }
  /**
   * Recordings (decisions §86.7): one open by its name, the page to record a new
   * one, or the saved logins recordings use (with a site to add and its profile, when given).
   */
  | {
      kind: 'recordings'
      name?: string
      page?: 'record' | 'logins'
      site?: string
      profile?: string
    }
  | { kind: 'remote' }
  /** Teams (phase 17, decisions §68): joining a team's key and what it shares. */
  | { kind: 'team' }
  /**
   * The brand kit, the content calendar and promo videos (phase 14); with a
   * saved video's id, its timeline editor (15.15).
   */
  | { kind: 'marketing'; video?: string }
  /** A sidebar app (6.2), by its id. */
  | { kind: 'sidebar-app'; id: string }
  /** Layout v3 (decisions §86.10): Settings as a full screen, on one of its own pages. */
  | { kind: 'settings'; page?: SettingsPage }
  | { kind: 'keys' }

/** Settings pages that are new in layout v3; the others are existing screens (frame-lib.ts). */
export type SettingsPage =
  | 'general'
  | 'appearance'
  | 'avatars'
  | 'sound'
  /** Talking to Titan (decisions §100.8): the language you speak and reading answers aloud. */
  | 'voice'
  | 'keyboard'
  | 'profile'
  | 'plan'
  | 'screen'
  | 'profiles'
  | 'computer'
  | 'protections'
  | 'updates'

/** What the right panel shows: the task's details, the open artifact, or a file the task made. */
export type RightTab = 'task' | 'artifact' | `file:${string}`

export interface AppState {
  status: 'connecting' | 'ready' | 'lost'
  engine: EngineState | null
  cloud: CloudModel[]
  /** Models reachable with the user's own API keys. */
  own: OwnKeyModel[]
  tasks: Task[]
  /** Each task's latest text from you or the agent, for the Chats list's last line (§86.5). */
  lastTexts: Record<string, string>
  /** What each chat used, for the Chats list (decisions §102.9): kept in step as it works. */
  usage: Record<string, TaskUsage>
  approvals: Approval[]
  details: Record<string, TaskDetail>
  /** Text streaming in for a task's current step. */
  streaming: Record<string, string>
  view: View
  /** Views left with Back, and the ones Back left (for Forward). */
  back: View[]
  forward: View[]
  /** The right panel (task details, artifacts, files made), opened and closed like a drawer. */
  showDetails: boolean
  rightTab: RightTab
  showSidebar: boolean
  model: string | null
  problem: string | null
  /** Bumped when memory, skills, past tasks or connectors change: their views reload. */
  changed: Record<string, number>
  /** The artifact open beside the chat (17.1), and whether it fills the window. */
  artifact: string | null
  artifactFull: boolean
  /** The last caught error, for "Something went wrong" (19.2). */
  lastError: { errorId: string; source: string } | null
  /** The report dialog, when open. */
  report: { errorRef?: string; feature?: string } | null
}

export const initialState: AppState = {
  status: 'connecting',
  engine: null,
  cloud: [],
  own: [],
  tasks: [],
  lastTexts: {},
  usage: {},
  approvals: [],
  details: {},
  streaming: {},
  view: { kind: 'start' },
  back: [],
  forward: [],
  showDetails: true,
  rightTab: 'task',
  showSidebar: true,
  model: null,
  problem: null,
  changed: {},
  artifact: null,
  artifactFull: false,
  lastError: null,
  report: null
}

export type Action =
  | { type: 'loaded'; engine: EngineState }
  | { type: 'cloud'; models: CloudModel[]; own: OwnKeyModel[] }
  | { type: 'detail'; detail: TaskDetail }
  | { type: 'event'; event: EngineEvent }
  | { type: 'view'; view: View }
  | { type: 'toggleDetails' }
  | { type: 'toggleSidebar' }
  | { type: 'back' }
  | { type: 'forward' }
  | { type: 'tab'; tab: RightTab }
  | { type: 'model'; model: string | null }
  | { type: 'lost' }
  | { type: 'problem'; message: string | null }
  | { type: 'artifact'; id: string | null }
  | { type: 'artifactFull' }
  | { type: 'report'; report: AppState['report'] }
  | { type: 'dismissError' }

function upsert<T extends { id: string }>(list: T[], item: T, front = false): T[] {
  const index = list.findIndex((x) => x.id === item.id)
  if (index < 0) return front ? [item, ...list] : [...list, item]
  const next = list.slice()
  next[index] = item
  return next
}

function withDetail(
  state: AppState,
  taskId: string,
  change: (detail: TaskDetail) => TaskDetail
): AppState {
  const detail = state.details[taskId]
  return detail ? { ...state, details: { ...state.details, [taskId]: change(detail) } } : state
}

function onEvent(state: AppState, event: EngineEvent): AppState {
  switch (event.type) {
    case 'task': {
      const tasks = upsert(state.tasks, event.task, true).sort((a, b) => b.updatedAt - a.updatedAt)
      return withDetail({ ...state, tasks }, event.task.id, (d) => ({ ...d, task: event.task }))
    }
    case 'message': {
      const { taskId } = event.message
      const streaming = { ...state.streaming }
      if (event.message.message.role === 'assistant') delete streaming[taskId]
      const { message } = event.message
      const lastTexts =
        message.role !== 'tool' && message.text.trim()
          ? { ...state.lastTexts, [taskId]: message.text.slice(0, 400) }
          : state.lastTexts
      // The chat's size grows with each message, as the engine counts it (its stored form).
      const used = state.usage[taskId] ?? { chars: 0, agents: [] }
      const usage = {
        ...state.usage,
        [taskId]: { ...used, chars: used.chars + JSON.stringify(message).length }
      }
      return withDetail({ ...state, streaming, lastTexts, usage }, taskId, (d) => ({
        ...d,
        messages: upsert<StoredMessage>(d.messages, event.message)
      }))
    }
    // The chat was compacted (decisions §107.2): its messages stay; the meter and the line
    // in the chat read from this.
    case 'compaction':
      return withDetail(state, event.compaction.taskId, (d) => ({
        ...d,
        compactions: upsert(d.compactions ?? [], event.compaction)
      }))
    case 'delta':
      return {
        ...state,
        streaming: {
          ...state.streaming,
          [event.taskId]: (state.streaming[event.taskId] ?? '') + event.text
        }
      }
    case 'approval': {
      const approvals =
        event.approval.status === 'pending'
          ? upsert(state.approvals, event.approval)
          : state.approvals.filter((a) => a.id !== event.approval.id)
      return withDetail({ ...state, approvals }, event.approval.taskId, (d) => ({
        ...d,
        approvals: upsert<Approval>(d.approvals, event.approval)
      }))
    }
    case 'activity': {
      // Who worked in a chat: an agent's first step adds it; a part counts for its chat.
      const { taskId: at, agent } = event.activity
      const chat = state.tasks.find((t) => t.id === at)?.parentId ?? at
      const used = state.usage[chat] ?? { chars: 0, agents: [] }
      const usage =
        agent && !used.agents.includes(agent)
          ? { ...state.usage, [chat]: { ...used, agents: [...used.agents, agent] } }
          : state.usage
      return withDetail({ ...state, usage }, event.activity.taskId, (d) => ({
        ...d,
        activity: upsert<Activity>(d.activity, event.activity)
      }))
    }
    case 'folders':
      return state.engine
        ? { ...state, engine: { ...state.engine, folders: event.folders } }
        : state
    case 'environments':
      return state.engine
        ? { ...state, engine: { ...state.engine, environments: event.environments } }
        : state
    case 'localModel':
      return state.engine
        ? {
            ...state,
            engine: {
              ...state.engine,
              localModels: upsert<LocalModel>(state.engine.localModels, event.model)
            }
          }
        : state
    case 'settings':
      return state.engine
        ? {
            ...state,
            model: event.defaultModel ?? state.model,
            engine: { ...state.engine, defaultModel: event.defaultModel }
          }
        : state
    case 'local':
      return state.engine
        ? {
            ...state,
            engine: {
              ...state.engine,
              hardware: event.hardware,
              localProblem: event.localProblem,
              localModels: event.localModels,
              localChecking: false
            }
          }
        : state
    case 'online':
      return state.engine ? { ...state, engine: { ...state.engine, online: event.online } } : state
    case 'error':
      return { ...state, lastError: { errorId: event.errorId, source: event.source } }
    case 'artifact':
      // What an agent makes opens beside the chat (17.1).
      return { ...state, artifact: event.artifact.id, rightTab: 'artifact', showDetails: true }
    case 'changed':
      return {
        ...state,
        changed: { ...state.changed, [event.what]: (state.changed[event.what] ?? 0) + 1 }
      }
  }
}

const HISTORY = 50

function sameView(a: View, b: View): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'loaded':
      return {
        ...state,
        status: 'ready',
        engine: action.engine,
        tasks: action.engine.tasks,
        lastTexts: action.engine.lastTexts ?? {},
        usage: action.engine.usage ?? {},
        approvals: action.engine.approvals,
        model: state.model ?? action.engine.defaultModel
      }
    case 'cloud':
      return { ...state, cloud: action.models, own: action.own }
    case 'detail':
      return { ...state, details: { ...state.details, [action.detail.task.id]: action.detail } }
    case 'event':
      return onEvent(state, action.event)
    case 'view':
      if (sameView(action.view, state.view)) return { ...state, problem: null }
      return {
        ...state,
        view: action.view,
        back: [...state.back, state.view].slice(-HISTORY),
        forward: [],
        problem: null,
        // Another task's files aren't this one's.
        rightTab:
          action.view.kind === 'task' && state.rightTab.startsWith('file:')
            ? 'task'
            : state.rightTab
      }
    case 'back': {
      const to = state.back[state.back.length - 1]
      if (!to) return state
      return {
        ...state,
        view: to,
        back: state.back.slice(0, -1),
        forward: [state.view, ...state.forward].slice(0, HISTORY),
        problem: null
      }
    }
    case 'forward': {
      const to = state.forward[0]
      if (!to) return state
      return {
        ...state,
        view: to,
        back: [...state.back, state.view].slice(-HISTORY),
        forward: state.forward.slice(1),
        problem: null
      }
    }
    case 'toggleDetails':
      return { ...state, showDetails: !state.showDetails }
    case 'toggleSidebar':
      return { ...state, showSidebar: !state.showSidebar }
    case 'tab':
      return { ...state, rightTab: action.tab, showDetails: true }
    case 'model':
      return { ...state, model: action.model }
    case 'lost':
      return { ...state, status: 'lost' }
    case 'problem':
      return { ...state, problem: action.message }
    case 'artifact':
      return {
        ...state,
        artifact: action.id,
        artifactFull: action.id ? state.artifactFull : false,
        rightTab: action.id ? 'artifact' : state.rightTab === 'artifact' ? 'task' : state.rightTab,
        showDetails: action.id ? true : state.showDetails
      }
    case 'artifactFull':
      return { ...state, artifactFull: !state.artifactFull }
    case 'report':
      return { ...state, report: action.report, lastError: action.report ? null : state.lastError }
    case 'dismissError':
      return { ...state, lastError: null }
  }
}
