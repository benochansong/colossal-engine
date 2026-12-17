import { flight } from './route.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdirSync, writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const server = await createServer({ server: { host: '127.0.0.1', port: 5370 } })
await server.listen()
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  for (const mode of process.argv.slice(2).length
    ? process.argv.slice(2)
    : ['standard']) {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(server.resolvedUrls.local[0] + '?test')
    await page.waitForFunction(() => window.simulation)
    if (mode !== 'standard') await page.click('#' + mode)
    const { end, route } = await flight(page)
    console.log(mode, end.mode, end.time, end.history)
    assert.equal(end.difficulty, mode)
    assert.equal(end.mode, 'ending')
    if (mode === 'standard') {
      assert.equal(end.mode, 'ending')
      mkdirSync('.tools', { recursive: true })
      writeFileSync('.tools/route.json', JSON.stringify(route))
    }
    if (end.mode === 'ending') {
      await page.evaluate(() => simulation.advance(11))
      assert.equal(await page.evaluate(() => simulation.g.mode), 'won')
      assert.equal(
        await page.evaluate(async () => {
          const v = simulation.vault
          await v.flush()
          return v.saved.profile.completed.length
        }),
        1,
      )
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
