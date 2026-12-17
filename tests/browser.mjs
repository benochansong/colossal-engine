import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const server = await createServer({ server: { host: '127.0.0.1', port: 5355 } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader'],
  })
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await p.goto(server.resolvedUrls.local[0] + '?test')
  await p.waitForFunction(() => window.simulation)
  const read = () => p.evaluate(() => simulation.g)
  const wait = (t) => p.evaluate((t) => simulation.advance(t), t)
  const press = (k) => p.keyboard.press(k)
  const hold = async (k, t) => {
    await p.keyboard.down(k)
    await wait(t)
    await p.keyboard.up(k)
  }
  async function steer(target, offset = 0) {
    const g = await read(),
      q = g[target] || { x: 0, z: -225 }
    const diff = Math.atan2(q.x - g.p.x, g.p.z - q.z) - offset - g.yaw
    const angle = Math.atan2(Math.sin(diff), Math.cos(diff))
    await hold(
      angle > 0 ? 'd' : 'a',
      Math.round(((Math.abs(angle) * 180) / Math.PI / 55) * 60) / 60,
    )
  }
  async function approach(target, range) {
    for (let i = 0; i < 12; i++) {
      const g = await read(),
        q = g[target] || { x: 0, z: -225 }
      const d = Math.hypot(q.x - g.p.x, q.z - g.p.z)
      if (d <= range || g.mode === 'won') return
      await steer(target)
      await hold('w', Math.min(6, (d - range + 7) / (g.drive ? 13 : 10) + 0.7))
      await hold('Space', 1.2)
    }
    throw Error(JSON.stringify(await read()))
  }
  for (const [i, side] of [-1, 1, 0, 1].entries()) {
    const width = i === 1 ? 1920 : 1280
    await p.setViewportSize({ width, height: (width * 9) / 16 })
    await p.click(i ? '#restart' : '#start')
    assert.equal((await read()).time, 0)
    await hold('w', 11)
    await hold('Space', 1)
    await press('e')
    assert.equal((await read()).scrap, 30)
    if (i === 3) {
      await press('Escape')
      assert.equal((await read()).mode, 'pause')
      await press('Escape')
      assert.equal((await read()).mode, 'drive')
      console.log('3 restarts, single recovery and single pause toggle')
      break
    }
    await press('b')
    await p.click(side < 0 ? '#port' : '#star')
    assert.ok(
      await p
        .locator('#build section')
        .evaluate((e) => e.scrollHeight <= e.clientHeight),
    )
    await p.click('#install')
    assert.equal((await read()).scrap, 10)
    await approach('enemy', 74)
    for (let j = 0; j < 16; j++) {
      let g = await read()
      if (g.mode === 'lost' || !g.armor) break
      await steer('enemy', (side * Math.PI) / 2)
      await wait(3)
      if (side && j === 1) {
        await press('r')
        await wait(0.3)
        await press('Escape')
        const before = await read()
        assert.ok(before.repair > 0)
        await wait(10)
        assert.deepEqual(await read(), before)
        await press('Escape')
      }
    }
    if (!side) {
      assert.equal((await read()).mode, 'lost')
      console.log('loss')
      continue
    }
    assert.equal((await read()).armor, 0)
    await approach('enemy', 30)
    await press('e')
    assert.ok((await read()).drive)
    await approach('tower', 25)
    const g = await read()
    assert.equal(g.mode, 'won')
    console.log(width, side, g.time, g.blocks)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
