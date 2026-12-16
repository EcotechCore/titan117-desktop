// A development run keeps its data apart from %APPDATA%\Titan117 (decisions §85.7).
import { describe, expect, it } from 'vitest'
import { join } from 'path'

import { devDataDir } from '../src/main/lib/dev-data'

const home = join('C:', 'Users', 'someone')

describe('the development data folder', () => {
  it('is a folder in the home folder when built from source', () => {
    expect(devDataDir({ packaged: false, userDataSwitch: false, env: {}, home })).toBe(
      join(home, '.titan117-dev')
    )
  })

  it('can be moved with TITAN117_DEV_DATA_DIR', () => {
    const env = { TITAN117_DEV_DATA_DIR: join('D:', 'dev-data') }
    expect(devDataDir({ packaged: false, userDataSwitch: false, env, home })).toBe(
      join('D:', 'dev-data')
    )
  })

  it('leaves a packaged app and an explicit --user-data-dir alone', () => {
    expect(devDataDir({ packaged: true, userDataSwitch: false, env: {}, home })).toBeNull()
    expect(devDataDir({ packaged: false, userDataSwitch: true, env: {}, home })).toBeNull()
  })
})
