// A coding job looks at the page it built (decisions §110.6), with a real model
// and the laptop's real browser. The page as given scrolls sideways on a phone
// and has grey text on grey. The job must call the look, have its pictures put
// into words, and leave a page that fits a phone.
//
// IT SPENDS CREDITS (a few cents), so it runs only when asked for by name:
//
//   TITAN_LOOK=1 pnpm vitest run -c vitest.live.config.mts test/live/code-look.live.ts
//
//   TITAN_LOOK_MODELS   OpenRouter models, comma separated (default anthropic/claude-haiku-5.5)
import { readFileSync, writeFileSync } from 'fs'
import { join } from 'path'
import { describe, expect, it } from 'vitest'

import { createBrowserHost } from '../../src/engine/lib/browser'
import { startEngine } from '../../src/engine/lib/engine'
import { serveFolder } from '../../src/engine/lib/sites/local-page'
import { runQa } from '../../src/engine/lib/sites/qa'
import { tempFolder } from '../helpers'

const MODELS = (process.env.TITAN_LOOK_MODELS ?? 'anthropic/claude-haiku-5.5')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean)

function devKey(): string | null {
  try {
    const env = readFileSync(join(__dirname, '../../.env'), 'utf8')
    return /^OPENROUTER_API_KEY=(.+)$/m.exec(env)?.[1]?.trim() || null
  } catch {
    return process.env.OPENROUTER_API_KEY ?? null
  }
}

const PAGE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Honey prices</title>
    <style>
      body { margin: 0; font-family: Arial, sans-serif; background: #d9d9d9; }
      .wrap { width: 1100px; margin: 0 auto; padding: 40px; }
      h1 { color: #c4c4c4; }
      .plans { display: flex; gap: 24px; }
      .plan { width: 340px; padding: 24px; background: #cfcfcf; color: #bdbdbd; }
    </style>
  </head>
  <body>
    <div class="wrap">
      <h1>Honey, straight from the hive</h1>
      <div class="plans">
        <div class="plan"><h2>Jar</h2><p>500 g of acacia honey.</p><p>8 EUR</p></div>
        <div class="plan"><h2>Box</h2><p>Six jars, delivered.</p><p>42 EUR</p></div>
        <div class="plan"><h2>Monthly</h2><p>Two jars every month.</p><p>15 EUR</p></div>
      </div>
    </div>
  </body>
</html>
`

const key = devKey()

describe.runIf(key && process.env.TITAN_LOOK === '1')('a coding job looks at its page', () => {
  for (const model of MODELS) {
    it(
      `${model}: looks, has the pictures described, and leaves a page that fits a phone`,
      async () => {
        const dataDir = tempFolder('titan117-look-data-')
        const dir = tempFolder('titan117-look-site-')
        writeFileSync(join(dir, 'index.html'), PAGE)
        const engine = await startEngine({
          dataDir,
          appVersion: '0.0.0-look',
          coreDirs: [dataDir],
          allowedOrigins: ['titan117://app'],
          openRouterKey: key,
          locked: false,
          browser: createBrowserHost({
            profileDir: join(dataDir, 'browser-profile'),
            headless: true
          }),
          loadLlama: async () => {
            throw new Error('No local model here.')
          },
          probeLlama: async () => ({ ok: true, gpu: null, vramBytes: 0, gpuName: null })
        })
        let activity: { kind: string; tool: string | null; summary: string; costUsd: number }[]
        let costUsd: number
        try {
          engine.addFolder(dir)
          const created = engine.parts.runtime.start(
            `The project in ${dir}: the pricing page (index.html) scrolls sideways on a phone and its text is hard to read. Fix the page’s layout and colours with the coding engine, and have it look at the page before it finishes. Don’t commit.`,
            `openrouter:${model}`
          )
          const end = Date.now() + 8 * 60_000
          while (engine.parts.runtime.isRunning(created.id) && Date.now() < end) {
            for (const approval of engine.parts.store.listApprovals({
              taskId: created.id,
              status: 'pending'
            }))
              engine.parts.permissions.answer(approval.id, 'approve', 'window')
            await new Promise((r) => setTimeout(r, 100))
          }
          if (engine.parts.runtime.isRunning(created.id)) engine.parts.runtime.cancel(created.id)
          await engine.parts.runtime.settled(created.id)
          activity = engine.parts.store.listActivity(created.id)
          costUsd = engine.parts.store.getTask(created.id)!.costUsd
        } finally {
          await engine.close()
        }

        const looks = activity.filter((a) => a.tool === 'page_look' && a.kind === 'tool')
        const described = activity.filter((a) => a.summary.startsWith('Looked at the page:'))
        console.log(
          [
            `${model}: $${costUsd.toFixed(4)}, ${looks.length} look(s), ${described.length} described`,
            ...activity
              .filter((a) => a.tool === 'page_look' || a.summary.startsWith('Looked at the page'))
              .map((a) => `  ${a.kind} ${a.summary.slice(0, 160)} $${a.costUsd}`)
          ].join('\n')
        )

        // Judged by the browser, not by what the model says: the page now fits a phone.
        const server = await serveFolder(dir)
        let fits: boolean
        try {
          const [phone] = await runQa(
            [`${server.origin}/`],
            { sizes: ['phone'] },
            {
              net: { check: async () => undefined } as never
            }
          )
          fits = !phone.error && !phone.overflow
        } finally {
          await server.close()
        }
        expect(looks.length, 'the job looked at the page').toBeGreaterThan(0)
        expect(described.length, 'the pictures were put into words').toBeGreaterThan(0)
        expect(fits, 'the page fits a phone now').toBe(true)
      },
      10 * 60_000
    )
  }
})
