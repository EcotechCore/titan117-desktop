// Layout v3's sign-in and first launch (decisions §86.11): the lock screen's
// words, and what the first-launch card shows about this laptop.
import { describe, expect, it } from 'vitest'

import { laptopTiles, lockText, welcomeTeam } from '../src/renderer/src/signin-lib'

const GB = 1024 ** 3

describe('the lock screen', () => {
  it('says why it is locked, and Finish in your browser while it waits', () => {
    expect(lockText('signedOut', false).title).toBe('Sign in to Titan117')
    expect(lockText('signedOut', true).title).toBe('Finish in your browser')
    expect(lockText('expired', false).title).toBe('Connect to the internet')
    expect(lockText('expired', false).body).toContain('14 days')
    expect(lockText('noPlan', false).title).toBe('Choose a plan to keep using Titan117')
  })
})

describe('the first-launch card', () => {
  const hw = {
    os: 'Windows 11',
    cpu: 'Some CPU',
    cores: 12,
    ramBytes: 32 * GB,
    vramBytes: 8 * GB,
    gpu: 'RTX 4070',
    diskFreeBytes: 412 * GB,
    diskTotalBytes: 1000 * GB
  }

  it('shows memory, graphics and disk from what the engine read', () => {
    expect(laptopTiles(hw)).toEqual([
      { label: 'Memory', value: '32 GB', note: '12 processor cores' },
      { label: 'Graphics', value: 'RTX 4070', note: '8 GB, used for local models' },
      { label: 'Disk', value: '412 GB free', note: 'of 1000 GB' }
    ])
  })

  it('says so when there is no graphics card or the disk is unknown', () => {
    const tiles = laptopTiles({
      ...hw,
      gpu: null,
      vramBytes: 0,
      diskFreeBytes: null,
      diskTotalBytes: null
    })
    expect(tiles[1]).toEqual({
      label: 'Graphics',
      value: 'None found',
      note: 'Local models run on the processor'
    })
    expect(tiles[2]).toEqual({ label: 'Disk', value: 'Unknown', note: '' })
  })

  it('puts Titan in the middle of the team', () => {
    const team = ['Titan', 'Researcher', 'Writer', 'Builder', 'QA tester', 'SEO agent'].map(
      (name) => ({ name })
    )
    expect(welcomeTeam(team).map((a) => a.name)).toEqual([
      'Researcher',
      'Writer',
      'Titan',
      'Builder',
      'QA tester'
    ])
    expect(welcomeTeam([{ name: 'Writer' }]).map((a) => a.name)).toEqual(['Writer'])
  })
})
