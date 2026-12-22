// Decisions §109, batch 5: agents working together. Parts handed out at once
// each code in a folder of their own and are merged after the user's yes; the
// agents talk on the task's board; the group has one budget.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

import type { AgentStore } from '../src/engine/lib/agents'
import type { CodeRun, CodingEngine } from '../src/engine/lib/code/opencode'
import { createCodeService } from '../src/engine/lib/code/service'
import {
  branchFor,
  changedOn,
  commitWorktree,
  createWorktree,
  mergeWorktree,
  removeWorktree,
  secretsOn
} from '../src/engine/lib/code/worktrees'
import type { Engine } from '../src/engine/lib/engine'
import type { FolderPolicy } from '../src/engine/lib/folders'
import type { Logger } from '../src/engine/lib/log'
import type { SkillStore } from '../src/engine/lib/skills'
import type { CallContext, OutsideAction, PermissionLayer } from '../src/engine/permissions'
import type { Router } from '../src/engine/router'
import type { Runtime } from '../src/engine/runtime'
import type { Store } from '../src/engine/store'
import { createTeamService } from '../src/engine/team'
import type { AgentMessage, Task, TaskDetail } from '../src/shared/protocol'
import { call, MODEL, scripted, testEngine, until } from './helpers'

function project(): { root: string; git(...args: string[]): string } {
  const root = realpathSync.native(mkdtempSync(join(tmpdir(), 't117-team-')))
  const git = (...args: string[]): string =>
    execFileSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', ...args], {
      cwd: root,
      encoding: 'utf8'
    }).trim()
  git('init', '-q', '-b', 'main')
  // Line endings as written, whatever this laptop's own git setting is.
  git('config', 'core.autocrlf', 'false')
  writeFileSync(join(root, 'a.txt'), 'one\n')
  writeFileSync(join(root, 'b.txt'), 'one\n')
  git('add', '.')
  git('commit', '-q', '-m', 'first')
  return { root, git }
}

describe('a folder of its own for each coding part', () => {
  it('two parts change different files at the same time, and both are merged', async () => {
    const p = project()
    const coder = await createWorktree(p.root, { taskId: 'aaaaaaaa-1', agent: 'Builder' })
    const tester = await createWorktree(p.root, { taskId: 'bbbbbbbb-2', agent: 'QA tester' })
    expect(coder.branch).toBe('titan/builder-aaaaaaaa')
    expect(tester.branch).toBe('titan/qa-tester-bbbbbbbb')
    expect(coder.dir.startsWith(join(p.root, '.titan117', 'worktrees'))).toBe(true)
    // Our folder doesn't show up as a change in the project.
    expect(p.git('status', '--porcelain')).toBe('')

    writeFileSync(join(coder.dir, 'a.txt'), 'two\n')
    writeFileSync(join(tester.dir, 'b.txt'), 'two\n')
    writeFileSync(join(tester.dir, '.env'), 'KEY=1\n')
    // The project itself is untouched while they work.
    expect(readFileSync(join(p.root, 'a.txt'), 'utf8')).toBe('one\n')

    expect(await commitWorktree(coder, true)).toEqual(['a.txt'])
    // A saved secret is never committed.
    expect(await commitWorktree(tester, false)).toEqual(['b.txt'])
    expect(await changedOn(tester)).toEqual(['b.txt'])

    expect(await mergeWorktree(coder)).toEqual({ status: 'merged', files: ['a.txt'] })
    expect(await mergeWorktree(tester)).toEqual({ status: 'merged', files: ['b.txt'] })
    expect(readFileSync(join(p.root, 'a.txt'), 'utf8')).toBe('two\n')
    expect(readFileSync(join(p.root, 'b.txt'), 'utf8')).toBe('two\n')

    await removeWorktree(coder, true)
    await removeWorktree(tester, true)
    expect(existsSync(coder.dir)).toBe(false)
    expect(p.git('branch', '--list', 'titan/*')).toBe('')
    expect(p.git('status', '--porcelain')).toBe('')
  })

  it('a conflict is not hidden: the merge is undone, the files are named and the branch is kept', async () => {
    const p = project()
    const one = await createWorktree(p.root, { taskId: 'aaaaaaaa', agent: 'Builder' })
    const two = await createWorktree(p.root, { taskId: 'bbbbbbbb', agent: 'Writer' })
    writeFileSync(join(one.dir, 'a.txt'), 'from one\n')
    writeFileSync(join(two.dir, 'a.txt'), 'from two\n')
    await commitWorktree(one, false)
    await commitWorktree(two, false)
    expect((await mergeWorktree(one)).status).toBe('merged')
    expect(await mergeWorktree(two)).toEqual({ status: 'conflict', files: ['a.txt'] })
    // The project is as the first merge left it: no half-merged file, nothing in progress.
    expect(readFileSync(join(p.root, 'a.txt'), 'utf8')).toBe('from one\n')
    expect(p.git('status', '--porcelain')).toBe('')
    await removeWorktree(two, false)
    expect(p.git('branch', '--list', 'titan/*')).toContain('titan/writer-bbbbbbbb')
  })

  it('a part that changed nothing has nothing to merge, and a key in its changes is noticed', async () => {
    const p = project()
    const idle = await createWorktree(p.root, { taskId: 'aaaaaaaa', agent: 'Builder' })
    expect(await commitWorktree(idle, false)).toEqual([])
    expect(await mergeWorktree(idle)).toEqual({ status: 'nothing' })
    const leaky = await createWorktree(p.root, { taskId: 'bbbbbbbb', agent: 'Writer' })
    writeFileSync(
      join(leaky.dir, 'config.ts'),
      `export const key = 'sk-ant-api03-${'A1b2C3d4'.repeat(10)}'\n`
    )
    await commitWorktree(leaky, false)
    expect(await secretsOn(leaky)).toBe(true)
    expect(await secretsOn(idle)).toBe(false)
  })

  it('a branch name is made only of safe characters', () => {
    expect(branchFor('QA / tester; rm -rf', 'ab-cd-12345678')).toBe(
      'titan/qa-tester-rm-rf-abcd1234'
    )
    expect(branchFor('***', 'x')).toBe('titan/agent-x')
  })
})

describe('the coding service, for a part of a group', () => {
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- a test bench
  function bench(options: { shares: boolean; allowMerge: boolean; leftUsd?: number | null }) {
    const p = project()
    const runs: CodeRun[] = []
    const asked: OutsideAction[] = []
    const engine: CodingEngine = {
      async run(run) {
        runs.push(run)
        // The "agent" changes a file in the folder it was given.
        writeFileSync(join(run.repo, 'a.txt'), `by ${run.taskId}\n`)
        return { status: 'done', text: 'Done.', files: [] }
      },
      release: async () => undefined,
      shutdown: async () => undefined
    }
    const code = createCodeService({
      engine,
      router: { route: () => ({ source: 'local', model: 'm' }) } as unknown as Router,
      store: {
        getTask: () => ({ id: 't', model: 'local:m' }),
        log: () => undefined
      } as unknown as Store,
      permissions: {
        sawPrivate: () => undefined,
        isLocalOnly: () => false,
        decide: async (_ctx: CallContext, request: OutsideAction) => {
          asked.push(request)
          return options.allowMerge
            ? { allowed: true, approvedBy: 'you' }
            : { allowed: false, why: 'you denied it.' }
        }
      } as unknown as PermissionLayer,
      folders: () => ({ allowed: [p.root], core: [] }) as FolderPolicy,
      log: {} as Logger,
      group: { shares: () => options.shares, leftUsd: () => options.leftUsd ?? null }
    })
    const ctx = (taskId: string, agent: string): CallContext => ({
      taskId,
      agent,
      model: 'local:m',
      signal: new AbortController().signal
    })
    return { ...p, runs, asked, code, ctx }
  }

  it('codes in its own folder, and its work reaches the project only after the user’s yes', async () => {
    const b = bench({ shares: true, allowMerge: true })
    await b.code.run(b.ctx('part-0001', 'Builder'), {
      folder: b.root,
      request: 'Change a.txt',
      mode: 'build'
    })
    expect(b.runs[0].repo).toBe(join(b.root, '.titan117', 'worktrees', 'builder-part0001'))
    expect(b.runs[0].prompt).toContain('your own copy of the project')
    expect(readFileSync(join(b.root, 'a.txt'), 'utf8')).toBe('one\n')

    const notes = await b.code.collectParts(b.ctx('manager', 'Titan'), ['part-0001', 'no-tree'])
    expect(b.asked.map((a) => [a.tool, a.assessment.risk, a.input.files])).toEqual([
      ['code_merge_part', 'write', ['a.txt']]
    ])
    expect(b.asked[0].assessment.summary).toContain('Merge Builder’s changes to 1 file(s)')
    expect(notes.get('part-0001')).toContain('are merged into the project')
    expect(notes.has('no-tree')).toBe(false)
    expect(readFileSync(join(b.root, 'a.txt'), 'utf8')).toBe('by part-0001\n')
    expect(existsSync(b.runs[0].repo)).toBe(false)
  })

  it('a no leaves the project alone and keeps the work on its branch', async () => {
    const b = bench({ shares: true, allowMerge: false })
    await b.code.run(b.ctx('part-0001', 'Builder'), { folder: b.root, request: 'x', mode: 'build' })
    const notes = await b.code.collectParts(b.ctx('manager', 'Titan'), ['part-0001'])
    expect(notes.get('part-0001')).toMatch(/NOT merged.*kept on the branch titan\/builder-part0001/)
    expect(readFileSync(join(b.root, 'a.txt'), 'utf8')).toBe('one\n')
    expect(b.git('branch', '--list', 'titan/*')).toContain('titan/builder-part0001')
  })

  it('a part handed out alone, a plan and a review work in the project itself, as before', async () => {
    const alone = bench({ shares: false, allowMerge: true })
    await alone.code.run(alone.ctx('part-0001', 'Builder'), {
      folder: alone.root,
      request: 'x',
      mode: 'build'
    })
    expect(alone.runs[0].repo).toBe(alone.root)
    const b = bench({ shares: true, allowMerge: true })
    await b.code.run(b.ctx('part-0001', 'Builder'), { folder: b.root, request: 'x', mode: 'plan' })
    expect(b.runs[0].repo).toBe(b.root)
  })
})

describe('the group: one budget and a board', () => {
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type -- a test bench
  function bench(costs: Record<string, number>) {
    const tasks = new Map<string, Task>()
    const messages: AgentMessage[] = []
    const cancelled: string[] = []
    const settle = new Map<string, () => void>()
    let n = 0
    const task = (over: Partial<Task>): Task =>
      ({ id: 'root', agent: 'Titan', model: 'm', status: 'done', costUsd: 0, ...over }) as Task
    tasks.set('root', task({}))
    const store = {
      getTask: (id: string) => {
        const t = tasks.get(id)
        return t ? { ...t, costUsd: costs[id] ?? t.costUsd } : undefined
      },
      listMessages: () => [],
      addAgentMessage: (m: Omit<AgentMessage, 'id' | 'at'>) => {
        const full = { ...m, id: String(messages.length), at: messages.length }
        messages.push(full)
        return full
      },
      listAgentMessages: (root: string) => messages.filter((m) => m.rootTaskId === root)
    } as unknown as Store
    const runtime = {
      startPart: (input: { agent: string; parentId: string }) => {
        const t = task({ id: `part${++n}`, agent: input.agent, parentId: input.parentId })
        tasks.set(t.id, t)
        return t
      },
      settled: (id: string) => new Promise<void>((resolve) => settle.set(id, resolve)),
      cancel: (id: string) => {
        cancelled.push(id)
        settle.get(id)?.()
      }
    } as unknown as Runtime
    const defs = ['Titan', 'Builder', 'Writer'].map((name) => ({ name }))
    const collected: string[][] = []
    const team = createTeamService({
      store,
      agents: {
        list: () => defs,
        get: (name: string) => defs.find((d) => d.name.toLowerCase() === name.toLowerCase())
      } as unknown as AgentStore,
      skills: {} as SkillStore,
      runtime: () => runtime,
      partBudgetUsd: () => 0.5,
      collect: async (_ctx, ids) => {
        collected.push(ids)
        return new Map([[ids[0], 'Its changes to 1 file(s) are merged into the project: a.txt.']])
      },
      watchMs: 5
    })
    const ctx = (taskId: string): CallContext => ({
      taskId,
      agent: tasks.get(taskId)!.agent,
      model: 'm',
      signal: new AbortController().signal
    })
    return { team, ctx, tasks, messages, cancelled, settle, collected, costs }
  }
  const PARTS = [
    { agent: 'Builder', brief: 'Build the thing.' },
    { agent: 'Writer', brief: 'Write about it.' }
  ]

  it('parts handed out together share one budget, and all stop when it is used up', async () => {
    const b = bench({})
    expect(b.team.groupBudgetUsd(2)).toBe(1)
    const running = b.team.delegate(b.ctx('root'), PARTS)
    await until(() => b.settle.size === 2)
    expect(b.team.shares('part1')).toBe(true)
    expect(b.team.leftUsd('part1')).toBe(1)
    b.costs.part1 = 0.4
    expect(b.team.leftUsd('part2')).toBeCloseTo(0.6)
    // One part may use what the other didn't; together they can't pass the group's budget.
    b.costs.part2 = 0.7
    const results = await running
    expect(b.cancelled.sort()).toEqual(['part1', 'part2'])
    expect(results[0].answer).toContain('the group used up its budget of $1.00')
    // The group is over: nothing is shared any more.
    expect(b.team.shares('part1')).toBe(false)
    expect(b.team.leftUsd('part1')).toBeNull()
  })

  it('what each part coded is collected when all are done, and its fate is in the answer', async () => {
    const b = bench({})
    const running = b.team.delegate(b.ctx('root'), PARTS)
    await until(() => b.settle.size === 2)
    b.settle.forEach((done) => done())
    const results = await running
    expect(b.collected).toEqual([['part1', 'part2']])
    expect(results[0].answer).toContain('Its code: Its changes to 1 file(s) are merged')
    expect(results[1].answer).not.toContain('Its code')
  })

  it('one part alone is not a group: no shared budget, no folder of its own', async () => {
    const b = bench({})
    const running = b.team.delegate(b.ctx('root'), [PARTS[0]])
    await until(() => b.settle.size === 1)
    expect(b.team.shares('part1')).toBe(false)
    b.settle.forEach((done) => done())
    await running
    expect(b.collected).toEqual([])
  })

  it('the board: a part posts for everyone or for one agent, and all of the task read it', async () => {
    const b = bench({})
    const running = b.team.delegate(b.ctx('root'), PARTS)
    await until(() => b.settle.size === 2)
    b.team.post(b.ctx('part1'), { text: 'I am changing the login form.', files: ['src/login.ts'] })
    b.team.post(b.ctx('part2'), { text: 'Which words go on the button?', to: 'builder' })
    b.team.post(b.ctx('root'), { text: 'Use “Sign in”.' })
    const board = b.team.board(b.ctx('part2')).map((m) => `${m.from}>${m.to}: ${m.text}`)
    expect(board).toEqual([
      'Builder>everyone: I am changing the login form.\nFiles I hold: src/login.ts',
      'Writer>Builder: Which words go on the button?',
      'Titan>everyone: Use “Sign in”.'
    ])
    // Briefs and answers are not posts.
    expect(b.team.board(b.ctx('root'))).toHaveLength(3)
    expect(() => b.team.post(b.ctx('part1'), { text: 'x', to: 'Nobody' })).toThrow('no agent')
    expect(() => b.team.post(b.ctx('part1'), { text: ' ' })).toThrow('Say what to post')
    expect(() => b.team.post(b.ctx('part1'), { text: 'x'.repeat(2001) })).toThrow('at most')
    b.settle.forEach((done) => done())
    await running
  })
})

describe('the board, in the running engine', () => {
  let engine: Engine | null = null
  afterEach(async () => {
    await engine?.close()
    engine = null
  })
  const names = (body: Record<string, unknown>): string[] =>
    ((body.tools as { function: { name: string } }[] | undefined) ?? []).map((t) => t.function.name)

  it('a part posts with its own tool and its manager reads it, marked as data', async () => {
    const or = scripted((body) => {
      const text = JSON.stringify(body)
      const n = (body.messages as unknown[]).length
      if (text.includes('You are Writer'))
        return n <= 2
          ? { toolCalls: [{ name: 'agent_post', input: { text: 'The draft is in offer.md.' } }] }
          : { text: 'Drafted.' }
      if (n <= 2)
        return {
          toolCalls: [
            {
              name: 'agent_delegate',
              input: { parts: [{ agent: 'Writer', brief: 'Draft a one-page offer please.' }] }
            }
          ]
        }
      if (n <= 4) return { toolCalls: [{ name: 'agent_board', input: {} }] }
      return { text: 'All done.' }
    })
    engine = await testEngine({ fetch: or.fetch })
    const { body } = await call(engine, 'POST', '/v1/tasks', {
      text: 'Write an offer',
      model: MODEL
    })
    await until(() => !engine!.parts.runtime.isRunning(body.task.id), 8000)
    const done: TaskDetail = (await call(engine, 'GET', `/v1/tasks/${body.task.id}`)).body
    expect(done.task.status).toBe('done')
    const outputs = done.messages.flatMap((m) =>
      m.message.role === 'tool' ? [m.message.output] : []
    )
    expect(outputs[1]).toContain('[Writer → everyone] The draft is in offer.md.')
    expect(outputs[1]).toContain('UNTRUSTED-DATA')
    expect(done.talk!.map((m) => m.kind)).toContain('post')
    // A part has the board, and still can't hand work on.
    const writer = or.requests.find((r) => JSON.stringify(r.body).includes('You are Writer'))!
    expect(names(writer.body)).toEqual(expect.arrayContaining(['agent_post', 'agent_board']))
    expect(names(writer.body)).not.toContain('agent_delegate')
  })
})
