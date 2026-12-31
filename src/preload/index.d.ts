import type {
  RemoteFilesSettings,
  RemoteView,
  SlackView,
  SyncView,
  TeamsView,
  TelegramView
} from '../shared/remote-views'
export type { RemoteView, SlackView, SyncView, TeamsView, TelegramView }
export interface AccountView {
  signedIn: boolean
  locked: boolean
  reason: 'signedOut' | 'noPlan' | 'expired' | null
  plan: 'starter' | 'pro' | 'max' | 'team' | 'agency' | 'custom' | null
  expiresAt: number | null
  warn: boolean
  problem: string | null
  configured: boolean
  /** False only when running from source with no account set up. */
  enforced: boolean
  /** Sign-in opened the browser and waits for it (decisions §86.11). */
  waiting?: boolean
  /** The site the browser was sent to, e.g. "titan117.com". */
  signInHost?: string | null
}

/** One browser profile on this laptop (decisions §82). */
export interface BrowserProfileView {
  id: string
  label: string
  kind: 'default' | 'own' | 'named'
  bytes: number
  agents: string[]
}

/** Ask about the screen's settings (decisions §80). */
/** The talk key as Settings → Computer use shows it (decisions §92.7). */
export interface TalkKeyView {
  on: boolean
  shortcut: string
  /** False when another app holds the keys. */
  registered: boolean
  /** Windows' own answer on the microphone for desktop apps. */
  microphone: 'granted' | 'denied' | 'unknown'
  error?: string
}

export interface ScreenAskView {
  on: boolean
  shortcut: string
  /** False when another app holds the keys. */
  registered: boolean
  /** Why a change was refused. */
  error?: string
}

/** A crop of the screen on its way into the message box. */
export interface ScreenPicture {
  dataUrl: string
  width: number
  height: number
}

interface GitHubSignInStatus {
  configured: boolean
  signedIn: boolean
  login: string | null
  pending: { userCode: string; verificationUri: string; expiresAt: number } | null
  problem: string | null
  /** How many repositories the app may use for this user; null when unknown (offline, signed out). */
  repositories: number | null
}

declare global {
  interface Window {
    titan117: {
      versions: { electron: string; chrome: string; node: string }
      /** Where the engine's local API listens, and the per-install token. */
      engine(): Promise<{ url: string; token: string }>
      /** Opens the folder dialog; true when the user allowed a folder. */
      addFolder(): Promise<boolean>
      removeFolder(path: string): Promise<boolean>
      /** Sign in with GitHub through our GitHub App (decisions §25); the token stays in the keychain. */
      github: {
        status(): Promise<GitHubSignInStatus>
        signIn(): Promise<GitHubSignInStatus>
        cancel(): Promise<GitHubSignInStatus>
        signOut(): Promise<GitHubSignInStatus>
        /** Opens GitHub's page to choose the repositories Titan may use. */
        install(): Promise<boolean>
        onChange(listener: () => void): () => void
      }
      /** Open a project in the user's editor (13.12); `folder` opens it in Explorer or Finder. */
      code: {
        editors(): Promise<{ id: string; name: string }[]>
        open(folder: string, editor: string): Promise<boolean>
      }
      /** Show a file in the system's file manager: only one inside the allowed folders. */
      files: {
        reveal(path: string): Promise<boolean>
      }
      /** Show the database file set aside after damage (decisions §85). */
      data: {
        revealDamaged(): Promise<boolean>
      }
      onEngineRestart(listener: () => void): () => void
      /** Auto-update (1.10): its state, and installing a downloaded update. */
      updates: {
        state(): Promise<{ state: string; version?: string; why?: string; message?: string }>
        install(): Promise<boolean>
        onChange(
          listener: (state: {
            state: string
            version?: string
            why?: string
            message?: string
          }) => void
        ): () => void
      }
      /** Ask about the screen (decisions §80). */
      screenAsk: {
        status(): Promise<ScreenAskView>
        set(next: { on?: boolean; shortcut?: string }): Promise<ScreenAskView>
        /** Opens the overlay now (the window steps aside for the picture). */
        start(): Promise<boolean>
        onPicture(listener: (picture: ScreenPicture) => void): () => void
        onChange(listener: (view: ScreenAskView) => void): () => void
      }
      /** The talk key (decisions §92.7). */
      talkKey: {
        status(): Promise<TalkKeyView>
        set(next: { on?: boolean; shortcut?: string }): Promise<TalkKeyView>
        /** The key was pressed, in any app: start or stop listening. */
        onPressed(listener: () => void): () => void
        onChange(listener: (view: TalkKeyView) => void): () => void
        /** Opens Windows' microphone settings; false where there is no such page. */
        microphoneSettings(): Promise<boolean>
      }
      /** The talk bar (decisions §100.5). */
      talkBar: {
        /** Show this view, or hide the bar with null. False when it may not open now. */
        show(view: import('../shared/talk-bar').TalkBarView | null): Promise<boolean>
        /** While listening or reading aloud, Esc stops it, in any app. */
        escape(on: boolean): Promise<boolean>
        onAction(listener: (action: import('../shared/talk-bar').TalkBarAction) => void): () => void
      }
      /** Light, Dark or System (decisions §98): the window buttons and overlays follow. */
      appearance: {
        setTheme(choice: 'light' | 'dark' | 'system'): Promise<boolean>
      }
      /** `process.platform`, for labels such as ⌘ or Ctrl. */
      platform: string
      /** A notification was clicked: open that task (1.9). */
      onOpenTask(listener: (taskId: string) => void): () => void
      /** The user's own API keys. A key goes in once and never comes back to the page. */
      keys: {
        saved(): Promise<
          Record<
            | 'openrouter'
            | 'anthropic'
            | 'openai'
            | 'google'
            | 'exa'
            | 'tavily'
            | 'brave'
            | 'cloudflare'
            | 'pagespeed'
            | 'brevo'
            | 'postmark',
            boolean
          >
        >
        save(provider: string, key: string): Promise<{ ok: true } | { ok: false; problem: string }>
        remove(provider: string): Promise<boolean>
      }
      /** Connector secrets (feature 3.6): they go into the keychain and never come back. */
      connectors: {
        setSecrets(
          id: string,
          secrets: Record<string, string>
        ): Promise<{ ok: true } | { ok: false; problem: string }>
        removeSecrets(id: string): Promise<boolean>
      }
      /** Saved site logins for recordings (8.5): a password goes in and never comes back. */
      logins: {
        saved(): Promise<{ site: string; username: string; profile: string }[]>
        save(
          site: string,
          username: string,
          password: string,
          profile?: string
        ): Promise<{ ok: true } | { ok: false; problem: string }>
        remove(site: string, profile?: string): Promise<boolean>
      }
      /** Browser profiles (decisions §82). The window never receives cookies or the folder path. */
      browserProfiles: {
        list(): Promise<BrowserProfileView[]>
        wipe(id: string): Promise<{ ok: true } | { ok: false; problem: string }>
      }
      /**
       * A file for a video (decisions §117.5): the shell shows the system's file dialog and the
       * engine brings the file into an allowed folder. The path to put in the video, a problem
       * to show, or null when the user closed the dialog.
       */
      videos: {
        pick(
          kind: 'music' | 'clip' | 'picture'
        ): Promise<{ path: string; copied: boolean } | { problem: string } | null>
      }
      /** Artifacts (§17): shown in a sandbox, printed and saved by the shell. */
      artifacts: {
        /** The sandboxed address to show a page at. */
        stage(html: string): Promise<string>
        /** Print to PDF and ask where to save; the path, or null if cancelled. */
        pdf(html: string, name: string, pageSize: 'A4' | 'Letter'): Promise<string | null>
        png(html: string, name: string): Promise<string | null>
        /** `beside`: a video's caption files, written next to it under the name the user chose. */
        save(
          name: string,
          base64: string,
          beside?: { ext: 'vtt' | 'srt'; base64: string }[]
        ): Promise<string | null>
      }
      /** Remote control (decisions §64). Never a key. */
      remote: {
        status(): Promise<RemoteView>
        switchOn(): Promise<RemoteView>
        switchOff(): Promise<RemoteView>
        pair(): Promise<RemoteView>
        answerPairing(pairingId: string, accept: boolean): Promise<RemoteView>
        remove(publicKey: string): Promise<RemoteView>
        revokeAll(): Promise<RemoteView>
        setInbox(folder: string | null): Promise<RemoteView>
        setScheduleResults(on: boolean): Promise<RemoteView>
        /** Getting files (decisions §75). Switching on asks in the system's own dialog. */
        files(next: Partial<RemoteFilesSettings>): Promise<RemoteView>
        filesPick(list: 'folders' | 'leaveOut'): Promise<RemoteView>
        /** Seeing the screen from a paired device (decisions §78). Switching on asks in the system's own dialog. */
        screen(on: boolean): Promise<RemoteView>
        /** Opens the folder the pictures are kept in. */
        screenFolder(): Promise<RemoteView>
        /** The laptop-only categories answered remotely after a second factor (decisions §65.7). */
        secondFactor(next?: ('external' | 'commands')[]): Promise<('external' | 'commands')[]>
        onChange(listener: (view: RemoteView) => void): () => void
      }
      sync: {
        status(): Promise<SyncView>
        switchOn(): Promise<SyncView>
        switchOff(): Promise<SyncView>
        allow(id: string): Promise<SyncView>
        refuse(id: string): Promise<SyncView>
        remove(id: string): Promise<SyncView>
        confirm(accept: boolean): Promise<SyncView>
        onChange(listener: (view: SyncView) => void): () => void
      }
      /** Teams (decisions §68): agents and apps' data shared with team members, sealed end to end. */
      teams: {
        status(): Promise<TeamsView>
        join(id: string): Promise<TeamsView>
        leave(id: string): Promise<TeamsView>
        allow(id: string, laptop: string): Promise<TeamsView>
        refuse(id: string, laptop: string): Promise<TeamsView>
        remove(id: string, laptop: string): Promise<TeamsView>
        confirm(id: string, accept: boolean): Promise<TeamsView>
        shareAgent(id: string, name: string, on: boolean): Promise<TeamsView>
        shareApp(id: string, app: string, on: boolean): Promise<TeamsView>
        add(id: string, entry: string): Promise<{ error: string | null; view: TeamsView }>
        dismiss(id: string, entry: string): Promise<TeamsView>
        shareAppCode(id: string, app: string): Promise<{ error: string | null; view: TeamsView }>
        addApp(
          id: string,
          entry: string,
          parent: string
        ): Promise<{ error: string | null; view: TeamsView }>
        onChange(listener: (view: TeamsView) => void): () => void
      }
      /** The user's own Slack app in Socket Mode (decisions §64.11). Tokens go in, never out. */
      slack: {
        status(): Promise<SlackView>
        connect(app: string, bot: string): Promise<{ ok: true } | { ok: false; message: string }>
        disconnect(): Promise<SlackView>
        link(): Promise<SlackView>
        unlink(): Promise<SlackView>
        onChange(listener: (view: SlackView) => void): () => void
      }
      /** The user's own Telegram bot (decisions §64.11). The token goes in, never out. */
      telegram: {
        status(): Promise<TelegramView>
        connect(token: string): Promise<{ ok: true } | { ok: false; message: string }>
        disconnect(): Promise<TelegramView>
        link(): Promise<TelegramView>
        unlink(): Promise<TelegramView>
        onChange(listener: (view: TelegramView) => void): () => void
      }
      /** The Titan117 account on this laptop (decisions §17, §39). Never the device token. */
      account: {
        status(): Promise<AccountView>
        signIn(): Promise<AccountView>
        cancelSignIn(): Promise<boolean>
        /** Copy the pending sign-in page's link; false when sign-in isn't waiting. */
        copySignInLink(): Promise<boolean>
        openSignInLink(): Promise<boolean>
        openSignUp(): Promise<boolean>
        refresh(): Promise<AccountView>
        signOut(): Promise<AccountView>
        openPage(): Promise<boolean>
        onChange(listener: (view: AccountView) => void): () => void
      }
    }
  }
}

export {}
