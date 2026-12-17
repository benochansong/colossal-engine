import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { flight } from './route.mjs'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('reports', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 5371 } })
await server.listen()
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage(),
    cdp = await p.context().newCDPSession(p)
  await p.addInitScript(() => {
    const raf = window.requestAnimationFrame.bind(window),
      interval = window.setInterval.bind(window),
      cancel = window.clearInterval.bind(window)
    const active = new Set()
    window.loops = 0
    window.intervalCount = () => active.size
    window.requestAnimationFrame = (cb) => {
      loops++
      return raf((t) => {
        loops--
        cb(t)
      })
    }
    window.setInterval = (...args) => {
      const id = interval(...args)
      active.add(id)
      return id
    }
    window.clearInterval = (id) => {
      active.delete(id)
      cancel(id)
    }
  })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.goto(server.resolvedUrls.local[0] + '?test')
  await p.waitForFunction(() => !!window.simulation)
  const click = (id) => p.click('#' + id),
    press = (k) => p.keyboard.press(k),
    read = () => p.evaluate(() => simulation.g)
  const wait = (dt) => p.evaluate((t) => simulation.advance(t), dt)
  const rows = []
  async function measure(stage) {
    await p.waitForSelector('#title')
    await cdp.send('HeapProfiler.collectGarbage')
    const { nodes, jsEventListeners } = await cdp.send('Memory.getDOMCounters')
    const snap = await p.evaluate(() => ({
      loops,
      intervals: intervalCount(),
      ...simulation.info.memory,
      voices: simulation.stats.voices,
      particles: simulation.stats.particles,
      heap: performance.memory?.usedJSHeapSize,
    }))
    const row = { stage, ...snap, nodes, jsEventListeners }
    console.log(row)
    rows.push(row)
    assert.equal(row.loops, 1)
    assert.equal(row.voices, 0)
  }
  // Warm all regions, then compare identical title screens.
  for (let i = 0; i <= 3; i++) {
    const { end } = await flight(p)
    assert.equal(end.mode, 'ending')
    await wait(1)
    await click('skip')
    await click('exitRun')
    await measure('ending-' + i)
    assert.equal(
      await p.evaluate(async () => {
        const v = simulation.vault
        await v.flush()
        return v.saved.profile.completed.length
      }),
      i + 1,
    )
  }
  for (let i = 0; i <= 10; i++) {
    await click('duel')
    await click('fight')
    await wait(3.1)
    await p.keyboard.down('w')
    await wait(1)
    await p.keyboard.up('w')
    await wait(100)
    assert.ok(['lost', 'won'].includes((await read()).mode))
    await click('retry')
    await wait(100)
    await click('toTitle')
    if ([0, 1, 5, 10].includes(i)) await measure('retry-' + i)
  }
  assert.deepEqual(errors, [])
  writeFileSync(
    'reports/' + (process.argv[2] || 'stability') + '.json',
    JSON.stringify(rows, null, 2) + '\n',
  )
  for (const row of rows.slice(-3)) {
    assert.equal(row.geometries, rows.at(-4).geometries)
    assert.equal(row.textures, rows.at(-4).textures)
    assert.equal(row.jsEventListeners, rows.at(-4).jsEventListeners)
  }
} finally {
  await b.close()
  await server.close()
}
