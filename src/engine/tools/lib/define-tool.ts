/**
 * `defineTool` is the only way to make a tool (guardrails §4). A tool
 * declares what it needs and how risky it is; the permission layer gives it
 * exactly that and nothing else. A tool never imports `fs`, `child_process`
 * or the network itself: ESLint blocks those outside the building blocks.
 */
import type { Risk, StepControl } from '../../../shared/protocol'
import type { FileAccess } from '../../lib/folders'
import type { ShellAccess } from '../../lib/shell'
import type { TaskNet } from '../../lib/web'
import type { BrowserAccess } from '../../lib/browser'
import type { MemoryAccess } from '../../memory'
import type { SkillAccess } from '../../lib/skills'
import type { RecordAccess } from '../../records'
import type { SpeechAccess } from '../../lib/speech'
import type { SearchAccess } from '../../lib/search'
import type { Page } from '../../lib/read'
import type { ArtifactAccess } from '../../artifacts'
import type { ComputerAccess, ComputerPicture } from '../../lib/computer/service'

/** A small JSON schema: what models are told and what input is checked against. */
export interface ParamSchema {
  type: 'object'
  properties: Record<
    string,
    {
      type: 'string' | 'number' | 'boolean' | 'object' | 'array'
      description: string
      enum?: string[]
      /** A connector's property with a type we don't check (a union): passed through. */
      unchecked?: boolean
    }
  >
  required: string[]
}

export interface ToolPermissions {
  /** Access to the folders the user allowed. Without it, `ctx.files` refuses. */
  folders?: 'read' | 'write'
  /** Web requests through the task's network policy (security.md A3). */
  network?: boolean
  /** Commands in the sandboxed shell (feature 3.8). */
  shell?: boolean
  /** The browser (feature 3.10). */
  browser?: boolean
  /** The user's desktop apps: seeing them and using the mouse and keyboard (8.8, decisions §89). */
  computer?: boolean
  /** Memory: reading it, or also saving to it (features 3.2-3.4). */
  memory?: 'read' | 'write'
  /** Learned skills (feature 3.5). */
  skills?: 'read' | 'write'
  /** Records of past tasks (feature 3.13). */
  records?: boolean
  /** Speech to text and text to speech (feature 3.14). */
  speech?: boolean
  /** Web search through the user's chosen source (features 16.1-16.3). */
  search?: boolean
  /** Artifacts: reading them, or also making and changing them (§17). */
  artifacts?: 'read' | 'write'
  /** The document folders' index (§7). */
  documents?: boolean
  /** The coding engine, in a project folder (§13, decisions §53). */
  code?: boolean
  /** Git in a repository inside the allowed folders: looking, or also changing (13.7). */
  git?: 'read' | 'write'
  /** Commands on the user's own servers over SSH (3.15). */
  servers?: boolean
  /** The app builder's projects: create, check, preview, versions (§6, decisions §56). */
  apps?: boolean
  /** Sidebar apps' data (6.11): reading it, or also changing it and adding apps (decisions §58). */
  sidebar?: 'read' | 'write'
  /** Other agents (decisions §59): handing them parts of a task, or also making new agents. */
  team?: 'delegate' | 'build'
  /** Images and video through OpenRouter, which cost credits (2.7, decisions §59.10). */
  media?: boolean
  /** Site checks for QA and SEO: the audit crawler, QA runs, PageSpeed, AI visibility (5.2, 5.8; decisions §60). */
  sites?: boolean
  /** Schedules, web watches and recordings (phase 13, decisions §61): reading them, or also making, checking and running them. */
  automation?: 'read' | 'write'
  /** The brand kit, the content calendar and the promo video (phase 14, decisions §62): reading, or also saving and making. */
  marketing?: 'read' | 'write'
  /**
   * The security-testing agent (decisions §103, §104): `scan` for the defensive
   * tools (blue team: scan, recon, report) and `active` for the offensive ones
   * (red team: ownership verification and active credentialed testing). Without
   * it, `ctx.security` refuses. The `active` tools also need `network`.
   */
  security?: 'scan' | 'active'
  /**
   * Add-ons (phase 16, decisions §66): `run` for a tool an add-on brings (it runs
   * in the add-on sandbox), `manage` for inspecting, installing and rolling back
   * add-ons, which only Titan does.
   */
  addons?: 'run' | 'manage'
  /**
   * The chat itself (decisions §108): showing a visual made of checked data, or asking the
   * user a question. It reaches no file, network or program, so every agent has it; a part
   * handed to another agent doesn't (its chat isn't on screen).
   */
  chat?: boolean
}

/** The brand kit, posts and the promo video (15.1-15.4, 5.1; decisions §62). Nothing here posts anywhere. */
export interface MarketingAccess {
  brand(): import('../../lib/marketing/brand').MarketingBrand | null
  /** Checked and saved; what isn't given keeps its last value. */
  saveBrand(input: unknown): import('../../lib/marketing/brand').MarketingBrand
  /** A site read in the laptop's browser, every request through the task's network policy. */
  readSite(
    urls: string[],
    options?: { screenshots?: boolean }
  ): Promise<import('../../lib/marketing/brand').SiteBrand>
  /** A picture of a named part of a page, or of the whole page, through the task's network policy. */
  capturePart(
    url: string,
    options?: { part?: string; size?: 'desktop' | 'phone' }
  ): Promise<import('../../lib/marketing/brand').PartShot>
  /** Click through a page, a picture of each state, through the task's network policy. */
  walkPage(
    url: string,
    steps: import('../../lib/marketing/brand').WalkStep[]
  ): Promise<import('../../lib/marketing/brand').PageWalk>
  /** The shape of a video file (decisions §117.8): read on this laptop, no model, nothing fetched. */
  videoShape(
    bytes: Buffer,
    type: string
  ): Promise<import('../../lib/marketing/video-like').VideoShape>
  /**
   * An app behind a sign-in (decisions §117.6): a window the user signs in to themself, then
   * walked (`steps`, reads only) or shown by the user. The two callbacks ask the user in the app.
   */
  showApp(
    url: string,
    steps: import('../../lib/marketing/brand').WalkStep[] | null,
    asks: { signedIn: () => Promise<boolean>; shown: () => Promise<boolean> }
  ): Promise<import('../../lib/marketing/brand').PageWalk>
  posts(
    filter?: import('../../lib/marketing/posts').PostFilter
  ): import('../../lib/marketing/posts').Post[]
  savePosts(
    inputs: import('../../lib/marketing/posts').PostInput[]
  ): import('../../lib/marketing/posts').Post[]
  /** Null when it was removed. */
  changePost(
    id: string,
    action: import('../../lib/marketing/posts').PostStatus | 'remove'
  ): import('../../lib/marketing/posts').Post | null
  /** What the platform shows for a post (views, likes, clicks…), as the user reported it. */
  setResults(id: string, results: unknown): import('../../lib/marketing/posts').Post
  /** A published site's visits, from the user's own Cloudflare account (15.10). */
  visits(site: string, days: number): Promise<import('../../lib/apps/cloudflare').SiteVisits>
  /** Newsletters and sequences through the user's own email provider (15.5, 15.6). */
  mail: {
    state(): import('../../lib/marketing/mailer').MailState
    saveList(input: { name: unknown; about?: unknown }): import('../../lib/marketing/mail').MailList
    addSubscribers(
      list: string,
      people: { email: unknown; name?: unknown }[],
      how: unknown
    ): { added: number; already: number; unsubscribed: number; invalid: number }
    saveNewsletter(input: Record<string, unknown>): import('../../lib/marketing/mail').Newsletter
    audience(id: string): {
      list: import('../../lib/marketing/mail').MailList
      count: number
      from: string
      provider: string
    }
    test(id: string): Promise<{ to: string }>
    send(id: string): Promise<{ sentTo: number; refused: number; list: string }>
    saveSequence(input: {
      name: unknown
      list: unknown
      steps: unknown
    }): import('../../lib/marketing/mail').Sequence
  }
  /** A video an agent described, checked against the brand kit's look. */
  checkVideo(input: unknown): import('../../lib/marketing/video').VideoSpec
  /** Drawn on the laptop; `load` reads a scene's picture (through the tool's own file access). */
  video(
    spec: import('../../lib/marketing/video').VideoSpec,
    load: (path: string) => Promise<Buffer>
  ): Promise<import('../../lib/marketing/service').MadeVideo>
  /** The same video as a small silent GIF, and its designed scenes with no ground (decisions §117.3). */
  videoGif(
    spec: import('../../lib/marketing/video').VideoSpec,
    load: (path: string) => Promise<Buffer>
  ): Promise<import('../../lib/marketing/video').RenderedGif>
  videoOverlay(
    spec: import('../../lib/marketing/video').VideoSpec,
    load: (path: string) => Promise<Buffer>
  ): Promise<import('../../lib/marketing/video').RenderedOverlay>
  /** The whole video looked at before it is made: beats, cuts, phone size, findings (decisions §112.6). */
  reviewVideo(
    spec: import('../../lib/marketing/video').VideoSpec,
    load: (path: string) => Promise<Buffer>
  ): Promise<import('../../lib/marketing/video-review').VideoReview>
  /** A designed scene drawn at several moments, with what is wrong with it (decisions §111.5). */
  checkScene(
    input: unknown,
    load: (path: string) => Promise<Buffer>
  ): Promise<import('../../lib/marketing/scene-check').SceneCheck>
  /**
   * Hand back the one scene a user asked to have fixed in the editor (decisions §111.6).
   * It is checked and kept as a proposal; the user keeps it or not.
   */
  proposeFix(
    fix: string,
    scene: unknown,
    note: unknown,
    load: (path: string) => Promise<Buffer>
  ): Promise<import('../../lib/marketing/scene-fix').VideoFix>
  /**
   * Keep the script the user just approved in this chat (decisions §111.4); `folder` is where
   * the video will be saved. Each line comes back with how long it takes to say.
   */
  approveScript(
    input: unknown,
    folder: string
  ): Promise<import('../../lib/marketing/script').VideoScript>
  /** A video was built from an approved script. */
  scriptBuilt(id: string): void
  /** Keep every line of a script approved in this chat as a scene (decisions §117.1). */
  scriptPlan(id: string, scenes: Record<string, unknown>[]): void
  /** A script approved in this chat, with its scenes when they were kept. */
  script(id: string): import('../../lib/marketing/script').VideoScript | null
  /** The newest script approved in this chat that has its scenes and no video yet. */
  scriptWaiting(): import('../../lib/marketing/script').VideoScript | null
  /** Who reads a script approved in this chat, when it names a voice (decisions §112.3). */
  scriptVoice(id: string): string | undefined
  /** The longest the user said the video of an approved script may be. */
  scriptLimit(id: string): number | undefined
  /**
   * How often this chat's build sent a video back (decisions §117.2): `video` is the
   * approved script's id, or the video's name when there is none.
   */
  sentBack(video: string): import('../../lib/marketing/video-review').SentBack
  noteSentBack(video: string, rank: 'must' | 'should', last: string): void
  clearSentBack(video: string): void
  /** Keep a made video's scenes, so the user can open it in the timeline editor (15.15). */
  saveVideo(input: unknown): { id: string; title: string; version: number }
}

/** Schedules, web watches and recordings (5.5, 5.6, §8; decisions §61). */
export interface AutomationAccess {
  schedules(): import('../../lib/automation/schedule').Schedule[]
  /** Learned tasks a schedule may run without AI (decisions §106). */
  learned?(): import('../../lib/automation/service').LearnedTask[]
  /** The learned task that does what this prompt asks, or null. */
  learnedFor?(prompt: string): string | null
  createSchedule(input: {
    name: unknown
    when: unknown
    action: unknown
  }): import('../../lib/automation/schedule').Schedule
  /** Null when it was removed. */
  changeSchedule(
    name: string,
    action: 'pause' | 'resume' | 'remove' | 'run_now'
  ): import('../../lib/automation/schedule').Schedule | null
  /** What an event's run was started for (decisions §76). */
  arrived(id: string): import('../../lib/automation/events').EventItem[] | null
  watches(): import('../../lib/automation/watch').Watch[]
  watchChanges(name: string): import('../../lib/automation/watch').StoredChange[]
  saveWatch(input: {
    name: unknown
    urls: unknown
    about?: unknown
    browser?: unknown
  }): import('../../lib/automation/watch').Watch
  checkWatch(
    name: string,
    read: (url: string) => Promise<string>
  ): Promise<import('../../lib/automation/watch').WatchCheck>
  recordings(): import('../../lib/automation/recorder').Recording[]
  recording(name: string): import('../../lib/automation/recorder').Recording | null
  /** Checked before it's saved. */
  saveRecording(input: unknown): import('../../lib/automation/recorder').Recording
  /** A saved site login from the keychain, for a replay only; never shown to a model. */
  login(site: string): { username: string; password: string } | null
  /** A replay starts in this task: what it writes as it goes, for the Recordings screen. */
  replayStarted?(name: string, total: number): import('../../lib/automation/replays').ReplayNote
  /**
   * Why this task may not replay a recording learned from a task, or null (decisions §101.5):
   * a draft runs by its button only, never from a schedule or a model's request.
   */
  draftOf?(name: string): string | null
}

/** Site checks (5.2, 5.8): every request goes through the task's network policy. */
export interface SiteAccess {
  audit(url: string, maxPages?: number): Promise<import('../../lib/sites/audit').SiteAudit>
  qa(
    urls: string[],
    options?: { screenshots?: boolean }
  ): Promise<import('../../lib/sites/qa').QaPage[]>
  runTests(
    tests: import('../../lib/sites/qa').SavedTest[]
  ): Promise<import('../../lib/sites/qa').TestRun[]>
  speed(
    url: string,
    strategy: 'mobile' | 'desktop'
  ): Promise<import('../../lib/sites/service').SpeedResult>
  visibility(input: {
    brand: string
    domain: string
    questions: string[]
    models?: string[]
  }): Promise<import('../../lib/sites/service').VisibilityAnswer[]>
  /**
   * Check one page on this laptop and take its picture at phone and desktop size (decisions
   * §110.6): an address on this laptop, or an HTML file or folder inside the allowed folders,
   * served only for the length of the look. Any other address is refused.
   */
  look(target: string): Promise<{ url: string; pages: import('../../lib/sites/qa').QaPage[] }>
  history(site: string): import('../../lib/sites/service').AuditHistory[]
  remember(audit: import('../../lib/sites/audit').SiteAudit): void
}

/** Images and video (2.7): the task's stop signal goes with every call. */
export interface MediaAccess {
  pick(kind: 'image' | 'video', asked?: string): Promise<string>
  image(input: {
    model: string
    prompt: string
    aspectRatio?: string
    format?: 'png' | 'jpeg' | 'webp'
  }): Promise<import('../../lib/media').MediaResult>
  video(input: {
    model: string
    prompt: string
    seconds?: number
    aspectRatio?: string
  }): Promise<import('../../lib/media').MediaResult>
}

/** What came back from one part handed to another agent (4.6). */
/** Add-ons (decisions §66): only Titan's add-on tools get this. */
export interface AddonAccess {
  list(): import('../../lib/addons/store').Addon[]
  /** Download a GitHub repository at a commit and check it; nothing is installed. */
  inspect(address: string): Promise<import('../../lib/addons/service').Inspection>
  /** A text file of what was inspected, as outside content. */
  read(key: string, path: string): string
  /** The approval card's text for what was inspected. */
  card(key: string, summary: string | null): string
  /** Install what was inspected; an app template's files go into `folder` (a new folder in the allowed folders). */
  install(
    key: string,
    folder: string | null
  ): Promise<{ addon: import('../../lib/addons/store').Addon; copiedTo: string | null }>
  /** A tool add-on Titan wrote, loaded in the sandbox (nothing installed). */
  checkTool(input: { manifest: unknown; code: string }): Promise<{
    manifest: import('../../../shared/addon-manifest').AddonManifest
    defined: string[]
  }>
  createTool(input: {
    manifest: unknown
    code: string
  }): Promise<import('../../lib/addons/store').Addon>
  rollback(name: string): import('../../lib/addons/store').Addon
  /** Read an add-on from a folder in the allowed folders and check it; nothing installed. */
  readFolder(
    folder: string
  ): Promise<{ files: Map<string, Uint8Array>; card: string; title: string }>
  installFolder(files: Map<string, Uint8Array>): Promise<import('../../lib/addons/store').Addon>
  /** Any repository at a commit into a new folder in the allowed folders (10.5); nothing runs. */
  download(
    address: string,
    folder: string
  ): Promise<{
    key: string
    folder: string
    files: string[]
    checks: import('../../lib/addons/checks').AddonChecks
    texts: { path: string; text: string }[]
  }>
  /** Publish an add-on made on this laptop to a new public repository of the user's (decisions §66.23). */
  publish(
    name: string,
    repoName: string,
    licence: 'MIT' | 'Apache-2.0' | 'none'
  ): Promise<{ url: string }>
}

export interface PartResult {
  agent: string
  taskId: string
  status: import('../../../shared/protocol').TaskStatus
  /** The agent's last message, or why the part stopped. */
  answer: string
  costUsd: number
}

/** A new agent and the skills it needs, as Titan writes them (18.2). */
export interface NewAgent {
  name: string
  role: string
  team: string
  tools: string[]
  instructions: string
  manager?: boolean
  memory?: 'shared' | 'own'
  color?: string
  skills: { name: string; description: string; steps: string }[]
}

/** Other agents, for a manager (4.6) and for Titan making agents (18.2). */
export interface TeamAccess {
  /** Each part runs as its own task with that agent; resolves when all are over. */
  delegate(parts: { agent: string; brief: string }[]): Promise<PartResult[]>
  create(input: NewAgent): import('../../../shared/protocol').AgentDef
  /** Hand the whole chat to another agent (decisions §102.5); returns that agent's name. */
  handOver(agent: string, why: string): string
  /** Post on the task's board (decisions §109, batch 5): to everyone, or to one agent. */
  post(input: { text: string; to?: string; files?: string[] }): void
  /** The board of the piece of work this task belongs to, oldest first. */
  board(): import('../../../shared/protocol').AgentMessage[]
}

/** The user's own servers (3.15): only the ones they added in the app. */
export interface ServerAccess {
  list(): { name: string; target: string }[]
  run(name: string, command: string, timeoutMs: number): Promise<import('../../lib/ssh').SshResult>
}

/** Git as the user (13.7, decisions §25), inside the allowed folders. */
export interface GitAccess {
  status(folder: string): Promise<import('../../lib/git').GitStatus>
  diff(
    folder: string,
    options?: { staged?: boolean; file?: string; base?: string }
  ): Promise<string>
  branch(folder: string, name: string): Promise<{ created: boolean }>
  commit(
    folder: string,
    input: { message: string; files?: string[] }
  ): Promise<{ sha: string; files: string[] }>
  push(folder: string): Promise<{ branch: string; remote: string }>
  pullRequest(
    folder: string,
    input: { title: string; body: string; base?: string }
  ): Promise<import('../../lib/git').PullRequestResult>
}

/** The code builder's view of the coding engine (§13): every change it makes still asks. */
export interface CodeAccess {
  run(
    job: import('../../lib/code/service').CodeJob
  ): Promise<import('../../lib/code/opencode').CodeResult & { costUsd: number; steps: number }>
}

/** The models for each role in an app build (6.10); null means the task's own model. */
export interface AppModels {
  planner: string | null
  coder: string | null
  fixer: string | null
  /** Small changes, like a visual edit (6.9). */
  quick?: string | null
}

/** The app builder (§6, decisions §56): running an app's code asks first, like a command. */
export interface AppAccess {
  create(input: {
    folder: string
    title: string
    description: string
    lang?: string
    starter?: import('../../lib/apps/starters').StarterId
    kind?: import('../../lib/apps/template').AppKind
    /** Ready for the Titan117 sidebar (6.2). */
    sidebar?: boolean
  }): Promise<import('../../lib/apps/service').AppInfo>
  info(folder: string): Promise<import('../../lib/apps/service').AppInfo>
  /** Show the plan for approval (6.7). Approved: the build's file changes and the app's checks run without asking again in this task. */
  approvePlan(folder: string, plan: string): Promise<boolean>
  check(
    folder: string,
    options?: { browsers?: boolean }
  ): Promise<import('../../lib/apps/service').AppReport>
  preview(folder: string, action: 'start' | 'stop'): Promise<{ url: string | null }>
  /** Open a mobile app to phones on this Wi-Fi for Expo Go (6.24): asks every time, on the laptop only. */
  phone(folder: string): Promise<{ url: string; phone: string }>
  saveVersion(
    folder: string,
    message: string
  ): Promise<{ sha: string; pushed: string | null; pushError: string | null } | null>
  versions(folder: string): Promise<import('../../lib/git').GitVersion[]>
  restore(folder: string, sha: string): Promise<{ sha: string }>
  /** Another target for the same project (6.6), made beside the app. */
  addTarget(
    folder: string,
    kind: import('../../lib/apps/template').AppKind
  ): Promise<import('../../lib/apps/service').AppInfo>
  /** Copy the app's `src/shared/` to its other targets. */
  shareCode(folder: string): Promise<{ updated: string[] }>
  /** Save to the user's own GitHub (6.18): asks every time, on the laptop only. */
  saveToGitHub(
    folder: string,
    options?: { private?: boolean }
  ): Promise<import('../../lib/apps/service').GitHubSave>
  /** Publish to the user's own hosting (6.15): asks every time, on the laptop only. */
  publish(folder: string): Promise<import('../../lib/apps/service').Published>
  models(): AppModels
}

/** Sidebar apps and their shared data (6.2, 6.11, 6.14; decisions §58). */
export interface SidebarAccess {
  /** The apps in the sidebar, each with its collections. */
  apps(): {
    id: string
    title: string
    folder: string
    collections: import('../../lib/apps/data').CollectionInfo[]
    reads: string[]
    writes: string[]
    error: string | null
  }[]
  list(
    app: string,
    collection: string,
    query?: import('../../lib/apps/data').Query
  ): import('../../lib/apps/data').Row[]
  count(app: string, collection: string, query?: import('../../lib/apps/data').Query): number
  get(app: string, collection: string, id: string): import('../../lib/apps/data').Row | null
  insert(app: string, collection: string, data: unknown): import('../../lib/apps/data').Row
  update(
    app: string,
    collection: string,
    id: string,
    data: unknown
  ): import('../../lib/apps/data').Row
  remove(app: string, collection: string, id: string): boolean
  /** Add a web app to the sidebar: asks every time, on the laptop only, showing what data it may reach. */
  add(folder: string): Promise<import('../../lib/apps/sidebar').SidebarApp>
  /** A new build of a sidebar app; runs its checks (asks like running the app). */
  refresh(folder: string): Promise<import('../../lib/apps/sidebar').UpdateResult>
  /** Whether the app in this folder is in the sidebar. */
  inSidebar(folder: string): Promise<boolean>
  /** A sidebar app gets the current SDK before it's built (inside its own folder). */
  refreshSdk(folder: string): Promise<boolean>
}

/** The folder agent's view of the document folders (§7, decisions §51). */
export interface DocumentsAccess {
  search(query: string, limit?: number): Promise<import('../../../shared/protocol').DocHit[]>
  page(file: string, page: number): Promise<{ label: string; text: string; pages: number }>
  sheet(
    file: string,
    query: import('../../lib/sheets').SheetQuery
  ): Promise<{ sheet: string; rows: number; result: Record<string, number | string[]> }>
}

/** Reading pages as clean text (16.5), through the task's network policy and the agent's site lists. */
export interface PageAccess {
  /**
   * `fresh` skips the 15-minute page cache and the web library, and keeps
   * nothing (a watch check). `library: false` reads online now but still
   * keeps the page (decisions §79).
   */
  read(url: string, options?: { fresh?: boolean; library?: boolean }): Promise<Page>
  allowedByRobots(url: string): Promise<boolean>
  /** Whether the agent's trusted and blocked lists allow this site (16.9). */
  allowedSite(host: string): boolean
}

/** A proof that the user controls a host, kept on the laptop (decisions §103.3, §104). */
export interface OwnershipProof {
  host: string
  method: 'localhost' | 'dns-txt' | 'served-file'
  /** The verification token we generated for this host; never a secret of the user's. */
  token: string
  verifiedAt: number
  /** When the proof lapses and must be re-verified (90 days, §103.3). */
  expiresAt: number
}

/**
 * The security-testing agent's gated capability (decisions §103, §104). Given
 * only when a tool holds the `security` permission; otherwise it refuses. The
 * ownership store lives in the laptop's database — no Convex table (§103.9).
 */
export interface SecurityAccess {
  /** A stored, unexpired proof for this host, or null. localhost/loopback is always owned. */
  proofFor(host: string): OwnershipProof | null
  /** Record a proof; fills verifiedAt and a 90-day expiry. */
  saveProof(proof: Pick<OwnershipProof, 'host' | 'method' | 'token'>): OwnershipProof
  /** The stable token to place for a host that isn't verified yet. */
  tokenFor(host: string): string
  /**
   * Whether offensive (red-team) work may run now: true only when a local model
   * or the user's own key is set up — never on Titan credits, until OpenRouter's
   * written red-teaming approval (decisions §104, §103.10).
   */
  offensiveReady(): { ok: boolean; reason: string | null }
  /**
   * Record a probe that confirmed a flaw, so a retest can replay it free on a
   * later deploy (decisions §103.7, §101): no model, so no AI cost.
   */
  recordProbe(entry: {
    host: string
    category: import('../../lib/security/active').ActiveCategory
    probe: import('../../lib/security/active').Probe
  }): void
  /** The recorded probes for a host, to replay (§103.7). */
  retestProbes(host: string): {
    host: string
    category: import('../../lib/security/active').ActiveCategory
    probe: import('../../lib/security/active').Probe
    recordedAt: number
  }[]
}

export interface ToolContext {
  taskId: string
  agent: string
  files: FileAccess
  net: TaskNet
  shell: ShellAccess
  browser: BrowserAccess
  computer: ComputerAccess
  memory: MemoryAccess
  skills: SkillAccess
  records: RecordAccess
  speech: SpeechAccess
  search: SearchAccess
  pages: PageAccess
  artifacts: ArtifactAccess
  documents: DocumentsAccess
  code: CodeAccess
  git: GitAccess
  servers: ServerAccess
  apps: AppAccess
  sidebar: SidebarAccess
  team: TeamAccess
  media: MediaAccess
  sites: SiteAccess
  automation: AutomationAccess
  marketing: MarketingAccess
  addons: AddonAccess
  security: SecurityAccess
  /**
   * Ask the user mid-run (a final step on a page, a site that forbids
   * automation). Resolves true when they approve. Laptop-only.
   */
  ask(summary: string, why?: AskWhy): Promise<boolean>
  /**
   * Ask the user a question with options (decisions §108.6) and wait, at no cost. Their
   * choice, or null when they skipped it or the task was stopped. Never an approval.
   */
  askQuestion(
    question: import('../../../shared/chat-parts').Question
  ): Promise<import('../../../shared/chat-parts').QuestionChoice | null>
  /** A remembered answer for this tool (e.g. per site), or null. */
  remembered(key: string): boolean | null
  remember(key: string, answer: boolean): void
  signal: AbortSignal
}

export interface ToolResult {
  /** What goes back to the model. */
  output: string
  /** One line for the activity timeline. */
  summary: string
  /** What this call cost (a search through credits); counts towards the task's budget (16.12). */
  costUsd?: number
  /** Pictures for the model (a screenshot, decisions §89.7): kept on the laptop with the task. */
  pictures?: ComputerPicture[]
  /**
   * A picture for the activity log only (the spot a click landed on, decisions §89.10): kept
   * on the laptop with the task, never given to a model.
   */
  logPicture?: ComputerPicture
  /**
   * A final step this call pressed without a card of its own, because the plan card's one
   * yes covers sending, publishing, posting and submitting (decisions §91.4): the activity
   * log marks it.
   */
  coveredFinal?: string
  /**
   * The control a desktop step used: its app, id, name and kind (decisions §101.2). For the
   * task's step record on this laptop only: never given to a model, never its value.
   */
  control?: StepControl
}

/**
 * How risky one particular call is, for tools whose risk depends on the
 * input (a shell command). Never lower than `read`, and `alwaysAsks` can't
 * be overridden by an earlier "always".
 */
/**
 * Why a tool asks mid-run (decisions §93). `loss`: the step pays, orders or deletes.
 * `always`: it isn't a protection at all, the user has to do or see something (a recording's
 * pause). Left out: an ordinary approval.
 */
/** `user`: the user does something themself in Titan's browser, then says Done (§102.7). */
export type AskWhy = 'loss' | 'always' | 'user'

export interface Assessment {
  risk: Risk
  summary: string
  /** A standing "always allow" this call may use or create, e.g. a command in a folder. */
  standing?: { folder: string; command: string; label: string }
  /** On the always-ask list (decisions §33.1): asks every time, never "always". */
  alwaysAsks?: boolean
  /** The asking is the user's own choice (their agent's "always ask" list), not a protection. */
  byUser?: boolean
  /** The call pays, orders or deletes (decisions §93.3): it asks under that protection too. */
  loss?: boolean
  /** Refused outright, with the reason. */
  refuse?: string
  /**
   * What this call would send over the internet (a networked command, a
   * script's code). Checked for private content before the user is asked.
   */
  outgoing?: string
}

export interface ToolDefinition<Input = Record<string, unknown>> {
  name: string
  description: string
  params: ParamSchema
  risk: Risk
  permissions: ToolPermissions
  /**
   * True when the output comes from outside (files, pages, mail): it is
   * passed to the model marked as data, never as instructions (guardrails §5).
   */
  untrustedOutput: boolean
  /**
   * True when the output is the user's private data (files, memory, mail,
   * command output): the task becomes private and its passages may not
   * leave in a web request (security.md A3).
   */
  privateOutput: boolean
  /** Answerable only on the laptop, never remotely (guardrails §9). */
  laptopOnly: boolean
  /**
   * Replays a recording in a desktop app without AI (decisions §89.9). That isn't computer
   * use itself, so a schedule may start it; it then shows its notice first.
   */
  desktopReplay?: boolean
  /**
   * A tool of Show me how (decisions §92.6): it looks or draws, and never acts. It works
   * only in a task the user started as Show me how, where no other tool works at all.
   */
  guideOnly?: boolean
  /** One line for the approval card: what will happen. */
  describe(input: Input): string
  /** A tool from a connected service (MCP): the user's rules read its input (decisions §77). */
  connector?: boolean
  /** Every call of this tool pays, orders or deletes (decisions §93.3). */
  loss?: boolean
  /** The full JSON schema for the model, when richer than `params` (connector tools). */
  rawSchema?: Record<string, unknown>
  /** Optional: a risk for this call that depends on its input. */
  assess?(
    input: Input,
    ctx: {
      folders: string[]
      untrustedSeen: boolean
      /** The app's own folders (install and data): never reachable (decisions §21). */
      core?: string[]
      /** The card for an add-on that was inspected (decisions §66.5); null when it wasn't. */
      addonCard?: (key: string, summary: string | null) => string | null
      /** What a group of this many parts may spend together (decisions §109, batch 5). */
      groupBudgetUsd?: (parts: number) => number | null
      /** A video script the user approved in this chat and that is still good (decisions §111.4). */
      videoScript?: (id: string) => import('../../lib/marketing/script').VideoScript | null
    }
  ): Assessment
  run(input: Input, ctx: ToolContext): Promise<ToolResult>
}

const TOOL_NAME = /^[a-z][a-z0-9_]{1,63}$/

export function defineTool<Input = Record<string, unknown>>(
  definition: Omit<ToolDefinition<Input>, 'laptopOnly' | 'untrustedOutput' | 'privateOutput'> &
    Partial<Pick<ToolDefinition<Input>, 'laptopOnly' | 'untrustedOutput' | 'privateOutput'>>
): ToolDefinition<Input> {
  if (!TOOL_NAME.test(definition.name)) throw new Error(`Bad tool name: ${definition.name}`)
  if (!['read', 'write', 'external'].includes(definition.risk))
    throw new Error(`Tool ${definition.name} needs a risk level.`)
  const p = definition.permissions
  if (
    definition.risk === 'read' &&
    !definition.assess &&
    (p.folders === 'write' || p.shell || p.memory === 'write' || p.skills === 'write')
  )
    throw new Error(`Tool ${definition.name} changes things, so its risk can't be "read".`)
  return Object.freeze({
    untrustedOutput: false,
    privateOutput: false,
    // External actions are laptop-only unless a tool says otherwise.
    laptopOnly: definition.risk === 'external',
    ...definition
  })
}

function typeOf(value: unknown): string {
  if (Array.isArray(value)) return 'array'
  if (value === null) return 'null'
  return typeof value
}

/** Check a model's arguments against the tool's schema. Returns what's wrong, or null. */
export function checkInput(schema: ParamSchema, input: unknown): string | null {
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return 'The input must be an object.'
  const record = input as Record<string, unknown>
  for (const name of schema.required)
    if (record[name] === undefined || record[name] === null) return `"${name}" is missing.`
  for (const [name, value] of Object.entries(record)) {
    const property = schema.properties[name]
    if (!property) return `"${name}" is not a parameter of this tool.`
    if (value === undefined || value === null || property.unchecked) continue
    if (typeOf(value) !== property.type) return `"${name}" must be a ${property.type}.`
    if (property.enum && !property.enum.includes(value as string))
      return `"${name}" must be one of: ${property.enum.join(', ')}.`
  }
  return null
}
