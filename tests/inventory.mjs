import { launch } from './launch.mjs'
import { pilot } from './pilot.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 5359 } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader'],
  })
  const p = await browser.newPage(),
    errors = []
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  p.setDefaultTimeout(8000)
  const read = () => p.evaluate(() => simulation.g)
  const click = (id) => p.click('#' + id),
    press = (k) => p.keyboard.press(k)
  const wait = (t) => p.evaluate((t) => simulation.advance(t), t)
  const hold = async (k, t) => {
    await p.keyboard.down(k)
    await wait(t)
    await p.keyboard.up(k)
  }
  const go = async (x, z) => {
    await pilot(p, { x, z })
    await hold('Space', 2)
    const g = await read()
    assert.ok(
      Math.hypot(g.p.x - x, g.p.z - z) < 4,
      'blocked ' + JSON.stringify(g.p) + ' target ' + x + ',' + z,
    )
  }
  const pick = (kind) => p.click('[id^="part-' + kind + '-"]')
  await p.goto(server.resolvedUrls.local[0] + '?test')
  for (const width of [1280, 1920]) {
    const capture = async (n) => {
      await p.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r(true))),
          ),
      )
      await p.screenshot({ path: 'dist/' + n + width + '.jpg', quality: 90 })
    }
    await p.setViewportSize({ width, height: (width * 9) / 16 })
    await launch(p, width === 1280 ? 'start' : 'restart')
    assert.equal((await read()).cargo.items.length, 0)
    await pilot(p, 'yard')
    await hold('Space', 2.5)
    await press('e')
    await press('b')
    await click('C2')
    await click('install')
    await pilot(p, 'fight')
    assert.equal((await read()).armor, 0)
    await pilot(p, 'wreck')
    await press('e')
    await hold('s', 4)
    await press('i')
    assert.equal((await read()).cargo.panel, 'read')
    await hold('Space', 2)
    await capture('readCargo')
    await click('manageParts')
    assert.equal((await read()).cargo.panel, 'manage')
    await press('Escape')
    await go(12, -43)
    await go(-26, -95)
    await capture('echoWreck')
    await press('e')
    assert.equal((await read()).cargo.items.length, 2)
    await click('bag')
    await pick('damper')
    await capture('compare')
    assert.ok(
      await p
        .locator('#locker')
        .evaluate((el) => el.scrollHeight <= el.clientHeight),
    )
    await click('wear')
    await press('Escape')
    await go(-26, -155)
    await press('e')
    assert.equal((await read()).cargo.items.length, 3)
    await press('i')
    await pick('brake')
    await click('reclaim')
    await capture('recycle')
    assert.equal(await p.evaluate(() => document.activeElement.id), 'keep')
    await press('Escape')
    assert.equal((await read()).cargo.panel, 'manage')
    if (width === 1920) {
      await click('reclaim')
      await click('destroy')
      await pick('damper')
      await click('wear')
      await click('reclaim')
      await click('destroy')
      assert.equal((await read()).scrap, 35)
      await press('i')
      await press('r')
      await wait(0.2)
      await press('i')
      const frozen = await read()
      await wait(5)
      assert.equal((await read()).repair, frozen.repair)
      await press('i')
      await wait(2)
      assert.equal((await read()).scrap, 30)
    } else await press('Escape')
    await pilot(p, 'home')
    const g = await read()
    assert.equal(g.mode, 'won', JSON.stringify(g.p))
    await capture('inventoryEnd')
    console.log(
      width,
      g.mode,
      g.cargo.items.map((i) => i.state),
      g.scrap,
      g.circuits,
      g.hp,
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
