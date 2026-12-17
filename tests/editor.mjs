import { launch } from './launch.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 5356 } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader'],
  })
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (err) => {
    console.error(err)
    errors.push(err)
  })
  p.setDefaultTimeout(15000)
  const click = (id) => p.click('#' + id)
  const key = (k) => p.keyboard.press(k)
  const state = () => p.evaluate(() => simulation.g)
  const frame = () =>
    p.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r(true))),
        ),
    )
  for (const width of [1280, 1920]) {
    await p.setViewportSize({ width, height: (width * 9) / 16 })
    await p.goto(server.resolvedUrls.local[0] + '?test')
    await p.click('#languages [data-lang=ko]')
    await p.waitForFunction(() => window.simulation)
    await click('free')
    await click('shield')
    await p.hover('#A2')
    await frame()
    assert.equal((await state()).scrap, 90)
    await click('A2')
    await click('turret')
    await click('C1')
    assert.match(await p.innerText('#reason'), /전력 3 부족/)
    await click('generator')
    await click('A3')
    await click('turret')
    await click('C1')
    await p.mouse.move(1, 1)
    await frame()
    await p.screenshot({ path: 'dist/editor' + width + '.jpg', quality: 90 })
    await click('install')
    await frame()
    assert.equal((await state()).scrap, 25)
    await p.mouse.wheel(0, 275)
    await p.waitForFunction(() => simulation.view.distance > 48)
    await p.mouse.move(500, 300)
    await p.mouse.down({ button: 'right' })
    await p.mouse.move(690, 337)
    await frame()
    await p.screenshot({ path: 'dist/design' + width + '.jpg', quality: 90 })
    await p.mouse.up({ button: 'right' })
    await click('previewPower')
    const check = async (used, supply) => {
      await frame()
      const g = await state()
      assert.deepEqual(
        [g.bus.grid.used, g.bus.grid.supply, g.scrap],
        [used, supply, 25],
      )
    }
    const capture = async (name) => {
      await p.mouse.move(width / 2, 300)
      await frame()
      await p.screenshot({ path: 'dist/' + name + width + '.jpg', quality: 90 })
    }
    await check(9, 12)
    assert.ok(
      await p
        .locator('#panel')
        .evaluate(
          (el) =>
            el.scrollHeight <= el.clientHeight &&
            el.scrollWidth <= el.clientWidth,
        ),
    )
    await capture('normal')
    await p.hover('#test-A3-0')
    assert.match(await p.innerText('#prediction'), /C1.*정지/)
    await click('test-A3-0')
    await check(6, 6)
    await capture('shortage')
    await key('q')
    await frame()
    assert.equal(
      (await state()).bus.grid.consumers.find((c) => c.cell === 'A2').status,
      '전력 대기',
    )
    await click('test-B3-0')
    await check(0, 0)
    await capture('blackout')
    await click('test-A3-6')
    await check(6, 6)
    await click('test-B3-6')
    await check(9, 12)
    await click('switch-A2')
    await check(6, 12)
    await click('test-A3-3')
    await check(6, 9)
    await click('resetPower')
    await check(9, 12)
    await key('b')
    assert.equal((await state()).bus.panel, false)
    await click('A3')
    await click('remove')
    await frame()
    assert.match(await p.innerText('#reason'), /전력 3 부족/)
    await click('move')
    await click('A1')
    await key('Control+z')
    assert.equal((await state()).editor.history.length, 0)
    await click('restore')
    await click('yes')
    await click('cancel')
    await click('stay')
    assert.equal((await state()).editor.draft.length, 3)
    await click('cancel')
    await click('yes')
    assert.equal((await state()).deck.length, 6)
    await key('h')
    await frame()
    await click('healthB3')
    await click('damage')
    await click('damage')
    await capture('smoke')
    await key('p')
    await frame()
    assert.ok((await state()).bus.panel && !(await state()).service)
    assert.match(await p.innerText('#units'), /내구도 손상/)
    await click('test-B3-0')
    await key('h')
    await click('break')
    await frame()
    assert.equal((await state()).deck.find((i) => i.cell === 'B3').hp, 0)
    await click('fix')
    await click('reset')
    await check(9, 12)
    await key('b')
    await click('restore')
    await click('yes')
    await click('generator')
    await click('A3')
    await click('crane')
    await click('C1')
    await click('drone')
    await click('C3')
    await click('install')
    await key('h')
    for (const cell of ['C1', 'C3']) {
      await click('health' + cell)
      await click('break')
      await frame()
      assert.equal(
        (await state()).bus.grid.consumers.find((i) => i.cell === cell).status,
        '파손',
      )
      await click('fix')
      await click('fix')
    }
    await click('reset')
    await frame()
    assert.equal((await state()).scrap, 25)
    await click('home')
    await launch(p, 'start')
    assert.equal((await state()).scrap, 0)
    await key('b')
    assert.equal((await state()).mode, 'drive')
    await p.evaluate(() =>
      Object.assign(simulation.g, {
        p: { x: -40, z: 194 },
        yaw: 0.5,
        salvaged: true,
        scrap: 30,
      }),
    )
    await p.mouse.wheel(0, 300)
    await frame()
    const zoom = await p.evaluate(() => simulation.view.zoom)
    await key('b')
    await p.hover('#A2')
    await frame()
    await p.screenshot({ path: 'dist/slope' + width + '.jpg', quality: 86 })
    await click('A2')
    await click('install')
    for (const [from, to, s] of [
      ['A2', 'C2', 1],
      ['C2', 'A2', -1],
    ]) {
      await key('b')
      await click(from)
      await click('move')
      await click(to)
      await p.mouse.wheel(0, -100)
      await key('w')
      await key('r')
      await click('install')
      const g = await state()
      assert.equal(g.side, s)
      assert.equal(g.scrap, 10)
      assert.equal(g.editor, undefined)
      assert.equal(await p.evaluate(() => simulation.view.zoom), zoom)
      await p.mouse.move(400, 200)
      await p.mouse.down({ button: 'right' })
      await p.mouse.move(556, 205)
      await frame()
      await p.evaluate((s) => {
        const g = simulation.g
        g.enemy = {
          x: g.p.x + s * 55 * Math.cos(g.yaw),
          z: g.p.z + s * 55 * Math.sin(g.yaw),
        }
        simulation.advance(2.2)
      }, s)
      await frame()
      assert.match(
        await p.innerText('#alert'),
        s === 1 ? /우현 방어 가능/ : /좌현 방어 가능/,
      )
      await p.evaluate(() => simulation.advance(1.8))
      assert.equal((await state()).hp, 96)
      await p.mouse.up({ button: 'right' })
      await p.evaluate(() =>
        Object.assign(simulation.g, {
          engaged: false,
          hp: 100,
          enemy: { x: 55, z: -30 },
        }),
      )
    }
    await p.evaluate(() => {
      const g = simulation.g
      g.enemy = {
        x: g.p.x - 60 * Math.sin(g.yaw),
        z: g.p.z + 60 * Math.cos(g.yaw),
      }
      g.wave = 2
      g.bus.waves = 0
      simulation.advance(0.1)
    })
    await key('h')
    await frame()
    await p.mouse.move(540, 200)
    await p.mouse.down({ button: 'right' })
    await p.mouse.move(780, 260)
    await frame()
    assert.match(await p.innerText('#alert'), /B3 발전기/)
    const clear = await p.evaluate(() => {
      const rect = (id) => document.getElementById(id).getBoundingClientRect()
      return rect('alert').left > rect('service').right
    })
    assert.ok(clear)
    await capture('warning')
    await p.mouse.up({ button: 'right' })
    await p.evaluate(() => simulation.advance(6))
    await click('healthB3')
    await frame()
    assert.equal((await state()).deck.find((i) => i.cell === 'B3').hp, 20)
    await capture('maintenance')
    await click('manualFix')
    await key('p')
    await frame()
    assert.ok((await state()).bus.panel && !(await state()).service)
    await p.evaluate(() => simulation.advance(2))
    await frame()
    assert.equal((await state()).deck.find((i) => i.cell === 'B3').hp, 50)
    assert.equal((await state()).scrap, 5)
    await capture('limited')
    await p.evaluate(() => {
      const g = simulation.g
      g.enemy = { x: 220, z: 0 }
      g.scrap = 0
      g.deck.find((i) => i.cell === 'B3').hp = 0
      simulation.advance(1)
    })
    const before = await state()
    assert.ok(before.emergencyClock > 0)
    await p.evaluate(() => {
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: true,
      })
      document.dispatchEvent(new Event('visibilitychange'))
      simulation.advance(10)
      delete document.hidden
      document.dispatchEvent(new Event('visibilitychange'))
    })
    assert.equal((await state()).emergencyClock, before.emergencyClock)
    console.log(
      width,
      'design, power, undo, reset, isolation, slope, both shields, orbit passed',
    )
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
