/**
 * The engine process (architecture §3): started by the Electron shell as a
 * utility process, separate from the window, so a crashing tool doesn't take
 * the interface down. It talks to the shell only to say where its local API
 * listens and to learn which folders the user picked in the folder dialog.
 */
import { startEngine, type AccountState, type Engine, type OwnKeys } from './lib/engine'
import { PermissionError } from './lib/folders'
import { MarketingError } from './lib/marketing/brand'
import type { MediaKind } from './lib/marketing/media-import'

type FromShell =
  | { type: 'addFolder'; path: string }
  | { type: 'removeFolder'; path: string }
  /** A file the user chose in the shell's file dialog, for a video (decisions §117.5). */
  | { type: 'importMedia'; id: string; path: string; kind: MediaKind }
  | { type: 'account'; account: AccountState }
  | { type: 'keys'; keys: OwnKeys }
  | { type: 'connectorSecrets'; secrets: Record<string, Record<string, string>> }
  | { type: 'github'; token: string | null }
  | { type: 'logins'; logins: Record<string, { username: string; password: string }> }
  | { type: 'shutdown' }
  /** The engine before this one stopped unexpectedly (19.1): kept as a caught error. */
  | { type: 'crashed'; code: number }
  /** The window's page crashed and was reopened (19.1): kept as a caught error. */
  | { type: 'windowCrashed'; message: string }

function env(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`The engine needs ${name}.`)
  return value
}

async function main(): Promise<void> {
  const dataDir = env('TITAN117_DATA_DIR')
  const engine: Engine = await startEngine({
    dataDir,
    appVersion: env('TITAN117_VERSION'),
    coreDirs: [dataDir, env('TITAN117_APP_DIR')],
    allowedOrigins: JSON.parse(env('TITAN117_ORIGINS')) as string[],
    openRouterKey: process.env['OPENROUTER_API_KEY'] ?? null,
    safeMode: process.env['TITAN117_SAFE_MODE'] === '1',
    computerHelper: process.env['TITAN117_COMPUTER_HELPER'] || null,
    musicDir: process.env['TITAN117_MUSIC_DIR'] || null,
    // Back online (1.24): the shell renews the licence lease.
    onOnline: () => process.parentPort.postMessage({ type: 'online' }),
    // Keep the laptop awake while tasks run (1.5); tell the user what happened (1.9).
    onBusy: (running) => process.parentPort.postMessage({ type: 'busy', running }),
    onDesktop: (using) => process.parentPort.postMessage({ type: 'desktop', using }),
    onAside: (aside) => process.parentPort.postMessage({ type: 'desktopAside', aside }),
    onGuide: () => process.parentPort.postMessage({ type: 'desktopGuide' }),
    onOverlay: (scene) => process.parentPort.postMessage({ type: 'overlay', scene }),
    onRemoteDesktop: (note) => process.parentPort.postMessage({ type: 'remoteDesktop', note }),
    onAwake: (mode) => process.parentPort.postMessage({ type: 'awake', mode }),
    onOpenUrl: (url) => process.parentPort.postMessage({ type: 'openUrl', url }),
    onConnectorSignIn: (id, value) =>
      process.parentPort.postMessage({ type: 'connectorSignIn', id, value }),
    onNotify: (note) => process.parentPort.postMessage({ type: 'notify', note })
  })

  // Error capture (feature 19.1): nothing fails silently.
  process.on('uncaughtException', (error) => {
    engine.parts.log.capture('engine', error)
  })
  process.on('unhandledRejection', (reason) => {
    engine.parts.log.capture('engine', reason)
  })

  process.parentPort.on('message', ({ data }: { data: FromShell }) => {
    try {
      if (data.type === 'addFolder') engine.addFolder(data.path)
      else if (data.type === 'removeFolder') engine.removeFolder(data.path)
      else if (data.type === 'importMedia') {
        const { id } = data
        engine.importMedia(data.path, data.kind).then(
          (result) => process.parentPort.postMessage({ type: 'mediaImported', id, ...result }),
          (error: unknown) =>
            process.parentPort.postMessage({
              type: 'mediaImported',
              id,
              problem:
                error instanceof MarketingError || error instanceof PermissionError
                  ? error.message
                  : 'The file couldn’t be brought in.'
            })
        )
      } else if (data.type === 'account') engine.setAccount(data.account)
      else if (data.type === 'keys') engine.setKeys(data.keys)
      else if (data.type === 'connectorSecrets') engine.setConnectorSecrets(data.secrets)
      else if (data.type === 'github') engine.setGitHubToken(data.token)
      else if (data.type === 'logins') engine.setLogins(data.logins)
      else if (data.type === 'crashed')
        engine.parts.log.capture(
          'engine crash',
          new Error(`The engine stopped unexpectedly (exit code ${data.code}) and was restarted.`)
        )
      else if (data.type === 'windowCrashed')
        engine.parts.log.capture('window crash', new Error(String(data.message).slice(0, 200)))
      else if (data.type === 'shutdown') void engine.close().finally(() => process.exit(0))
    } catch (error) {
      engine.parts.log.capture('engine', error, { message: data.type })
    }
  })

  process.parentPort.postMessage({ type: 'ready', port: engine.port, token: engine.token })
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error)
  process.exit(1)
})
