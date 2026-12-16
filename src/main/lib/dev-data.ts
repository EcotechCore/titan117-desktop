/**
 * Where a development run keeps its data (decisions §85.7). Built from source
 * (not packaged), the app stays out of `%APPDATA%\Titan117`: a run started
 * from a Claude session sees a private copy of `%APPDATA%`, and a copy made
 * halfway once looked like a damaged database. A packaged app, or a run given
 * `--user-data-dir`, is left as it is. `TITAN117_DEV_DATA_DIR` picks another folder.
 */
import { join } from 'path'

export const DEV_DATA_FOLDER = '.titan117-dev'

export function devDataDir(run: {
  packaged: boolean
  userDataSwitch: boolean
  env: Record<string, string | undefined>
  home: string
}): string | null {
  if (run.packaged || run.userDataSwitch) return null
  return run.env['TITAN117_DEV_DATA_DIR'] || join(run.home, DEV_DATA_FOLDER)
}
