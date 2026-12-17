import { launch } from './launch.mjs'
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
  const context = await browser.newContext()
  const p = await context.newPage()
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  await p.addInitScript(() => {
    window.engineCount = 0
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...args) {
      if (this.type === 'triangle') window.engineCount++
      return start.apply(this, args)
    }
  })
  await p.goto(server.resolvedUrls.local[0] + '?test')
  await p.click('#languages [data-lang=ko]')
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
      q = typeof target === 'object' ? target : g[target] || { x: 0, z: -225 }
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
        q = typeof target === 'object' ? target : g[target] || { x: 0, z: -225 }
      const d = Math.hypot(q.x - g.p.x, q.z - g.p.z)
      if (d <= range || g.mode === 'won') return
      await steer(target)
      await hold(
        'w',
        Math.min(
          6,
          (d - range + 7) /
            (g.cargo.items.some((i) => i.kind === 'boost' && i.state === '장착')
              ? 13
              : 10) +
            0.7,
        ),
      )
      await hold('Space', 1.2)
    }
    throw Error(JSON.stringify(await read()))
  }
  for (const [i, side] of [-1, 1, 0, 0, 1].entries()) {
    const width = i === 1 ? 1920 : 1280
    await p.setViewportSize({ width, height: (width * 9) / 16 })
    await launch(p, i ? 'restart' : 'start')
    const fresh = await read()
    assert.deepEqual(
      [fresh.time, fresh.scrap, fresh.deck.length, fresh.side, fresh.practice],
      [0, 0, 3, 0, false],
    )
    assert.ok(fresh.deck.every((i) => i.kind === 'core' || i.hp === 60))
    assert.equal(
      fresh.emergencies +
        fresh.broken +
        fresh.droneClock +
        fresh.emergencyClock,
      0,
    )
    await hold('w', 11)
    await hold('Space', 1)
    await press('e')
    assert.equal((await read()).scrap, 30)
    if (i === 4) {
      await press('Escape')
      assert.equal((await read()).mode, 'pause')
      await press('Escape')
      assert.equal((await read()).mode, 'drive')
      console.log('3 restarts, single recovery and single pause toggle')
      break
    }
    await press('b')
    await p.click(side < 0 ? '#A2' : '#C2')
    assert.ok(
      await p
        .locator('#build section')
        .evaluate((e) => e.scrollHeight <= e.clientHeight),
    )
    await p.click('#install')
    assert.equal((await read()).scrap, 10)
    let observed = false
    await approach('enemy', 74)
    if (i === 3) {
      await wait(90)
      const stopped = await read()
      console.log(
        'stationary direct',
        stopped.hp,
        stopped.broken,
        stopped.blocks,
      )
      assert.equal(stopped.mode, 'lost')
      continue
    }
    for (let j = 0; j < 20; j++) {
      let g = await read()
      if (g.mode === 'lost' || !g.armor) break
      await steer('enemy', (side * Math.PI) / 2)
      await wait(3)
      const bus = (await read()).bus
      if (side && bus.reduced && !observed) {
        observed = true
        const hidden = await p.evaluate(() => {
          const g = simulation.g
          const before = [g.bus.reduced, g.wave, g.time, g.gun, g.bus.revision]
          Object.defineProperty(document, 'hidden', {
            configurable: true,
            value: true,
          })
          document.dispatchEvent(new Event('visibilitychange'))
          simulation.advance(15)
          delete document.hidden
          document.dispatchEvent(new Event('visibilitychange'))
          return [
            before,
            [g.bus.reduced, g.wave, g.time, g.gun, g.bus.revision],
          ]
        })
        assert.deepEqual(hidden[0], hidden[1])
        assert.equal(bus.grid.used, 3)
        assert.equal(bus.grid.supply, 3)
        assert.equal(
          bus.grid.consumers.find((c) => c.kind === 'shield').status,
          '가동',
        )
        if (i === 1) {
          await press('p')
          await p.waitForSelector('#panel')
          assert.equal(await p.locator('#resetPower').isVisible(), false)
          await press('q')
          const switched = await read()
          assert.equal(
            switched.bus.grid.consumers.find((c) => c.kind === 'shield').status,
            '전력 대기',
          )
          await p.waitForFunction(() =>
            document.querySelector('#power').innerText.includes('공격 우선'),
          )
          await p.screenshot({ path: 'dist/combat-power.jpg', quality: 90 })
          await press('Escape')
          assert.equal((await read()).mode, 'drive')
        }
      }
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
      console.log('loss', (await read()).hp, (await read()).broken)
      continue
    }
    assert.ok(observed)
    assert.equal((await read()).armor, 0)
    await approach('enemy', 30)
    await press('e')
    assert.equal((await read()).cargo.items[0].state, '장착')
    // Clear the wreck before swinging the long front corners around.
    await hold('s', 3)
    await hold('Space', 1)
    await approach('tower', 25)
    const g = await read()
    assert.equal(g.mode, 'won')
    console.log(width, side, g.time, g.blocks, g.hp, g.broken)
  }
  assert.equal(await p.evaluate(() => window.engineCount), 1)
  for (const width of [1280, 1920]) {
    await p.setViewportSize({ width, height: (width * 9) / 16 })
    await p.reload()
    await p.waitForFunction(() => window.simulation)
    await launch(p)
    const capture = async (name) => {
      await p.evaluate(
        () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r(true))),
          ),
      )
      await p.screenshot({ path: 'dist/' + name + width + '.jpg', quality: 85 })
    }
    await p.evaluate(() => (simulation.g.p.x = -40))
    await hold('w', 5.8)
    await capture('hill')
    await hold('w', 4)
    await hold('Space', 1.5)
    assert.ok((await read()).p.z < 146)
    await hold('s', 17)
    await hold('Space', 1)
    assert.ok((await read()).p.z > 210)
    await p.evaluate(() => Object.assign(simulation.g.p, { x: 43, z: 205 }))
    await hold('w', 5.5)
    await hold('Space', 1.5)
    await capture('pass')
    await p.mouse.move(width / 2, 300)
    await p.mouse.down({ button: 'right' })
    await p.mouse.move(width / 2 + 314, 300, { steps: 3 })
    await p.waitForFunction(() => simulation.view.lift > 0.1)
    await capture('pier')
    await p.mouse.up({ button: 'right' })
    await p.waitForFunction(
      () =>
        Math.abs(simulation.view.angle) < 0.05 && simulation.view.lift < 0.05,
    )
    await p.mouse.wheel(0, -1200)
    await p.waitForFunction(() => simulation.view.zoom === 28)
    await p.mouse.wheel(0, 2000)
    await p.waitForFunction(() => simulation.view.distance > 64)
    await hold('w', 6)
    await hold('Space', 1.5)
    assert.ok((await read()).p.z < 130)
    await p.keyboard.down('w')
    const other = await p.context().newPage()
    await other.bringToFront()
    const hidden = await p.evaluate(() => document.hidden)
    await p.bringToFront()
    await other.close()
    console.log('real tab hidden:', hidden)
    if (!hidden)
      await p.evaluate(() =>
        document.dispatchEvent(new Event('visibilitychange')),
      )
    await wait(1)
    await p.keyboard.up('w')
    assert.equal((await read()).speed, 0)
    console.log(
      width,
      'mound, passage, occlusion, orbit return, zoom, visibility reset',
    )
  }
  for (const width of [1280, 1920]) {
    await p.setViewportSize({ width, height: (width * 9) / 16 })
    await p.reload()
    await p.waitForFunction(() => window.simulation)
    const click = (id) => p.click('#' + id)
    const capture = async (name) => {
      await p.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() =>
              requestAnimationFrame(() => resolve(true)),
            ),
          ),
      )
      await p.screenshot({ path: 'dist/' + name + width + '.jpg', quality: 90 })
    }
    const travel = async (x, z) => {
      const g = await read()
      await steer({ x, z })
      await wait(0.2)
      const d = Math.hypot(x - g.p.x, z - g.p.z)
      if (x === -100 && (await read()).deck.some((i) => i.kind === 'crane')) {
        await p.keyboard.down('w')
        await wait(d / 10 + 1 - 1.55)
        const frozen = await p.evaluate(() => {
          const g = simulation.g
          Object.defineProperty(document, 'hidden', {
            configurable: true,
            value: true,
          })
          const progress = g.craneClock
          simulation.advance(3)
          delete document.hidden
          return [progress, g.craneClock]
        })
        assert.equal(frozen[0], frozen[1])
        assert.ok(frozen[0] > 0 && frozen[0] < 0.5)
        await wait(1.55)
        await p.keyboard.up('w')
      } else await hold('w', d / 10 + 1)
      await hold('Space', 1.4)
      const next = await read()
      assert.ok(
        Math.hypot(x - next.p.x, z - next.p.z) < 8,
        JSON.stringify(next.p),
      )
      assert.equal(next.engaged, false)
    }
    for (const [run, both] of [true, false, true].entries()) {
      await launch(p, !run ? 'start' : 'restart')
      const start = await read()
      assert.deepEqual(
        [
          start.auto,
          start.restores,
          start.circuits,
          start.collected.length,
          start.crafted.length,
          start.haul,
        ],
        [0, 0, 0, 0, 0, 0],
      )
      await travel(0, 120)
      await press('e')
      await press('b')
      await click('A2')
      await click('install')
      await travel(-65, 120)
      await press('e')
      if (both) await capture('factory')
      await travel(-115, 85)
      await press('e')
      await press('b')
      await click('generator')
      await click('A3')
      if (both) {
        await click('crane')
        await click('C1')
      } else {
        await click('drone')
        await click('C3')
      }
      await click('install')
      for (const [x, z] of [
        [-100, 45],
        [-63, 45],
        [-26, 65],
      ])
        await travel(x, z)
      if (both) {
        assert.equal((await read()).auto, 15)
        await press('b')
        await click('drone')
        await click('C3')
        await capture('craft')
        assert.ok(
          await p
            .locator('#build section')
            .evaluate((e) => e.scrollHeight <= e.clientHeight),
        )
        await click('install')
      }
      const ready = await read()
      assert.deepEqual(
        [
          ready.scrap,
          ready.circuits,
          ready.bus.grid.used,
          ready.bus.grid.supply,
        ],
        [5, 0, both ? 9 : 8, 12],
      )
      await approach('enemy', 74)
      if (run === 2) {
        await wait(90)
        const stopped = await read()
        console.log(
          'stationary combined',
          stopped.hp,
          stopped.broken,
          stopped.blocks,
        )
        assert.deepEqual(
          [stopped.armor, stopped.hp, stopped.broken, stopped.blocks],
          [0, 16, 1, 9],
        )
        continue
      }
      let sawFault = false
      for (let n = 0; n < 55; n++) {
        const g = await read()
        if (!g.armor || g.mode === 'lost') break
        await steer('enemy', -Math.PI / 2)
        if (!both && g.hp < 100 && !g.repairs) await press('r')
        await wait(0.85)
        const live = await read()
        if (!sawFault && live.bus.reduced) {
          sawFault = true
          assert.equal(live.bus.grid.supply, 9)
          if (both) await press('p')
          await capture(both ? 'drone' : 'insufficient')
          if (both) await press('p')
        }
      }
      const after = await read()
      assert.ok(sawFault)
      assert.deepEqual(
        [after.armor, after.restores, after.scrap, after.repairs],
        [0, both ? 1 : 0, 0, both ? 0 : 1],
      )
      await approach('enemy', 30)
      await press('e')
      await hold('s', 3)
      await hold('Space', 1)
      await approach('tower', 25)
      assert.equal((await read()).mode, 'won')
      if (both) await capture('return')
      console.log(
        width,
        both ? 'combined' : 'repair first',
        after.manual,
        after.auto,
        after.restores,
        after.hp,
        after.broken,
        'return OK',
      )
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
