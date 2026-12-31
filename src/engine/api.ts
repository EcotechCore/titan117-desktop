/**
 * The local API's routes (architecture §3). The server in lib/server.ts has
 * already checked the token and the origin before anything reaches here.
 * Errors are codes, never stack traces.
 *
 * There is deliberately no route that changes the allowed folders: those
 * change only through the folder dialog the main process shows.
 */
import {
  CLOUD_MODEL_PREFIX,
  LOCAL_API_VERSION,
  LOCAL_MODEL_PREFIX,
  type ApiErrorCode,
  type ApprovalAnswer,
  type Connector,
  type EngineState,
  type TaskDetail,
  type KeyProvider,
  OWN_KEY_PREFIXES
} from '../shared/protocol'
import type { CostLimits } from '../shared/protocol'
import { isAwakeMode, type AwakeMode } from '../shared/awake'
import { checkLimits, LimitError } from './lib/limits'
import { checkRules, RuleError } from './lib/rules'
import type { FreeMatch } from './actions'
import type { LearnService } from './learn/service'
import { RecipeError } from './learn/recipe'
import type { Memory, TakeoverMode, Task } from '../shared/protocol'
import type { LocalModels } from './lib/llama'
import type { Logger } from './lib/log'
import type { DataRecovery } from './lib/db'
import { ModelError } from './models/types'
import { ConnectorError } from './lib/mcp'
import { AddonError } from './lib/addons/store'
import { SourceError } from './lib/addons/source'
import { SandboxError } from './lib/addons/sandbox'
import { SkillError, skillLibraryRoute } from './lib/skills'
import { AvatarError, avatarRoute, type AvatarStore } from './lib/avatars'
import { parsePictures, PictureError, type Picture } from './lib/pictures'
import { AgentError, checkAgent, parseAgent, TITAN, type AgentStore } from './lib/agents'
import { CompareError, type CompareResult } from './compare'
import { TOOL_GROUPS } from '../shared/protocol'
import { MemoryError } from './memory'
import { AppNoteError, type AppNoteStore } from './app-notes'
import {
  PREFERENCE_QUESTION,
  preferenceTopic,
  readPreferenceAnswer,
  statedPreference
} from './learn/preference'
import { learnedLately, type LearnedThing } from './learn/lately'
import { spokenLanguage } from '../shared/languages'
import { ApprovalError, type PermissionLayer } from './permissions'
import type { Router } from './router'
import { forModel, RuntimeError, systemPrompt, type Runtime } from './runtime'
import type { Store, SyncedTask } from './store'
import type { ConnectorHub } from './lib/mcp'
import type { SkillStore } from './lib/skills'
import type { SpeechEngine } from './lib/speech'
import type { MemoryStore } from './memory'
import type { RecordStore } from './records'
import type { CallOutcome } from './permissions'
import { ArtifactError, type ArtifactStore } from './artifacts'
import { cleanPins, type RailPins } from '../shared/rail-pins'
import { convert, ConvertError, FORMATS, zipArtifacts, type ExportFormat } from './lib/convert'
import { SearchError, DEFAULT_SEARCH_SETTINGS, siteOf } from './lib/search'
import { ShareError, type ShareService } from './lib/share'
import { ReportError, type ReportService } from './lib/reports'
import { AppError } from './lib/apps/service'
import { TeamShareError } from './lib/apps/team-share'
import { DataError } from './lib/apps/data'
import { NodeDownloadError } from './lib/apps/node'
import { AndroidError } from './lib/apps/android'
import { GitError } from './lib/git'
import { PermissionError } from './lib/folders'
import { checkChange, ComputerSettingsError } from './lib/computer/settings'
import { checkProtections, type Protections } from '../shared/protections'
import { GUIDE_LAPTOP_ONLY, isGuideAsk } from './lib/computer/guide'
import { AutomationError } from './lib/automation/schedule'
import { MarketingError } from './lib/marketing/brand'
import type { SetupInterest, SetupState } from '../shared/protocol'
import { SEARCH_KEY_PROVIDERS, type SearchSettings } from '../shared/protocol'
import { isEffort, type Effort, type Environment } from '../shared/protocol'
import { EnvironmentError, isEnvironmentId } from '../shared/environments'

export interface ApiRequest {
  method: string
  path: string
  body: unknown
  query?: Record<string, string>
  /** Set when a script of this task is calling a tool (feature 4.10). */
  scriptTask?: string
}

export interface ApiResponse {
  status: number
  body: unknown
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ApiErrorCode,
    message: string
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

const STATUS: Record<string, number> = {
  NOT_FOUND: 404,
  CONFLICT: 409,
  BAD_REQUEST: 400,
  FORBIDDEN: 403,
  LOCKED: 423
}

export interface Settings {
  defaultModel(): string | null
  setDefaultModel(model: string | null): void
  folders(): string[]
  cloudKey(): boolean
  /** Whether the engine can reach the internet (1.22). */
  online(): boolean
  cloudVia(): 'own' | 'credits' | 'dev' | null
  ownKeys(): Record<KeyProvider, boolean>
}

export function createApi(deps: {
  appVersion: string
  store: Store
  runtime: Runtime
  permissions: PermissionLayer
  router: Router
  local: LocalModels
  settings: Settings
  log: Logger
  memory?: MemoryStore
  /** App notes (decisions §100.2): only this window's routes add or change one. */
  appNotes?: AppNoteStore
  skills?: SkillStore
  /** Avatars you build for your chats (decisions §86), kept on this laptop only. */
  avatars?: AvatarStore
  /** Agent definitions (4.1-4.4): the Agents screen. */
  agents?: AgentStore
  /** Compare models side by side (2.8). */
  compare?: (prompt: unknown, models: unknown) => Promise<CompareResult[]>
  /** An image a task's image_create saved (2.7), for the chat; null when it's gone or not one. */
  taskImage?(taskId: string, callId: string): Promise<{ dataUrl: string } | null>
  /** A video or speech file a step of the task saved (decisions §108.4), for the chat's player. */
  taskMedia?(taskId: string, callId: string): Promise<{ dataUrl: string } | null>
  /** The models for images and video (2.7): OpenRouter's lists and the user's choice. */
  media?: {
    get(): Promise<{
      image: string | null
      video: string | null
      images: { id: string; name: string }[]
      videos: { id: string; name: string }[]
    }>
    set(next: { image: string | null; video: string | null }): void
  }
  records?: RecordStore
  connectors?: ConnectorHub
  speech?: SpeechEngine
  /** A tool call from a task's script (feature 4.10). */
  scriptCall?(taskId: string, name: string, input: unknown): Promise<CallOutcome>
  artifacts?: ArtifactStore
  shares?: ShareService
  search?: { get(): SearchSettings; set(next: SearchSettings): void }
  reports?: ReportService
  /** Free actions (decisions §73). */
  actions?: {
    match(text: string): FreeMatch | null
  }
  /** Learned tasks (decisions §74). */
  recipes?: {
    service: LearnService
    run(id: string, values: Record<string, string>, model: string | null): Task
  }
  /**
   * Every finished task's steps (decisions §101.2). Only this window's routes read them or
   * answer about the old ones: no sync, team or remote route does.
   */
  stepRecords?: import('./learn/step-record').StepRecords
  takeover?: { get(): TakeoverMode; set(mode: TakeoverMode): void }
  /**
   * Settings → Computer use (decisions §89.4): app levels and the limit per task. Changed only
   * from the window: there is no tool and no remote command for it.
   */
  computerSettings?: import('./lib/computer/settings').ComputerSettingsService
  /** The timing log of computer use (decisions §100.9). */
  computerTimings?: import('./lib/computer/timing').TimingLog
  limits?: { get(): CostLimits; set(next: CostLimits): void; creditsToday(): number }
  /** The user's own rules (decisions §77): changed only from the window. */
  rules?: import('./lib/rules').RuleService
  /** The web library (decisions §79): seen, searched, emptied and switched only from the window. */
  library?: import('./lib/web-library').WebLibrary
  awake?: { get(): AwakeMode; set(mode: AwakeMode): void }
  notifications?: { get(): boolean; set(on: boolean): void }
  documents?: import('./lib/doc-index').DocIndex
  /** The code builder's view of a project folder (§13): its git state and changes, for the user. */
  code?: {
    project(folder: string): Promise<{
      git: import('./lib/git').GitStatus | null
      diff: string
      problem: string | null
    }>
    components(): import('./lib/code/components').ComponentStatus[]
    /** Undo for a coding job (decisions §109, batch 4). */
    checkpoint(filter: {
      taskId?: string
      folder?: string
    }): Promise<import('./lib/code/checkpoints').CheckpointView | null>
    undo(id: string, back: boolean): Promise<import('./lib/code/checkpoints').CheckpointView>
    /** Whether agent commits carry the Titan117 co-author line (decisions §25, §54). */
    coAuthor(): boolean
    setCoAuthor(on: boolean): void
    /** The user's own coding tools (13.14): installed, signed in, turned on. */
    tools(): Promise<{
      tools: import('./lib/code/own-tools').OwnToolStatus[]
      notOffered: { name: string; why: string }[]
    }>
    setToolEnabled(id: string, on: boolean): void
    /** The user's own servers (3.15): added and removed only from the window. */
    servers(): import('./lib/ssh').Server[]
    addServer(input: { name?: unknown; target?: unknown; port?: unknown }): void
    removeServer(name: string): void
  }
  /** The Apps screen (§6, decisions §56): the user's own clicks, inside the allowed folders. */
  apps?: {
    list(): Promise<unknown>
    create(input: {
      folder: string
      title: string
      description: string
      lang?: string
      starter?: string
      kind?: string
    }): Promise<unknown>
    setBrand(next: unknown): void
    report(folder: string): Promise<unknown>
    versions(folder: string): Promise<unknown>
    screenshot(folder: string, id: string, file: string): Promise<string>
    preview(folder: string, action: 'start' | 'stop'): Promise<{ url: string | null }>
    /** One JPEG of an app's preview at a size, base64, for a paired phone (decisions §78). */
    picture(folder: string, width: number, height: number): Promise<{ jpeg: string }>
    phone(folder: string): Promise<{ url: string; phone: string }>
    android(): unknown
    androidAction(action: string, folder?: string): Promise<unknown>
    installer(folder: string): Promise<{ started: boolean }>
    sandbox(folder: string): Promise<unknown>
    devices(fresh: boolean): Promise<unknown>
    check(folder: string): Promise<{ started: boolean }>
    restore(folder: string, sha: string): Promise<{ sha: string }>
    addTarget(folder: string, kind: string): Promise<unknown>
    shareCode(folder: string): Promise<{ updated: string[] }>
    github(folder: string, action: 'save' | 'stop', isPrivate: boolean): Promise<unknown>
    zip(folder: string): Promise<{ name: string; base64: string }>
    publish(folder: string): Promise<{ started: boolean }>
    setModels(next: import('./tools/lib/define-tool').AppModels): void
  }
  /** Add-ons and safe mode (phase 16, decisions §66): the Add-ons screen's clicks. */
  addons?: {
    list(): unknown
    inspect(address: string): Promise<unknown>
    install(key: string, folder: string | null): Promise<unknown>
    rollback(name: string): unknown
    setEnabled(name: string, enabled: boolean): unknown
    remove(name: string): void
    leaveSafeMode(): void
    rollbackBuild(id: string): Promise<unknown>
    rate(name: string, stars: number): Promise<unknown>
    /** Our own shelf from the web listing (decisions §86.9): verified items by the Titan117 team. */
    shelf(): Promise<unknown>
  }
  /** Sidebar apps (6.2, 6.11; decisions §58): the user's clicks, and the calls apps make through the window. */
  sidebar?: {
    list(): unknown
    review(folder: string): Promise<unknown>
    add(
      folder: string,
      grants: { reads: string[]; writes: string[]; ai?: boolean }
    ): Promise<{ started: boolean }>
    update(folder: string): Promise<{ started: boolean }>
    remove(id: string, deleteData: boolean): Promise<void>
    call(id: string, method: string, args: unknown): unknown
  }
  /**
   * Environments (decisions §102.2): named sets of allowed folders. Only the window's
   * routes make or change one, and only from folders the user already allowed.
   */
  environments?: {
    list(): Environment[]
    save(id: string | null, input: unknown): Environment
    remove(id: string): void
  }
  /** Laptop-only categories answered remotely after a second factor (decisions §65.7). */
  /** The protections the user switched on; none by default. */
  protections?: {
    get(): Protections
    set(next: Protections): void
    notice(): boolean
    noticed(): void
  }
  remoteSecondFactor?: {
    get(): string[]
    set(next: string[]): void
  }
  /**
   * Sync between laptops (decisions §58.12, §65), asked by the shell's sync
   * bridge, which seals and opens packages: sidebar apps' records as they are.
   */
  syncData?: {
    apps(): string[]
    entriesSince(app: string, since: number, limit: number): { upTo: number; entries: unknown[] }
    apply(app: string, entries: unknown[]): { applied: number; skipped: number; refused: number }
    /** Teams (decisions §68.13): apps whose data is read-only here (app id → team name). */
    setReadOnly(next: Record<string, string>): void
    readOnly(): Record<string, string>
    /** A sidebar app's source files, to share with a team. */
    pack(id: string): unknown
    /** A shared app's files into a new allowed folder, after the user's click. */
    unpack(bundle: unknown, folder: string): Promise<unknown>
  }
  /** The Marketing screen (phase 14; decisions §62): the brand kit and the content calendar. */
  marketing?: {
    list(): unknown
    saveBrand(next: unknown): Promise<void>
    savePost(input: import('./lib/marketing/posts').PostInput): Promise<void>
    setPost(id: string, status: import('./lib/marketing/posts').PostStatus): void
    removePost(id: string): void
    setResults(id: string, results: unknown): void
    mail: {
      saveSettings(input: unknown): void
      check(): Promise<unknown>
      saveList(input: { name: unknown; about?: unknown }): void
      removeList(id: string): void
      subscribers(listId: string): unknown
      addSubscribers(listId: string, text: string, how: unknown): unknown
      unsubscribe(id: string): void
      saveNewsletter(input: Record<string, unknown>): unknown
      removeNewsletter(id: string): void
      preview(id: string): unknown
      test(id: string): Promise<unknown>
      send(id: string): Promise<unknown>
      sync(): Promise<number>
      setSequence(id: string, enabled: boolean): void
      removeSequence(id: string): void
    }
    media(path: string): Promise<unknown>
    export(month: string | null): unknown
    /** Saved promo videos and the timeline editor (15.15): the user's own clicks. */
    videos: {
      get(id: string): unknown
      version(id: string, n: number): unknown
      save(id: string | null, project: unknown): Promise<unknown>
      remove(id: string): void
      asset(path: string): Promise<unknown>
      voices(texts: string[]): Promise<unknown>
      voiceSample(voice: string): Promise<unknown>
      voiceNow(look: unknown): unknown
      music(look: unknown, seconds: number): Promise<unknown>
      musicShelf(): unknown
      make(project: unknown, format: string, kind?: string): Promise<unknown>
      /** A designed scene's frame, and "fix this scene" (decisions §111.6). */
      frame(input: unknown): Promise<unknown>
      /** Check a designed scene the user just applied in Code (decisions §118). */
      checkPage(input: unknown): Promise<unknown>
      fixOpen(input: unknown): Promise<unknown>
      fixes(id: string): unknown
      fixSet(fix: string, patch: { status?: unknown; task?: unknown }): unknown
    }
    /** Due posts for the phone's share sheet (decisions §64.13). */
    shareable(): Promise<unknown>
  }
  /** The Automations screen (phase 13; decisions §61): schedules, web watches and recordings. */
  automation?: {
    list(): unknown
    createSchedule(input: { name: unknown; when: unknown; action: unknown }): unknown
    setSchedule(id: string, enabled: boolean): unknown
    runSchedule(id: string): unknown
    removeSchedule(id: string): void
    saveWatch(input: { name: unknown; urls: unknown; about?: unknown; browser?: unknown }): unknown
    removeWatch(id: string): void
    checkWatch(id: string): unknown
    startRecording(url: string, profile?: string): Promise<unknown>
    /** Recording in a desktop app (decisions §89.9): the apps it can be made in, and starting one. */
    recordableApps(): Promise<unknown>
    startAppRecording(path: string): Promise<unknown>
    stopRecording(input: { name?: unknown; title?: unknown; discard?: boolean }): Promise<unknown>
    saveRecording(input: unknown): unknown
    removeRecording(name: string): void
    runRecording(name: string, values: Record<string, string>): unknown
  }
  /** The notice after a damaged database was set aside and restored (decisions §85). */
  dataRecovery?: {
    notice(): DataRecovery | null
    dismiss(): void
  }
  setup?: {
    state(): Promise<SetupState>
    runHealth(): Promise<SetupState>
    save(next: { interests?: SetupInterest[]; done?: boolean }): void
    /** What is pinned in the icon column, and in which order (decisions §86.4). */
    rail(): RailPins
    setRail(next: RailPins): RailPins
  }
}): (request: ApiRequest) => Promise<ApiResponse> {
  const { store, runtime, permissions, router, local, settings, log } = deps

  function field(body: unknown, name: string): unknown {
    return body && typeof body === 'object' ? (body as Record<string, unknown>)[name] : undefined
  }

  function need<T>(value: T | undefined): T {
    if (value === undefined) throw new ApiError(404, 'NOT_FOUND', 'Not available.')
    return value
  }

  /** Whether a model can be given pictures (decisions §80). Unknown cloud models may try. */
  async function seesPictures(model: string): Promise<boolean> {
    if (model.startsWith(LOCAL_MODEL_PREFIX)) return false
    if (!model.startsWith(CLOUD_MODEL_PREFIX)) return true
    const id = model.slice(CLOUD_MODEL_PREFIX.length)
    const known = await router.cloudModels().catch(() => [])
    return known.find((m) => m.id === id)?.seesPictures !== false
  }

  /** A message's pictures, checked, for a model that can see them. */
  async function picturesFor(body: unknown, model: string): Promise<Picture[]> {
    let pictures: Picture[]
    try {
      pictures = parsePictures(field(body, 'pictures'))
    } catch (error) {
      if (error instanceof PictureError) throw new ApiError(400, 'BAD_REQUEST', error.message)
      throw error
    }
    if (pictures.length && !(await seesPictures(model)))
      throw new ApiError(
        400,
        'BAD_REQUEST',
        model.startsWith(LOCAL_MODEL_PREFIX)
          ? 'Local models can’t see pictures yet. Choose a cloud model for this message, or remove the picture.'
          : 'This model can’t see pictures. Choose one that can, or remove the picture.'
      )
    return pictures
  }

  /** Agents (4.1-4.4) and Compare (2.8) for the window. Null when the route isn't one of these. */
  async function agentRoutes(
    key: string,
    id: string | undefined,
    body: unknown,
    query: Record<string, string> = {}
  ): Promise<unknown | null> {
    if (key === 'GET media') return need(deps.media).get()
    // A picture the user put in a message (decisions §80), for the chat.
    if (key === 'GET tasks/:id/picture') {
      const pictureId = query.id ?? ''
      if (!id || !/^[A-Za-z0-9-]{1,64}$/.test(pictureId))
        throw new ApiError(400, 'BAD_REQUEST', 'Which picture?')
      const picture = store.getPicture(id, pictureId)
      if (!picture) throw new ApiError(404, 'NOT_FOUND', 'That picture isn’t on this laptop.')
      return { dataUrl: `data:${picture.mime};base64,${picture.data.toString('base64')}` }
    }
    if (key === 'GET tasks/:id/image') {
      const callId = query.call ?? ''
      if (!id || !/^[A-Za-z0-9_-]{1,128}$/.test(callId))
        throw new ApiError(400, 'BAD_REQUEST', 'Which image?')
      const image = await need(deps.taskImage)(id, callId)
      if (!image) throw new ApiError(404, 'NOT_FOUND', 'That image is gone.')
      return image
    }
    if (key === 'GET tasks/:id/media') {
      const callId = query.call ?? ''
      if (!id || !/^[A-Za-z0-9_-]{1,128}$/.test(callId))
        throw new ApiError(400, 'BAD_REQUEST', 'Which file?')
      const media = await need(deps.taskMedia)(id, callId)
      if (!media)
        throw new ApiError(404, 'NOT_FOUND', 'That file is gone, or too large to play here.')
      return media
    }
    if (key === 'PUT media') {
      const pickOne = (value: unknown): string | null => {
        if (value === null || value === undefined || value === '') return null
        if (typeof value !== 'string' || !/^[a-z0-9._-]+\/[A-Za-z0-9._:-]+$/.test(value))
          throw new ApiError(400, 'BAD_REQUEST', 'That is not an OpenRouter model id.')
        return value
      }
      need(deps.media).set({
        image: pickOne(field(body, 'image')),
        video: pickOne(field(body, 'video'))
      })
      return need(deps.media).get()
    }
    if (!key.includes(' agents') && key !== 'POST compare') return null
    const agents = need(deps.agents)
    const found = (): ReturnType<AgentStore['get']> & object => {
      const def = id ? agents.get(decodeURIComponent(id)) : null
      if (!def) throw new ApiError(404, 'NOT_FOUND', 'No such agent.')
      return def
    }
    const optionalModel = (value: unknown): string | null =>
      typeof value === 'string' && value ? modelId(value) : null
    switch (key) {
      case 'GET agents':
        return { agents: agents.list(), groups: TOOL_GROUPS }
      case 'POST agents': {
        const def = checkAgent(
          {
            ...(body as Record<string, unknown>),
            model: optionalModel(field(body, 'model')),
            fastModel: optionalModel(field(body, 'fastModel'))
          },
          'you'
        )
        return { agent: agents.save(def) }
      }
      case 'PUT agents/:id': {
        const current = found()
        const model = optionalModel(field(body, 'model'))
        const fastModel = optionalModel(field(body, 'fastModel'))
        // Ours can't change; their models are a setting (decisions §59.2).
        if (current.builtIn) return { agent: agents.setModels(current.name, { model, fastModel }) }
        const def = checkAgent(
          { ...(body as Record<string, unknown>), name: current.name, model, fastModel },
          current.source
        )
        return { agent: agents.save(def, { replace: true }) }
      }
      case 'DELETE agents/:id':
        agents.remove(found().name)
        return { ok: true }
      case 'POST agents/:id/clone': {
        const current = found()
        const def = checkAgent(
          { ...current, name: field(body, 'name') },
          `you (from ${current.name})`
        )
        return { agent: agents.save(def) }
      }
      case 'GET agents/:id/file':
        return { text: agents.file(found().name) }
      case 'PUT agents/:id/file': {
        const current = found()
        if (current.builtIn)
          throw new ApiError(400, 'BAD_REQUEST', `${current.name} is built in. Clone it first.`)
        const def = parseAgent(String(field(body, 'text') ?? ''), current.source)
        if (def.name !== current.name)
          throw new ApiError(400, 'BAD_REQUEST', 'An agent’s name can’t change. Clone it instead.')
        return { agent: agents.save(def, { replace: true }) }
      }
      case 'POST agents/:id/import': {
        // An agent a team member shared (decisions §68.8), added after the user's own click
        // on the laptop. Its source is always the team and person the shell names, never
        // the file's header; it can replace only an agent that came from that same source.
        if (id !== 'team') throw new ApiError(404, 'NOT_FOUND', 'Not found.')
        const source = String(field(body, 'source') ?? '')
        if (!/^team [^\n]{1,120}$/.test(source))
          throw new ApiError(400, 'BAD_REQUEST', 'Say which team it comes from.')
        const parsed = parseAgent(String(field(body, 'text') ?? '').slice(0, 100_000), source)
        const def = checkAgent({ ...parsed, source }, source)
        const existing = agents.get(def.name)
        if (existing && existing.source !== source)
          throw new ApiError(
            409,
            'CONFLICT',
            `You already have an agent called ${existing.name}. Rename yours or remove it first.`
          )
        return { agent: agents.save(def, { replace: !!existing }) }
      }
      case 'POST compare':
        return {
          results: await need(deps.compare)(
            field(body, 'prompt'),
            Array.isArray(field(body, 'models'))
              ? (field(body, 'models') as unknown[]).map((m) => modelId(m))
              : []
          )
        }
    }
    return null
  }

  /** The brand kit and the content calendar for the window. Null when the route isn't one of these. */
  async function marketingRoutes(
    key: string,
    id: string | undefined,
    body: unknown
  ): Promise<unknown | null> {
    if (key === 'GET marketing') return need(deps.marketing).list()
    // Due posts for a paired phone's share sheet (decisions §64.13); asked by the shell's remote bridge.
    if (key === 'GET remote-share') return { posts: await need(deps.marketing).shareable() }
    if (key !== 'POST marketing/:id') return null
    const m = need(deps.marketing)
    const text = (name: string): string => {
      const value = field(body, name)
      if (typeof value !== 'string' || !value.trim())
        throw new ApiError(400, 'BAD_REQUEST', `"${name}" is missing.`)
      return value.trim()
    }
    switch (id) {
      case 'brand':
        await m.saveBrand(field(body, 'brand'))
        break
      case 'post': {
        const post = field(body, 'post')
        if (!post || typeof post !== 'object' || Array.isArray(post))
          throw new ApiError(400, 'BAD_REQUEST', '"post" is missing.')
        await m.savePost(post as import('./lib/marketing/posts').PostInput)
        break
      }
      case 'post-status': {
        const status = text('status')
        if (!['draft', 'ready', 'posted', 'skipped'].includes(status))
          throw new ApiError(400, 'BAD_REQUEST', 'A post is draft, ready, posted or skipped.')
        m.setPost(text('id'), status as import('./lib/marketing/posts').PostStatus)
        break
      }
      case 'post-remove':
        m.removePost(text('id'))
        break
      case 'post-results':
        m.setResults(text('id'), field(body, 'results'))
        break
      case 'mail-settings':
        m.mail.saveSettings(field(body, 'settings'))
        break
      case 'mail-check':
        return { check: await m.mail.check(), ...(m.list() as object) }
      case 'mail-list':
        m.mail.saveList({ name: field(body, 'name'), about: field(body, 'about') })
        break
      case 'mail-list-remove':
        m.mail.removeList(text('id'))
        break
      case 'mail-subscribers':
        return { subscribers: m.mail.subscribers(text('id')) }
      case 'mail-subscribers-add': {
        const result = m.mail.addSubscribers(text('id'), text('text'), field(body, 'how'))
        return { added: result, ...(m.list() as object) }
      }
      case 'mail-unsubscribe':
        m.mail.unsubscribe(text('id'))
        break
      case 'newsletter': {
        const input = field(body, 'newsletter')
        if (!input || typeof input !== 'object' || Array.isArray(input))
          throw new ApiError(400, 'BAD_REQUEST', '"newsletter" is missing.')
        m.mail.saveNewsletter(input as Record<string, unknown>)
        break
      }
      case 'newsletter-remove':
        m.mail.removeNewsletter(text('id'))
        break
      case 'newsletter-preview':
        return m.mail.preview(text('id'))
      case 'newsletter-test':
        return { test: await m.mail.test(text('id')), ...(m.list() as object) }
      case 'newsletter-send':
        return { sent: await m.mail.send(text('id')), ...(m.list() as object) }
      case 'mail-sync':
        return { marked: await m.mail.sync(), ...(m.list() as object) }
      case 'sequence-set': {
        const enabled = field(body, 'enabled')
        if (typeof enabled !== 'boolean')
          throw new ApiError(400, 'BAD_REQUEST', '"enabled" is true or false.')
        m.mail.setSequence(text('id'), enabled)
        break
      }
      case 'sequence-remove':
        m.mail.removeSequence(text('id'))
        break
      case 'media':
        return m.media(text('path'))
      case 'video-get':
        return m.videos.get(text('id'))
      case 'video-version':
        return m.videos.version(text('id'), Number(field(body, 'n')))
      case 'video-save': {
        const id = field(body, 'id')
        return m.videos.save(typeof id === 'string' && id ? id : null, field(body, 'project'))
      }
      case 'video-remove':
        m.videos.remove(text('id'))
        break
      case 'video-asset':
        return m.videos.asset(text('path'))
      case 'video-voices': {
        const texts = field(body, 'texts')
        if (!Array.isArray(texts) || texts.length > 24)
          throw new ApiError(400, 'BAD_REQUEST', '"texts" is a list of up to 24 lines.')
        return { voices: await m.videos.voices(texts.map(String)) }
      }
      case 'video-voice-sample':
        return m.videos.voiceSample(text('voice').slice(0, 40))
      case 'video-voice-now':
        return m.videos.voiceNow(field(body, 'look'))
      case 'video-music':
        return {
          music: await m.videos.music(field(body, 'look'), Number(field(body, 'seconds')) || 0)
        }
      case 'video-music-shelf':
        return m.videos.musicShelf()
      case 'video-make':
        return m.videos.make(
          field(body, 'project'),
          text('format'),
          ['gif', 'overlay'].includes(String(field(body, 'kind')))
            ? String(field(body, 'kind'))
            : 'mp4'
        )
      case 'video-scene-frame':
        return m.videos.frame(body)
      case 'video-page-check':
        return m.videos.checkPage(body)
      case 'video-fix-open':
        return m.videos.fixOpen(body)
      case 'video-fixes':
        return m.videos.fixes(text('id'))
      case 'video-fix-set':
        return m.videos.fixSet(text('fix'), {
          status: field(body, 'status'),
          task: field(body, 'task')
        })
      case 'export': {
        const month = field(body, 'month')
        if (month !== undefined && month !== null && !/^\d{4}-\d{2}$/.test(String(month)))
          throw new ApiError(400, 'BAD_REQUEST', 'A month is written like 2026-12.')
        return m.export(month ? String(month) : null)
      }
      default:
        throw new ApiError(404, 'NOT_FOUND', 'Not found.')
    }
    return m.list()
  }

  /** Learned tasks for the window (decisions §74). Null when the route isn't one of these. */
  async function recipeRoutes(
    key: string,
    id: string | undefined,
    body: unknown
  ): Promise<unknown | null> {
    if (!/^[A-Z]+ (?:recipes|step-records)(?:\/|$)/.test(key)) return null
    const r = need(deps.recipes)
    const all = (): unknown => ({
      recipes: r.service.list(),
      trial: r.service.trial(),
      repeats: r.service.repeats(),
      // What was saved, from right runs only, and the step records (decisions §101.2, §101.8).
      savings: r.service.savings(),
      records: deps.stepRecords?.view() ?? null
    })
    const model = (): string | null => {
      const value = field(body, 'model')
      return value ? modelId(value) : null
    }
    switch (key) {
      case 'GET recipes':
        return all()
      // The records older than 30 days: nothing happens to them until the user answers here.
      case 'POST step-records/:id': {
        const records = need(deps.stepRecords)
        if (id === 'keep') records.keepOlder()
        else if (id === 'delete') records.deleteOlder()
        else if (id === 'learn') {
          // Each is tried once, for free; those that can't be learned say why, and all stay.
          for (const record of records.older()) r.service.auto(record.taskId)
          records.keepOlder()
        } else throw new ApiError(400, 'BAD_REQUEST', 'Keep, learn or delete.')
        return all()
      }
      // What a task can teach; `:id` is the task's.
      case 'GET recipes/:id/task':
        return r.service.forTask(id!)
      case 'POST recipes/:id/learn':
        return {
          recipe: await r.service.learn({
            taskId: id!,
            way: field(body, 'way'),
            model: model() ?? settings.defaultModel()
          })
        }
      case 'POST recipes/:id/verdict': {
        const right = field(body, 'right')
        if (typeof right !== 'boolean')
          throw new ApiError(400, 'BAD_REQUEST', '"right" is true or false.')
        return { recipe: r.service.verdict(id!, right) }
      }
      case 'POST recipes/:id/dismiss':
        r.service.dismissRepeat(id!)
        return { ok: true }
      case 'POST recipes/:id/run': {
        const raw = field(body, 'values')
        const values: Record<string, string> = {}
        if (raw && typeof raw === 'object')
          for (const [k, v] of Object.entries(raw as Record<string, unknown>))
            if (typeof v === 'string') values[k] = v
        return { task: r.run(id!, values, model()) }
      }
      case 'PUT recipes/:id':
        return { recipe: r.service.change(id!, (body ?? {}) as Record<string, unknown>) }
      case 'DELETE recipes/:id':
        r.service.remove(id!)
        return all()
      default:
        throw new ApiError(404, 'NOT_FOUND', 'Not found.')
    }
  }

  /** Schedules, web watches and recordings for the window. Null when the route isn't one of these. */
  async function automationRoutes(
    key: string,
    id: string | undefined,
    body: unknown
  ): Promise<unknown | null> {
    if (key === 'GET automations') return need(deps.automation).list()
    if (key !== 'POST automations/:id') return null
    const a = need(deps.automation)
    const text = (name: string): string => {
      const value = field(body, name)
      if (typeof value !== 'string' || !value.trim())
        throw new ApiError(400, 'BAD_REQUEST', `"${name}" is missing.`)
      return value.trim()
    }
    switch (id) {
      case 'schedule':
        a.createSchedule({
          name: field(body, 'name'),
          when: field(body, 'when'),
          action: field(body, 'action')
        })
        break
      case 'schedule-set': {
        const enabled = field(body, 'enabled')
        if (typeof enabled !== 'boolean')
          throw new ApiError(400, 'BAD_REQUEST', '"enabled" is true or false.')
        a.setSchedule(text('id'), enabled)
        break
      }
      case 'schedule-run':
        a.runSchedule(text('id'))
        break
      case 'schedule-remove':
        a.removeSchedule(text('id'))
        break
      case 'watch':
        a.saveWatch({
          name: field(body, 'name'),
          urls: field(body, 'urls'),
          about: field(body, 'about'),
          browser: field(body, 'browser') === true
        })
        break
      case 'watch-remove':
        a.removeWatch(text('id'))
        break
      case 'watch-check':
        return { task: a.checkWatch(text('id')), ...(a.list() as object) }
      case 'record-apps':
        return { apps: await a.recordableApps(), ...(a.list() as object) }
      case 'record-start': {
        if (typeof field(body, 'app') === 'string') {
          await a.startAppRecording(text('app'))
          break
        }
        const profile = field(body, 'profile')
        await a.startRecording(text('url'), typeof profile === 'string' ? profile : undefined)
        break
      }
      case 'record-stop': {
        const discard = field(body, 'discard') === true
        const result = (await a.stopRecording({
          name: field(body, 'name'),
          title: field(body, 'title'),
          discard
        })) as object
        return { ...result, ...(a.list() as object) }
      }
      case 'recording-save':
        a.saveRecording(field(body, 'recording'))
        break
      case 'recording-remove':
        a.removeRecording(text('name'))
        break
      case 'recording-run': {
        const raw = field(body, 'values')
        const values: Record<string, string> = {}
        if (raw && typeof raw === 'object')
          for (const [k, v] of Object.entries(raw as Record<string, unknown>))
            if (typeof v === 'string') values[k] = v
        return { task: a.runRecording(text('name'), values), ...(a.list() as object) }
      }
      default:
        throw new ApiError(404, 'NOT_FOUND', 'Not found.')
    }
    return a.list()
  }

  /** The talk key's listening mark goes off by itself after this long (decisions §92.7). */
  const LISTENING_MS = 150_000
  let listeningOff: ReturnType<typeof setTimeout> | null = null

  /**
   * A preference stated in the user's own words, typed or spoken at the laptop (decisions
   * §100.3): saved at once when the local check is sure. When it can't tell, the task's model
   * gets one short question after the task's run, counted in the task's cost. Called only by
   * the task routes of the laptop's window: never on a page, file, email, screen, tool result
   * or a paired device's message.
   */
  function rememberStated(task: Task, text: unknown): Memory | null {
    const memory = deps.memory
    if (!memory || typeof text !== 'string' || task.startedFrom) return null
    const verdict = statedPreference(text)
    if (verdict.kind === 'yes')
      return memory.rememberStated({ text: verdict.line, taskId: task.id, topic: preferenceTopic })
    if (verdict.kind === 'unsure' && task.model) {
      void runtime
        .settled(task.id)
        .then(() =>
          runtime.once({
            taskId: task.id,
            model: task.model,
            system: PREFERENCE_QUESTION,
            text: text.slice(0, 1000)
          })
        )
        .then((answer) => {
          const line = readPreferenceAnswer(answer)
          if (line) memory.rememberStated({ text: line, taskId: task.id, topic: preferenceTopic })
        })
        .catch(() => undefined)
    }
    return null
  }

  /** Memory, skills, past tasks, connectors and speech for the window. Null when the route isn't one of these. */
  async function phase3(
    key: string,
    id: string | undefined,
    body: unknown,
    query: Record<string, string>
  ): Promise<unknown | null> {
    if (key === 'POST speech/:id') key = `POST speech/${id}`
    switch (key) {
      case 'GET memory':
        // What was remembered from the user's own words in one task (decisions §100.3).
        if (query.task) return { memories: need(deps.memory).statedIn(query.task) }
        return { memories: need(deps.memory).list({ query: query.q || undefined }) }
      // App notes (decisions §100.2): the user's own words, from this window only.
      case 'GET app-notes':
        return { notes: need(deps.appNotes).list() }
      case 'POST app-notes':
        return {
          note: need(deps.appNotes).add({ app: field(body, 'app'), text: field(body, 'text') })
        }
      case 'PUT app-notes/:id':
        return { note: need(deps.appNotes).update(id!, { text: field(body, 'text') }) }
      case 'DELETE app-notes/:id':
        need(deps.appNotes).remove(id!)
        return { ok: true }
      // The Learning screen's top line (decisions §100.1): what was learned lately, once each.
      case 'GET learning': {
        const things: LearnedThing[] = [
          ...(deps.memory?.list({ limit: 200 }) ?? []).map((m) => ({
            kind: 'memory' as const,
            id: m.id,
            text: m.text,
            at: m.createdAt
          })),
          ...(deps.appNotes?.list() ?? []).map((n) => ({
            kind: 'note' as const,
            id: n.id,
            text: `${n.label}: ${n.text}`,
            at: n.createdAt
          })),
          ...(deps.recipes?.service.list() ?? []).map((r) => ({
            kind: 'task' as const,
            id: r.id,
            text: r.name,
            at: r.createdAt
          })),
          ...(deps.skills?.list() ?? []).map((k) => ({
            kind: 'skill' as const,
            id: k.name,
            text: k.name,
            at: k.updatedAt
          }))
        ]
        return { lately: learnedLately(things, Date.now()) }
      }
      case 'POST memory':
        return {
          memory: need(deps.memory).add({
            scope: (field(body, 'scope') as string) ?? 'shared',
            kind: (field(body, 'kind') as string) ?? 'fact',
            text: field(body, 'text') as string,
            source: 'you'
          })
        }
      case 'PUT memory/:id':
        return {
          memory: need(deps.memory).update(id!, {
            text: field(body, 'text') as string | undefined,
            kind: field(body, 'kind') as string | undefined,
            scope: field(body, 'scope') as string | undefined
          })
        }
      case 'DELETE memory/:id':
        need(deps.memory).remove(id!)
        return { ok: true }
      case 'GET skills':
        return { skills: need(deps.skills).list() }
      case 'PUT skills/:id': {
        const existing = need(deps.skills).get(id!)
        return {
          skill: need(deps.skills).save({
            name: id!,
            description: (field(body, 'description') as string) ?? existing?.description ?? '',
            body: field(body, 'body') as string,
            source: existing ? `${existing.source}; edited by you` : 'you'
          })
        }
      }
      case 'DELETE skills/:id':
        need(deps.skills).remove(id!)
        return { ok: true }
      case 'GET records':
        return { records: need(deps.records).list({ query: query.q || undefined }) }
      case 'DELETE records/:id':
        need(deps.records).remove(id!)
        return { ok: true }
      case 'GET connectors':
        return { connectors: need(deps.connectors).list() }
      case 'POST connectors': {
        const args = field(body, 'args')
        return {
          connector: need(deps.connectors).add({
            name: field(body, 'name') as string,
            kind: field(body, 'kind') as Connector['kind'],
            command: field(body, 'command') as string | undefined,
            args: Array.isArray(args) ? (args as string[]) : [],
            url: field(body, 'url') as string | undefined
          })
        }
      }
      case 'POST connectors/:id/signin':
        await need(deps.connectors).signIn(id!)
        return { ok: true }
      case 'POST connectors/:id/enable':
        return {
          connector: await need(deps.connectors).setEnabled(id!, field(body, 'enabled') === true)
        }
      case 'DELETE connectors/:id':
        await need(deps.connectors).remove(id!)
        return { ok: true }
      case 'GET addons':
        return need(deps.addons).list()
      case 'GET shelf':
        return need(deps.addons).shelf()
      case 'POST addons': {
        const a = need(deps.addons)
        const action = field(body, 'action')
        if (action === 'inspect')
          return { inspection: await a.inspect(String(field(body, 'address') ?? '')) }
        if (action === 'install') {
          const folder = field(body, 'folder')
          return {
            installed: await a.install(
              String(field(body, 'key') ?? ''),
              typeof folder === 'string' && folder ? folder : null
            )
          }
        }
        if (action === 'leave-safe-mode') {
          a.leaveSafeMode()
          return { ok: true }
        }
        throw new ApiError(400, 'BAD_REQUEST', 'Unknown add-on action.')
      }
      case 'POST addons/:id': {
        const a = need(deps.addons)
        const action = field(body, 'action')
        if (action === 'rollback') return { addon: a.rollback(id!) }
        if (action === 'rollback-build') return { app: await a.rollbackBuild(id!) }
        if (action === 'rate') return await a.rate(id!, Number(field(body, 'stars')))
        if (action === 'enable' || action === 'disable')
          return { addon: a.setEnabled(id!, action === 'enable') }
        throw new ApiError(400, 'BAD_REQUEST', 'Unknown add-on action.')
      }
      case 'DELETE addons/:id':
        need(deps.addons).remove(id!)
        return { ok: true }
      case 'POST speech/transcribe': {
        // 16 kHz mono 16-bit samples, base64, recorded by the window's microphone button.
        const pcm = field(body, 'pcm16')
        if (typeof pcm !== 'string') throw new ApiError(400, 'BAD_REQUEST', 'No recording.')
        const bytes = Buffer.from(pcm, 'base64')
        const ints = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.length / 2))
        const samples = Float32Array.from(ints, (v) => v / 32768)
        // The language the user chose (decisions §100.8); Automatic lets Whisper guess.
        const language = spokenLanguage(field(body, 'language'))?.code
        return { text: await need(deps.speech).transcribe(samples, language) }
      }
      case 'POST speech/speak': {
        const text = field(body, 'text')
        if (typeof text !== 'string' || !text.trim())
          throw new ApiError(400, 'BAD_REQUEST', 'Nothing to read aloud.')
        const wav = await need(deps.speech).synthesize(text)
        return { wav: wav.toString('base64') }
      }
      default:
        return null
    }
  }

  function cleanSearchSettings(body: unknown): SearchSettings {
    const source = field(body, 'source')
    const sources = ['auto', 'credits', ...SEARCH_KEY_PROVIDERS]
    if (typeof source !== 'string' || !sources.includes(source))
      throw new ApiError(400, 'BAD_REQUEST', `The search source is one of: ${sources.join(', ')}.`)
    const code = (value: unknown, upper: boolean): string => {
      const text = typeof value === 'string' ? value.trim() : ''
      if (text && !/^[A-Za-z]{2}$/.test(text))
        throw new ApiError(400, 'BAD_REQUEST', 'Country and language are two-letter codes.')
      return upper ? text.toUpperCase() : text.toLowerCase()
    }
    const list = (value: unknown): string[] =>
      Array.isArray(value)
        ? [
            ...new Set(
              value
                .filter((x): x is string => typeof x === 'string')
                .map(siteOf)
                .filter((x) => /^[a-z0-9.-]+\.[a-z]{2,}$/.test(x))
            )
          ].slice(0, 200)
        : []
    const sites: SearchSettings['sites'] = {}
    const raw = field(body, 'sites')
    if (raw && typeof raw === 'object')
      for (const [agent, lists] of Object.entries(raw as Record<string, unknown>).slice(0, 50))
        sites[agent.slice(0, 60)] = {
          only: list(field(lists, 'only')),
          blocked: list(field(lists, 'blocked'))
        }
    return {
      source: source as SearchSettings['source'],
      country: code(field(body, 'country'), true),
      language: code(field(body, 'language'), false),
      sites
    }
  }

  /** Artifacts, sharing and search settings for the window (phase 4). Null when the route isn't one of these. */
  async function phase4(
    key: string,
    id: string | undefined,
    body: unknown,
    query: Record<string, string>
  ): Promise<unknown | null> {
    switch (key) {
      case 'GET apps':
        return need(deps.apps).list()
      case 'POST apps': {
        const text = (name: string, max: number): string => {
          const value = field(body, name)
          if (typeof value !== 'string' || value.length > max)
            throw new ApiError(400, 'BAD_REQUEST', `"${name}" is missing or too long.`)
          return value
        }
        const lang = field(body, 'lang')
        const starter = field(body, 'starter')
        return {
          app: await need(deps.apps).create({
            folder: text('folder', 1000),
            title: text('title', 120),
            description: text('description', 300),
            ...(typeof lang === 'string' ? { lang } : {}),
            ...(typeof starter === 'string' ? { starter } : {}),
            ...(field(body, 'kind') === 'mobile' || field(body, 'kind') === 'desktop'
              ? { kind: field(body, 'kind') as string }
              : {})
          })
        }
      }
      case 'PUT apps/:id': {
        if (id !== 'brand') throw new ApiError(404, 'NOT_FOUND', 'Not found.')
        need(deps.apps).setBrand(body)
        return need(deps.apps).list()
      }
      case 'PUT apps': {
        const role = (name: string): string | null => {
          const value = field(body, name)
          return typeof value === 'string' && value.trim() ? modelId(value) : null
        }
        need(deps.apps).setModels({
          planner: role('planner'),
          coder: role('coder'),
          fixer: role('fixer'),
          quick: role('quick')
        })
        return need(deps.apps).list()
      }
      case 'GET apps/:id': {
        // `/v1/apps/report?folder=…`, `versions?folder=…`, `screenshot?folder=…&report=…&file=…`
        if (id === 'devices') return need(deps.apps).devices(query.fresh === '1')
        if (id === 'android') return need(deps.apps).android()
        if (!query.folder) throw new ApiError(400, 'BAD_REQUEST', 'Which app?')
        const a = need(deps.apps)
        if (id === 'report') return { report: await a.report(query.folder) }
        if (id === 'versions') return { versions: await a.versions(query.folder) }
        if (id === 'zip') return a.zip(query.folder)
        if (id === 'screenshot')
          return { png: await a.screenshot(query.folder, query.report ?? '', query.file ?? '') }
        throw new ApiError(404, 'NOT_FOUND', 'Not found.')
      }
      case 'POST apps/:id': {
        if (id === 'android') {
          const action = field(body, 'action')
          const target = field(body, 'folder')
          if (typeof action !== 'string') throw new ApiError(400, 'BAD_REQUEST', 'Which step?')
          return need(deps.apps).androidAction(
            action,
            typeof target === 'string' ? target : undefined
          )
        }
        const folder = field(body, 'folder')
        if (typeof folder !== 'string') throw new ApiError(400, 'BAD_REQUEST', 'Which app?')
        const a = need(deps.apps)
        if (id === 'preview')
          return a.preview(folder, field(body, 'action') === 'stop' ? 'stop' : 'start')
        if (id === 'phone') return a.phone(folder)
        if (id === 'picture') {
          const side = (name: string): number => {
            const value = field(body, name)
            if (!Number.isInteger(value) || (value as number) < 240 || (value as number) > 3840)
              throw new ApiError(400, 'BAD_REQUEST', `"${name}" must be 240 to 3840 pixels.`)
            return value as number
          }
          return a.picture(folder, side('width'), side('height'))
        }
        if (id === 'installer') return a.installer(folder)
        if (id === 'sandbox') return a.sandbox(folder)
        if (id === 'check') return a.check(folder)
        if (id === 'publish') return a.publish(folder)
        if (id === 'target') {
          const kind = field(body, 'kind')
          if (kind !== 'web' && kind !== 'mobile' && kind !== 'desktop')
            throw new ApiError(400, 'BAD_REQUEST', 'Which target: web, mobile or desktop?')
          return { app: await a.addTarget(folder, kind) }
        }
        if (id === 'share') return a.shareCode(folder)
        if (id === 'github')
          return a.github(
            folder,
            field(body, 'action') === 'stop' ? 'stop' : 'save',
            field(body, 'private') !== false
          )
        if (id === 'restore') {
          const sha = field(body, 'version')
          if (typeof sha !== 'string') throw new ApiError(400, 'BAD_REQUEST', 'Which version?')
          return a.restore(folder, sha)
        }
        throw new ApiError(404, 'NOT_FOUND', 'Not found.')
      }
      case 'GET sidebar':
        return need(deps.sidebar).list()
      case 'GET sidebar/:id': {
        // `/v1/sidebar/review?folder=…`
        if (id !== 'review' || !query.folder) throw new ApiError(404, 'NOT_FOUND', 'Not found.')
        return { review: await need(deps.sidebar).review(query.folder) }
      }
      case 'POST sidebar/:id': {
        const s = need(deps.sidebar)
        if (id === 'call') {
          // A sidebar app's own call, relayed by the window from that app's frame only.
          const app = field(body, 'app')
          const method = field(body, 'method')
          if (typeof app !== 'string' || typeof method !== 'string')
            throw new ApiError(400, 'BAD_REQUEST', 'Which app and call?')
          try {
            return { value: (await s.call(app, method, field(body, 'args'))) ?? null }
          } catch (error) {
            if (error instanceof DataError || error instanceof AppError)
              return { error: error.message }
            throw error
          }
        }
        if (id === 'remove') {
          const app = field(body, 'app')
          if (typeof app !== 'string') throw new ApiError(400, 'BAD_REQUEST', 'Which app?')
          await s.remove(app, field(body, 'deleteData') === true)
          return s.list()
        }
        const folder = field(body, 'folder')
        if (typeof folder !== 'string') throw new ApiError(400, 'BAD_REQUEST', 'Which app?')
        if (id === 'update') return s.update(folder)
        if (id === 'add') {
          const grants = field(body, 'grants')
          const refs = (name: string): string[] => {
            const v = field(grants, name)
            if (!Array.isArray(v) || !v.every((x) => typeof x === 'string'))
              throw new ApiError(400, 'BAD_REQUEST', 'Which data may it reach?')
            return v as string[]
          }
          return s.add(folder, {
            reads: refs('reads'),
            writes: refs('writes'),
            ai: field(grants, 'ai') === true
          })
        }
        throw new ApiError(404, 'NOT_FOUND', 'Not found.')
      }
      case 'GET code': {
        const code = need(deps.code)
        const base = { components: code.components(), coAuthor: code.coAuthor() }
        if (!query.folder) return { ...base, project: null }
        try {
          return { ...base, project: await code.project(query.folder) }
        } catch (error) {
          throw new ApiError(400, 'BAD_REQUEST', (error as Error).message)
        }
      }
      case 'PUT code': {
        const tool = field(body, 'tool')
        const enabled = field(body, 'enabled')
        if (tool !== undefined) {
          if (!['codex', 'cursor', 'grok'].includes(tool as string) || typeof enabled !== 'boolean')
            throw new ApiError(400, 'BAD_REQUEST', 'Which experimental tool, on or off?')
          need(deps.code).setToolEnabled(tool as string, enabled)
          return need(deps.code).tools()
        }
        const on = field(body, 'coAuthor')
        if (typeof on !== 'boolean')
          throw new ApiError(400, 'BAD_REQUEST', '"coAuthor" is true or false.')
        need(deps.code).setCoAuthor(on)
        return { coAuthor: need(deps.code).coAuthor() }
      }
      case 'GET code/:id':
        if (id === 'servers') return { servers: need(deps.code).servers() }
        // `/v1/code/checkpoint?task=…` or `?folder=…`
        if (id === 'checkpoint')
          try {
            return {
              checkpoint: await need(deps.code).checkpoint({
                taskId: query.task,
                folder: query.folder
              })
            }
          } catch (error) {
            throw new ApiError(400, 'BAD_REQUEST', (error as Error).message)
          }
        if (id !== 'tools') throw new ApiError(404, 'NOT_FOUND', 'Not found.')
        return need(deps.code).tools()
      case 'POST code/:id': {
        if (id === 'undo' || id === 'redo') {
          const checkpoint = field(body, 'id')
          if (typeof checkpoint !== 'string')
            throw new ApiError(400, 'BAD_REQUEST', 'Which coding job?')
          try {
            return { checkpoint: await need(deps.code).undo(checkpoint, id === 'redo') }
          } catch (error) {
            throw new ApiError(400, 'BAD_REQUEST', (error as Error).message)
          }
        }
        if (id !== 'servers') throw new ApiError(404, 'NOT_FOUND', 'Not found.')
        try {
          need(deps.code).addServer({
            name: field(body, 'name'),
            target: field(body, 'target'),
            port: field(body, 'port')
          })
        } catch (error) {
          throw new ApiError(400, 'BAD_REQUEST', (error as Error).message)
        }
        return { servers: need(deps.code).servers() }
      }
      case 'DELETE code/:id': {
        // `/v1/code/servers?name=…`
        if (id !== 'servers' || !query.name) throw new ApiError(404, 'NOT_FOUND', 'Not found.')
        need(deps.code).removeServer(query.name)
        return { servers: need(deps.code).servers() }
      }
      case 'GET documents':
        // The Library's Recent list comes with it (decisions §86.8).
        return {
          folders: need(deps.documents).status(),
          recent: need(deps.documents).recent(Number(query.recent) || 30)
        }
      case 'PUT documents': {
        const path = field(body, 'path')
        if (typeof path !== 'string') throw new ApiError(400, 'BAD_REQUEST', 'Which folder?')
        const flag = (name: string): boolean | undefined => {
          const v = field(body, name)
          if (v === undefined) return undefined
          if (typeof v !== 'boolean')
            throw new ApiError(400, 'BAD_REQUEST', `"${name}" is true or false.`)
          return v
        }
        try {
          need(deps.documents).setFolder(path, {
            indexed: flag('indexed'),
            readOnly: flag('readOnly'),
            localOnly: flag('localOnly')
          })
        } catch (error) {
          throw new ApiError(400, 'BAD_REQUEST', (error as Error).message)
        }
        return { folders: need(deps.documents).status() }
      }
      case 'POST documents/:id': {
        // `/v1/documents/reindex` and `/v1/documents/search` (to try a search in the window).
        if (id === 'reindex') {
          const path = field(body, 'path')
          void need(deps.documents).reindex(
            typeof path === 'string' ? path : undefined,
            field(body, 'full') === true
          )
          return { ok: true }
        }
        if (id === 'search') {
          const query = field(body, 'query')
          if (typeof query !== 'string' || !query.trim())
            throw new ApiError(400, 'BAD_REQUEST', 'Search for something.')
          return { hits: await need(deps.documents).search(query, { limit: 10 }) }
        }
        throw new ApiError(404, 'NOT_FOUND', 'Not found.')
      }
      case 'GET setup':
        return {
          ...(await need(deps.setup).state()),
          notifications: deps.notifications?.get() ?? true,
          limits: deps.limits?.get(),
          creditsToday: deps.limits?.creditsToday(),
          awake: deps.awake?.get(),
          takeover: deps.takeover?.get(),
          rules: deps.rules?.get()
        }
      case 'PUT limits':
        try {
          need(deps.limits).set(checkLimits(body))
        } catch (error) {
          if (error instanceof LimitError) throw new ApiError(400, 'BAD_REQUEST', error.message)
          throw error
        }
        return { limits: need(deps.limits).get() }
      case 'GET library':
      case 'PUT library':
      case 'DELETE library':
      case 'DELETE library/:id': {
        const lib = need(deps.library)
        if (key === 'PUT library') {
          const on = field(body, 'on')
          const days = field(body, 'freshDays')
          lib.setSettings({
            ...(typeof on === 'boolean' ? { on } : {}),
            ...(days === 1 || days === 7 || days === 30 ? { freshDays: days } : {})
          })
        }
        if (key.startsWith('DELETE')) {
          if (id) lib.remove(id)
          else lib.clear()
        }
        return {
          settings: lib.settings(),
          stats: lib.stats(),
          pages: lib.list({ query: query.q ?? '', limit: 100 })
        }
      }
      case 'PUT rules':
        try {
          need(deps.rules).set(checkRules(body))
        } catch (error) {
          if (error instanceof RuleError) throw new ApiError(400, 'BAD_REQUEST', error.message)
          throw error
        }
        return { rules: need(deps.rules).get() }
      case 'GET computer-settings':
        return need(deps.computerSettings).view()
      // The latest computer-use task's timing table (decisions §100.9): times and command names.
      case 'GET computer-timings':
        return { latest: need(deps.computerTimings).latest() }
      case 'PUT computer-settings':
        try {
          return { settings: await need(deps.computerSettings).change(checkChange(body)) }
        } catch (error) {
          if (error instanceof ComputerSettingsError)
            throw new ApiError(400, 'BAD_REQUEST', error.message)
          throw error
        }
      case 'PUT takeover': {
        const mode = field(body, 'mode')
        if (mode !== 'auto' && mode !== 'ask' && mode !== 'never')
          throw new ApiError(400, 'BAD_REQUEST', '"mode" is auto, ask or never.')
        need(deps.takeover).set(mode)
        return { mode }
      }
      // What would run without AI, while the user types; nothing runs here.
      case 'POST actions': {
        const text = field(body, 'text')
        const match = typeof text === 'string' ? (deps.actions?.match(text) ?? null) : null
        return { action: match ? { id: match.id, title: match.title, ai: match.ai } : null }
      }
      case 'PUT awake': {
        const mode = field(body, 'mode')
        if (!isAwakeMode(mode))
          throw new ApiError(400, 'BAD_REQUEST', '"mode" is off, tasks, plugged or always.')
        need(deps.awake).set(mode)
        return { mode }
      }
      case 'PUT notifications': {
        const on = field(body, 'on')
        if (typeof on !== 'boolean')
          throw new ApiError(400, 'BAD_REQUEST', '"on" is true or false.')
        need(deps.notifications).set(on)
        return { on }
      }
      case 'POST tasks/:id/resume':
        return { task: runtime.resume(id!, 'you asked') }
      // The icon column's pins and their order (decisions §86.4): a preference, like the others here.
      case 'GET rail':
        return { pins: need(deps.setup).rail() }
      case 'PUT rail':
        return { pins: need(deps.setup).setRail(cleanPins(field(body, 'pins'))) }
      // `/v1/setup/health` reads as an id here.
      case 'POST setup/:id':
        if (id !== 'health') throw new ApiError(404, 'NOT_FOUND', 'Not found.')
        return need(deps.setup).runHealth()
      case 'PUT setup': {
        const interests = field(body, 'interests')
        const done = field(body, 'done')
        const allowed = ['everyday', 'documents', 'research', 'apps', 'marketing']
        if (
          interests !== undefined &&
          (!Array.isArray(interests) || !interests.every((i) => allowed.includes(i as string)))
        )
          throw new ApiError(400, 'BAD_REQUEST', `Interests are some of: ${allowed.join(', ')}.`)
        if (done !== undefined && typeof done !== 'boolean')
          throw new ApiError(400, 'BAD_REQUEST', '"done" is true or false.')
        need(deps.setup).save({
          interests: interests as SetupInterest[] | undefined,
          done: done as boolean | undefined
        })
        return need(deps.setup).state()
      }
      case 'GET data-recovery':
        return { recovery: deps.dataRecovery?.notice() ?? null }
      case 'DELETE data-recovery':
        need(deps.dataRecovery).dismiss()
        return { ok: true }
      case 'GET reports': {
        const reports = need(deps.reports)
        return { mode: reports.mode(), reports: reports.list(), errors: reports.recentErrors() }
      }
      case 'PUT reports': {
        const reports = need(deps.reports)
        return { mode: reports.setMode(field(body, 'mode')) }
      }
      case 'POST reports': {
        const errorRef = field(body, 'errorRef')
        const feature = field(body, 'feature')
        return {
          report: need(deps.reports).draft({
            errorRef: typeof errorRef === 'string' ? errorRef : undefined,
            feature: typeof feature === 'string' ? feature : undefined
          })
        }
      }
      case 'POST report-crash':
        // Asked once by a window as it connects: a crash it missed (19.1).
        return { crash: need(deps.reports).takeCrash() }
      case 'POST reports/:id/send':
        return { report: await need(deps.reports).send(id!, String(field(body, 'note') ?? '')) }
      case 'DELETE reports/:id':
        need(deps.reports).discard(id!)
        return { ok: true }
      case 'GET search':
        return { settings: deps.search?.get() ?? DEFAULT_SEARCH_SETTINGS }
      case 'PUT search': {
        const next = cleanSearchSettings(body)
        need(deps.search).set(next)
        return { settings: next }
      }
      case 'GET artifacts':
        return {
          artifacts: need(deps.artifacts).list({
            query: query.q || undefined,
            taskId: query.taskId || undefined
          })
        }
      case 'POST artifacts':
        return {
          artifact: need(deps.artifacts).create({
            taskId: null,
            kind: field(body, 'kind') as string,
            title: field(body, 'title') as string,
            content: field(body, 'content') as string,
            author: 'you'
          })
        }
      case 'GET artifacts/:id':
        return need(deps.artifacts).get(id!)
      case 'GET artifacts/:id/version':
        return { version: need(deps.artifacts).version(id!, Number(query.v)) }
      case 'PUT artifacts/:id': {
        const content = field(body, 'content')
        const title = field(body, 'title')
        return {
          artifact: need(deps.artifacts).update(id!, {
            content: typeof content === 'string' ? content : undefined,
            title: typeof title === 'string' ? title : undefined,
            author: 'you',
            note: 'Your edit'
          })
        }
      }
      case 'POST artifacts/:id/restore':
        return {
          artifact: need(deps.artifacts).restore(id!, Number(field(body, 'version')), 'you')
        }
      case 'DELETE artifacts/:id': {
        const store = need(deps.artifacts)
        const shareId = store.shareId(id!)
        // A deleted artifact doesn't stay shared.
        if (shareId) await need(deps.shares).unshare(shareId)
        store.remove(id!)
        return { ok: true }
      }
      case 'GET artifacts/:id/export': {
        const store = need(deps.artifacts)
        const detail = store.get(id!)
        const version = query.v ? store.version(id!, Number(query.v)) : detail.current
        const format = query.format as ExportFormat
        if (!FORMATS[detail.artifact.kind].includes(format))
          throw new ApiError(
            400,
            'BAD_REQUEST',
            `A ${detail.artifact.kind} can't be downloaded as .${format}.`
          )
        const file = await convert(detail.artifact, version.content, format)
        return { name: file.name, mime: file.mime, base64: file.data.toString('base64') }
      }
      case 'POST artifacts/:id': {
        // `/v1/artifacts/zip`: several artifacts (or versions) as one ZIP (17.21, 17.22).
        if (id !== 'zip') throw new ApiError(404, 'NOT_FOUND', 'Not found.')
        const store = need(deps.artifacts)
        const raw = field(body, 'items')
        if (!Array.isArray(raw) || !raw.length || raw.length > 50)
          throw new ApiError(400, 'BAD_REQUEST', 'Choose between 1 and 50 artifacts.')
        const items = raw.map((entry) => {
          const artifactId = String(field(entry, 'id') ?? '')
          const v = field(entry, 'version')
          const detail = store.get(artifactId)
          const version = typeof v === 'number' ? store.version(artifactId, v) : detail.current
          return {
            artifact: detail.artifact,
            content: version.content,
            version: version.version !== detail.artifact.version ? version.version : undefined
          }
        })
        const zip = await zipArtifacts(items, field(body, 'every') === true)
        const name =
          items.length === 1
            ? `${items[0].artifact.title.replace(/[<>:"/\\|?*]+/g, ' ').trim() || 'Artifact'}.zip`
            : `Titan117 artifacts (${items.length}).zip`
        return { name, base64: zip.toString('base64') }
      }
      case 'POST artifacts/:id/share': {
        const store = need(deps.artifacts)
        const { artifact } = store.get(id!)
        const html = field(body, 'html')
        if (typeof html !== 'string' || !html)
          throw new ApiError(400, 'BAD_REQUEST', 'Nothing to share.')
        const old = store.shareId(id!)
        const shared = await need(deps.shares).share({
          title: artifact.title,
          kind: artifact.kind,
          html
        })
        // Sharing again gives a new link and removes the old one's snapshot.
        if (old)
          await need(deps.shares)
            .unshare(old)
            .catch(() => undefined)
        return { artifact: store.setShare(id!, shared) }
      }
      case 'GET artifacts/:id/comments':
      case 'POST artifacts/:id/comments': {
        const shareId = need(deps.artifacts).shareId(id!)
        if (!shareId) throw new ApiError(400, 'BAD_REQUEST', 'This artifact is not shared.')
        const op = field(body, 'op')
        const comments = await need(deps.shares).comments(
          shareId,
          op === 'reply'
            ? { op: 'reply', text: String(field(body, 'text') ?? '') }
            : op === 'hide'
              ? {
                  op: 'hide',
                  commentId: String(field(body, 'commentId') ?? ''),
                  hidden: field(body, 'hidden') === true
                }
              : { op: 'list' }
        )
        return { comments }
      }
      case 'DELETE artifacts/:id/share': {
        const store = need(deps.artifacts)
        const shareId = store.shareId(id!)
        if (shareId) await need(deps.shares).unshare(shareId)
        return { artifact: store.setShare(id!, null) }
      }
      default:
        return null
    }
  }

  /** An effort from the window: one of ours, `null` for the model's own, or left out. */
  function effortOf(body: unknown): Effort | null | undefined {
    const value = field(body, 'effort')
    if (value === undefined) return undefined
    if (value === null || value === '') return null
    if (!isEffort(value)) throw new ApiError(400, 'BAD_REQUEST', 'Effort is low, medium or high.')
    return value
  }

  /** An environment from the window: its id, `null` for every allowed folder, or left out. */
  function environmentOf(body: unknown): string | null | undefined {
    const value = field(body, 'environment')
    if (value === undefined) return undefined
    if (value === null || value === '') return null
    if (!isEnvironmentId(value)) throw new ApiError(400, 'BAD_REQUEST', 'Which environment?')
    return value
  }

  function modelId(value: unknown): string {
    const prefixes = [LOCAL_MODEL_PREFIX, CLOUD_MODEL_PREFIX, ...Object.values(OWN_KEY_PREFIXES)]
    if (typeof value !== 'string' || !prefixes.some((p) => value.startsWith(p)))
      throw new ApiError(400, 'BAD_REQUEST', 'Choose a model first.')
    return value
  }

  async function route({
    method,
    path,
    body,
    query = {},
    scriptTask
  }: ApiRequest): Promise<unknown> {
    const parts = path
      .split('/')
      .filter(Boolean)
      .map((p) => decodeURIComponent(p))
    if (parts[0] !== 'v1') throw new ApiError(404, 'NOT_FOUND', 'Not found.')
    const [, area, first, second] = parts
    // Sync's routes name their kind first (`sync/apps/<app>`, `sync/tasks`; decisions §65, §68):
    // the general pattern would read `apps` as an id and none of them would match.
    const isSync = area === 'sync' && !!first
    const id = isSync ? second : first
    const action = isSync ? parts[4] : second
    const key = isSync
      ? `${method} sync/${first}${second ? '/:id' : ''}${parts[4] ? `/${parts[4]}` : ''}`
      : `${method} ${area}${id ? '/:id' : ''}${action ? `/${action}` : ''}`

    // A script's token reaches only its own task's tools, through the permission layer.
    if (scriptTask || key === 'POST tool-calls') {
      if (!scriptTask || key !== 'POST tool-calls' || !deps.scriptCall)
        throw new ApiError(403, 'FORBIDDEN', 'Not allowed.')
      const outcome = await deps.scriptCall(
        scriptTask,
        field(body, 'name') as string,
        field(body, 'input') ?? {}
      )
      return { ok: outcome.status === 'done', status: outcome.status, output: outcome.output }
    }

    // The Skills screen (decisions §81): its routes live with the skill store.
    if (area === 'skill-library' && deps.skills) {
      const library = skillLibraryRoute(deps.skills, method, parts.slice(1), body)
      if (library !== null) return library
    }
    // Avatars for your chats: settings from the window, like the icon column's pins.
    if (area === 'avatars' && deps.avatars) {
      try {
        const answer = avatarRoute(deps.avatars, method, parts.slice(1), body)
        if (answer !== null) return answer
      } catch (error) {
        if (error instanceof AvatarError)
          throw new ApiError(
            error.status,
            error.status === 404 ? 'NOT_FOUND' : 'BAD_REQUEST',
            error.message
          )
        throw error
      }
    }
    const extra = await phase3(key, id, body, query)
    if (extra !== null) return extra
    const more = await phase4(key, id, body, query)
    if (more !== null) return more

    const team = await agentRoutes(key, id, body, query)
    if (team !== null) return team

    const learned = await recipeRoutes(key, id, body)
    if (learned) return learned
    const auto = await automationRoutes(key, id, body)
    if (auto !== null) return auto

    const market = await marketingRoutes(key, id, body)
    if (market !== null) return market

    switch (key) {
      case 'GET state': {
        const tasks = store.listTasks()
        const state: EngineState = {
          apiVersion: LOCAL_API_VERSION,
          appVersion: deps.appVersion,
          folders: settings.folders(),
          defaultModel: settings.defaultModel(),
          cloudKey: settings.cloudKey(),
          online: settings.online(),
          cloudVia: settings.cloudVia(),
          ownKeys: settings.ownKeys(),
          hardware: local.hardware(),
          localProblem: local.problem(),
          localChecking: local.checking(),
          tasks,
          lastTexts: store.lastTexts(tasks.map((t) => t.id)),
          usage: store.usage(tasks.filter((t) => !t.parentId).map((t) => t.id)),
          environments: deps.environments?.list() ?? [],
          approvals: store.listApprovals({ status: 'pending' }),
          localModels: await local.list()
        }
        return state
      }

      case 'POST tasks': {
        // The shell's remote bridge says when a paired device or a chat started it (decisions
        // §89.6); the mark is set before the task's first step can reach a tool.
        const from = field(body, 'startedFrom')
        const started = (task: Task): { task: Task; remembered?: Memory } => {
          if (from === 'device' || from === 'chat') {
            store.markStartedFrom(task.id, from)
            return { task: store.getTask(task.id) ?? task }
          }
          // Spoken after the talk key, at the laptop (decisions §92.7): the plan card will
          // show these words. Set before the task's first step can reach a tool.
          if (field(body, 'heard') === true && typeof field(body, 'text') === 'string')
            permissions.heard(task.id, field(body, 'text') as string)
          const remembered = rememberStated(task, field(body, 'text'))
          return remembered ? { task, remembered } : { task }
        }
        // Show me how (decisions §92.6): chosen in the composer, or asked for in words
        // ("show me how to…"). At the laptop only: the drawings are on its screen.
        const text = field(body, 'text')
        const remote = from === 'device' || from === 'chat'
        if (field(body, 'mode') === 'guide' && remote)
          throw new ApiError(400, 'BAD_REQUEST', GUIDE_LAPTOP_ONLY)
        const guide =
          !remote &&
          (field(body, 'mode') === 'guide' ||
            (field(body, 'mode') !== 'research' && typeof text === 'string' && isGuideAsk(text)))
        // A simple request to Titan runs free, unless the user wants AI (decisions §73).
        const agent = field(body, 'agent')
        const forTitan = agent === undefined || agent === TITAN
        const hasPictures = Array.isArray(field(body, 'pictures'))
        if (
          typeof text === 'string' &&
          forTitan &&
          !hasPictures &&
          field(body, 'mode') !== 'research' &&
          !guide &&
          field(body, 'free') !== false
        ) {
          const match = deps.actions?.match(text)
          if (match) {
            const model = field(body, 'model')
            return started(match.start(model ? modelId(model) : null))
          }
        }
        const model = modelId(field(body, 'model'))
        const pictures = await picturesFor(body, model)
        return started(
          runtime.start(
            field(body, 'text') as string,
            model,
            guide ? 'guide' : field(body, 'mode') === 'research' ? 'research' : 'normal',
            typeof field(body, 'agent') === 'string' ? (field(body, 'agent') as string) : undefined,
            pictures,
            // Spoken with the talk key at the laptop (decisions §99): a task for the user's
            // own desktop apps. Never from a paired device or a chat. The language the user
            // chose to speak goes into its prompt (decisions §100.8).
            {
              desktop: !remote && field(body, 'computer') === true,
              // Chosen in the chat, at the laptop (decisions §102): never from a paired device.
              ...(!remote && effortOf(body) ? { effort: effortOf(body) } : {}),
              ...(!remote && environmentOf(body) ? { environment: environmentOf(body) } : {}),
              ...(spokenLanguage(field(body, 'language'))
                ? { language: spokenLanguage(field(body, 'language'))!.name }
                : {})
            }
          )
        )
      }

      case 'GET tasks/:id': {
        const task = store.getTask(id)
        if (!task) throw new ApiError(404, 'NOT_FOUND', 'No such task.')
        const detail: TaskDetail = {
          task,
          messages: store.listMessages(id),
          compactions: store.listCompactions(id),
          approvals: store.listApprovals({ taskId: id }),
          activity: store.listActivity(id),
          // Parts handed to other agents and the messages between them (4.6, 4.7).
          parts: store.listParts(id),
          talk: store
            .listAgentMessages(task.parentId ?? id)
            .filter((m) => !task.parentId || m.taskId === id)
        }
        return detail
      }

      case 'POST tasks/:id/messages': {
        const model = field(body, 'model')
        const chosen = model ? modelId(model) : store.getTask(id)?.model
        const pictures = chosen ? await picturesFor(body, chosen) : []
        const task = runtime.send(
          id,
          field(body, 'text') as string,
          model ? modelId(model) : undefined,
          pictures,
          effortOf(body) !== undefined ? { effort: effortOf(body) } : {}
        )
        // Only a task started at the laptop: a paired device's or a chat's words aren't kept.
        const remembered = task.startedFrom ? null : rememberStated(task, field(body, 'text'))
        return remembered ? { task, remembered } : { task }
      }

      // "Compact" on the context meter (decisions §107.3): the chat's own model summarises
      // the older messages. Paid like any step, so it is refused without credits. No remote
      // command reaches it (remote-commands.ts): a paired device or a chat doesn't spend on it.
      case 'POST tasks/:id/compact': {
        if (!store.getTask(id)) throw new ApiError(404, 'NOT_FOUND', 'No such task.')
        return { compaction: await runtime.compact(id) }
      }

      // The context meter (decisions §98): what the task's last model call carried, measured.
      case 'GET tasks/:id/context':
        if (!store.getTask(id)) throw new ApiError(404, 'NOT_FOUND', 'No such task.')
        return { parts: runtime.contextParts(id) }

      // The chat's own settings (decisions §102): its agent, its effort and its environment,
      // changed by the user in the window, between turns. No tool and no remote command.
      case 'PUT tasks/:id/agent': {
        const agent = field(body, 'agent')
        if (typeof agent !== 'string' || !agent.trim())
          throw new ApiError(400, 'BAD_REQUEST', 'Which agent?')
        return { task: runtime.setAgent(id, agent.trim(), { by: 'user' }) }
      }

      case 'PUT tasks/:id/choices': {
        const effort = effortOf(body)
        const environment = environmentOf(body)
        return {
          task: runtime.setChoices(id, {
            ...(effort !== undefined ? { effort } : {}),
            ...(environment !== undefined ? { environment } : {})
          })
        }
      }

      // The user wants Titan's browser back while the task waits for them (decisions §102.7).
      case 'POST tasks/:id/browser': {
        if (!store.getTask(id)) throw new ApiError(404, 'NOT_FOUND', 'No such task.')
        if (!runtime.isRunning(id))
          throw new ApiError(409, 'CONFLICT', 'This task isn’t waiting in the browser now.')
        return permissions.showBrowser(id)
      }

      case 'GET environments':
        return { environments: need(deps.environments).list() }
      case 'POST environments':
      case 'PUT environments/:id':
        try {
          const saved = need(deps.environments).save(key === 'POST environments' ? null : id, body)
          return { environment: saved, environments: need(deps.environments).list() }
        } catch (error) {
          if (error instanceof EnvironmentError)
            throw new ApiError(400, 'BAD_REQUEST', error.message)
          throw error
        }
      case 'DELETE environments/:id':
        need(deps.environments).remove(id)
        return { environments: need(deps.environments).list() }

      case 'POST tasks/:id/cancel':
        if (!store.getTask(id)) throw new ApiError(404, 'NOT_FOUND', 'No such task.')
        runtime.cancel(id)
        return { ok: true }

      case 'POST computer-talk': {
        // The talk key (decisions §92.7): Titan's mark on the screen shows listening while
        // the window records. It can't stay on by mistake: it goes off by itself.
        const on = field(body, 'listening') === true
        if (listeningOff) clearTimeout(listeningOff)
        listeningOff = null
        permissions.computerListening(on)
        if (on) {
          listeningOff = setTimeout(() => permissions.computerListening(false), LISTENING_MS)
          listeningOff.unref?.()
        }
        return { ok: true }
      }

      case 'POST approvals/:id': {
        const answer = field(body, 'answer')
        // "Show me first" on a computer-use plan card (decisions §92.5): this API is the
        // laptop's own window, the only place it can be chosen.
        if (answer === 'preview') {
          permissions.showFirst(id)
          return { ok: true }
        }
        if (answer !== 'approve' && answer !== 'always' && answer !== 'deny')
          throw new ApiError(400, 'BAD_REQUEST', 'Answer approve, always or deny.')
        // The local API is the laptop's own window. Remote answers will come
        // through the cloud bridge (phase 15) marked as remote.
        permissions.answer(id, answer as ApprovalAnswer, 'window', field(body, 'choice'))
        return { ok: true }
      }

      // Remote control (decisions §64): what a paired phone, browser or chat may see,
      // asked by the shell's remote bridge. Approvals say whether they're laptop-only.
      case 'GET remote':
        return {
          tasks: store
            .listTasks()
            .filter((t) => !t.parentId)
            .slice(0, 20),
          approvals: store.listApprovals({ status: 'pending' }).map((a) => ({
            id: a.id,
            taskId: a.taskId,
            tool: a.tool,
            summary: a.summary,
            laptopOnly: permissions.laptopOnly(a.id),
            secondFactor: permissions.secondFactorAllowed(a.id)
          }))
        }

      // A follow-up from a paired device (decisions §70.2). The task's "always" answers,
      // given on the laptop, don't carry over: otherwise a reply could use a laptop-only
      // tool the window had allowed for this task.
      case 'POST remote-messages/:id': {
        const target = store.getTask(id)
        if (!target) throw new ApiError(404, 'NOT_FOUND', 'No such task.')
        if (target.parentId)
          throw new ApiError(400, 'BAD_REQUEST', 'Reply in the task this part belongs to.')
        // An instant phrase (decisions §90.8) is for the laptop's own window: a paired
        // device's message to a working task is refused as it always was.
        if (runtime.isRunning(id))
          throw new ApiError(409, 'CONFLICT', 'This task is still working. Stop it or wait.')
        // Show me how looks at the laptop's screen and draws on it (decisions §92.6).
        if (target.mode === 'guide') throw new ApiError(400, 'BAD_REQUEST', GUIDE_LAPTOP_ONLY)
        const task = runtime.send(id, field(body, 'text') as string)
        // `send` refuses a running task, and its first step can't reach a tool before this.
        store.clearAllows(id)
        return { task }
      }

      // What Titan asks about and holds back from. Only the window changes it: there is no
      // tool and no remote command for it.
      case 'GET protections':
        return {
          protections: need(deps.protections).get(),
          // Whether to say once what changed, to someone who had the app before (§93.5).
          notice: need(deps.protections).notice()
        }

      case 'POST protections-notice':
        need(deps.protections).noticed()
        return { ok: true }

      case 'PUT protections': {
        const change = checkProtections(body)
        if (!change) throw new ApiError(400, 'BAD_REQUEST', 'Each protection is on or off.')
        need(deps.protections).set({ ...need(deps.protections).get(), ...change })
        return { protections: need(deps.protections).get() }
      }

      // The laptop's own switches for those categories; only the window changes them.
      case 'GET remote-settings':
        return { secondFactor: need(deps.remoteSecondFactor).get() }

      case 'PUT remote-settings': {
        const next = field(body, 'secondFactor')
        if (!Array.isArray(next) || next.some((c) => c !== 'external' && c !== 'commands'))
          throw new ApiError(400, 'BAD_REQUEST', 'Categories are external and commands.')
        need(deps.remoteSecondFactor).set([...new Set(next as string[])])
        return { secondFactor: need(deps.remoteSecondFactor).get() }
      }

      // An answer from a paired device or a chat: never "always", and never to a
      // laptop-only approval (the permission layer refuses those, guardrails §9).
      case 'POST remote-approvals/:id': {
        const answer = field(body, 'answer')
        if (answer !== 'approve' && answer !== 'deny')
          throw new ApiError(400, 'BAD_REQUEST', 'Answer approve or deny.')
        // The shell checked Convex's signed proof of a fresh second factor (decisions §65.7);
        // the permission layer still accepts it only for a category switched on here, or for
        // the plan card of a computer-use task a paired device started (decisions §89.6).
        permissions.answer(
          id,
          answer,
          field(body, 'secondFactor') === true ? 'remote-second-factor' : 'remote'
        )
        return { ok: true }
      }

      // Sync between laptops (decisions §65): plain records for the shell, which seals them.
      case 'GET sync/apps':
        return { apps: need(deps.syncData).apps() }

      case 'GET sync/apps/:id':
        return need(deps.syncData).entriesSince(
          id,
          Math.max(0, Number(query.since) || 0),
          Math.min(1000, Math.max(1, Number(query.limit) || 500))
        )

      case 'POST sync/apps/:id': {
        const entries = field(body, 'entries')
        if (!Array.isArray(entries)) throw new ApiError(400, 'BAD_REQUEST', 'Send entries.')
        if (!need(deps.syncData).apps().includes(id))
          throw new ApiError(404, 'NOT_FOUND', 'That app isn’t in this laptop’s sidebar.')
        return need(deps.syncData).apply(id, entries)
      }

      // Teams (decisions §68.13): the shell asks; the user's click on the Team screen is behind each one.
      case 'PUT sync/read-only': {
        const next = field(body, 'apps')
        if (!next || typeof next !== 'object') throw new ApiError(400, 'BAD_REQUEST', 'Send apps.')
        const clean: Record<string, string> = {}
        for (const [app, team] of Object.entries(next as Record<string, unknown>))
          if (/^[a-z0-9-]{1,60}$/.test(app) && typeof team === 'string')
            clean[app] = team.slice(0, 60)
        need(deps.syncData).setReadOnly(clean)
        return { apps: need(deps.syncData).readOnly() }
      }
      case 'GET sync/apps/:id/pack':
        try {
          return { bundle: need(deps.syncData).pack(id!) }
        } catch (error) {
          if (error instanceof TeamShareError || error instanceof AppError)
            throw new ApiError(400, 'BAD_REQUEST', error.message)
          throw error
        }
      case 'POST sync/unpack': {
        const folder = field(body, 'folder')
        if (typeof folder !== 'string' || !folder)
          throw new ApiError(400, 'BAD_REQUEST', 'Pick a folder.')
        try {
          return await need(deps.syncData).unpack(field(body, 'bundle'), folder)
        } catch (error) {
          if (error instanceof TeamShareError || error instanceof AppError)
            throw new ApiError(400, 'BAD_REQUEST', error.message)
          throw error
        }
      }

      case 'GET sync/tasks':
        return {
          tasks: store.syncedTasksSince(
            Math.max(0, Number(query.since) || 0),
            Math.min(50, Math.max(1, Number(query.limit) || 10))
          )
        }

      case 'POST sync/tasks': {
        const tasks = field(body, 'tasks')
        const from = field(body, 'from')
        if (!Array.isArray(tasks) || typeof from !== 'string')
          throw new ApiError(400, 'BAD_REQUEST', 'Send tasks and where they come from.')
        let applied = 0
        for (const t of tasks.slice(0, 200))
          if (store.importSyncedTask(t as SyncedTask, from)) applied++
        return { applied }
      }

      case 'GET models':
        return {
          local: await local.list(),
          cloud: await router.cloudModels().catch(() => []),
          own: await router.ownKeyModels(),
          cloudKey: settings.cloudKey()
        }

      case 'POST models/:id/download':
        // Not awaited: progress arrives as events.
        local.download(id).catch((error) => {
          if (!(error instanceof Error && error.name === 'AbortError'))
            log.capture('model-download', error, { model: id })
        })
        return { ok: true }

      case 'POST models/:id/cancel':
        await local.cancelDownload(id)
        return { ok: true }

      case 'DELETE models/:id':
        await local.remove(id)
        return { ok: true }

      case 'POST estimate': {
        const model = modelId(field(body, 'model'))
        const taskId = field(body, 'taskId')
        const text = field(body, 'text')
        const history =
          typeof taskId === 'string' ? store.listMessages(taskId).map((m) => m.message) : []
        return router.estimate(
          model,
          [...forModel(history), { role: 'user', text: typeof text === 'string' ? text : '' }],
          systemPrompt(settings.folders())
        )
      }

      case 'PUT settings': {
        const model = field(body, 'defaultModel')
        settings.setDefaultModel(model === null ? null : modelId(model))
        return { defaultModel: settings.defaultModel() }
      }

      default:
        throw new ApiError(404, 'NOT_FOUND', 'Not found.')
    }
  }

  return async (request) => {
    try {
      return { status: 200, body: await route(request) }
    } catch (error) {
      if (error instanceof ApiError)
        return { status: error.status, body: { error: error.code, message: error.message } }
      if (error instanceof RuntimeError || error instanceof ApprovalError)
        return { status: STATUS[error.code], body: { error: error.code, message: error.message } }
      if (
        error instanceof ModelError ||
        error instanceof MemoryError ||
        error instanceof AppNoteError ||
        error instanceof SkillError ||
        error instanceof ConnectorError ||
        error instanceof SearchError ||
        error instanceof ConvertError ||
        error instanceof ShareError ||
        error instanceof ReportError ||
        error instanceof AppError ||
        error instanceof GitError ||
        error instanceof NodeDownloadError ||
        error instanceof AndroidError ||
        error instanceof PermissionError ||
        error instanceof AgentError ||
        error instanceof CompareError ||
        error instanceof AutomationError ||
        error instanceof RecipeError ||
        error instanceof MarketingError ||
        error instanceof AddonError ||
        error instanceof SourceError ||
        error instanceof SandboxError
      )
        return { status: 400, body: { error: 'BAD_REQUEST', message: error.message } }
      if (error instanceof ArtifactError)
        return {
          status: error.code === 'NOT_FOUND' ? 404 : 400,
          body: { error: error.code, message: error.message }
        }
      const ref = log.capture('api', error, { method: request.method, path: request.path })
      return {
        status: 500,
        body: { error: 'INTERNAL', message: `Something went wrong (ref ${ref.slice(0, 8)}).` }
      }
    }
  }
}
