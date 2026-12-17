import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 5357 } })
await server.listen()
let browser
try {
  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader'],
  })
  const p = await browser.newPage()
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e)
  })
  await p.addInitScript(() => {
    window.motors = 0
    const start = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...args) {
      if (this.type === 'triangle') window.motors++
      return start.apply(this, args)
    }
  })
  const read = () => p.evaluate(() => simulation.g)
  const press = (k) => p.keyboard.press(k)
  const click = (id) => p.click('#' + id)
  const frame = () =>
    p.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r(true))),
        ),
    )
  const wait = (t) => p.evaluate((t) => simulation.advance(t), t)
  const hold = async (k, t) => {
    await p.keyboard.down(k)
    await wait(t)
    await p.keyboard.up(k)
  }
  const capture = async (name, width) => {
    await frame()
    await p.screenshot({ path: 'dist/' + name + width + '.jpg', quality: 90 })
  }
  const init = async () => {
    await p.goto(server.resolvedUrls.local[0] + '?test')
    await click('start')
  }
  async function select(key) {
    await press('g')
    await click('pick-' + key)
    await click('swap')
    assert.equal((await read()).kind, key)
  }
  for (const width of [1280, 1920]) {
    await p.setViewportSize({ width, height: (width * 9) / 16 })
    await init()
    await press('g')
    await capture('garage', width)
    assert.ok(
      await p
        .locator('#garage section')
        .evaluate(
          (e) => e.offsetHeight <= innerHeight && e.offsetWidth <= innerWidth,
        ),
    )
    assert.ok(
      await p
        .locator('#swap')
        .evaluate((e) => e.getBoundingClientRect().right <= innerWidth),
    )
    await press('Escape')
    for (const key of ['track', 'wheel', 'leg']) {
      await select(key)
      await p.mouse.move(670, 360)
      await p.mouse.down({ button: 'right' })
      await p.mouse.move(915, 280)
      await p.mouse.up({ button: 'right' })
      await wait(2.2)
      await capture(key, width)
      if (key === 'leg') {
        await p.evaluate(() => {
          const g = simulation.g
          g.p.x = 43
          for (const f of g.gear.feet) f.x += 43
        })
        await hold('w', 9)
        await capture('narrow', width)
        await hold('w', 4)
        assert.ok((await read()).p.z < 140)
      }
      await init()
    }
    for (let i = 0; i < 10; i++) await select(i % 2 ? 'track' : 'wheel')
    assert.equal(await p.evaluate(() => window.motors), 1)
    assert.equal((await read()).time, 0)
    await press('Escape')
    assert.equal((await read()).mode, 'pause')
    await press('Escape')
    await clickFree()
    async function clickFree() {
      await p.goto(server.resolvedUrls.local[0] + '?test')
      await click('free')
      await click('shield')
      await click('A2')
      await click('install')
      await select('leg')
      await click('home')
      await click('start')
      assert.equal((await read()).kind, 'track')
    }
  }
  for (const key of ['track', 'wheel', 'leg']) {
    await p.setViewportSize({ width: 1280, height: 720 })
    await init()
    await hold('d', 100 / 60)
    await wait(0.3)
    await select(key)
    await hold('w', key === 'track' ? 32 : key === 'leg' ? 33 : 36)
    const course = await read()
    console.log('course', key, course.p, course.trial.last)
    assert.equal(course.trial.last.length, 4)
    await capture('finish-' + key, 1280)
    await init()
    await select(key)
    const pilot = async (stage) =>
      p.evaluate((stage) => {
        const { g, advance } = simulation
        const buttons = new Set()
        const set = (key, on) => {
          if (on === buttons.has(key)) return
          if (on) buttons.add(key)
          else buttons.delete(key)
          window.dispatchEvent(
            new KeyboardEvent(on ? 'keydown' : 'keyup', { code: key }),
          )
        }
        for (let i = 0; i < 7000 && g.mode === 'drive'; i++) {
          const q =
            stage === 'yard'
              ? { x: 0, z: 120 }
              : stage === 'home'
                ? { x: 0, z: -225 }
                : g.enemy
          const d = Math.hypot(q.x - g.p.x, q.z - g.p.z)
          if (
            (stage === 'yard' && d < 12) ||
            (stage === 'wreck' && d < 27.5) ||
            (stage === 'fight' && !g.armor)
          )
            break
          const guard = stage === 'fight' && d < 69
          const diff =
            Math.atan2(q.x - g.p.x, g.p.z - q.z) -
            g.yaw -
            (guard ? Math.PI / 2 : 0)
          const angle = Math.atan2(Math.sin(diff), Math.cos(diff))
          const turning = Math.abs(angle) > 0.085
          const go = guard
            ? g.kind === 'wheel' && Math.abs(angle) > 0.3 && g.speed < 6
            : Math.abs(angle) < 0.45 || (g.kind === 'wheel' && g.speed < 6)
          set('KeyW', go)
          set('KeyA', turning && angle < 0)
          set('KeyD', turning && angle > 0)
          set('Space', guard && !turning && g.speed > 0.1)
          advance(1 / 60)
        }
        for (const b of buttons) set(b, false)
      }, stage)
    await pilot('yard')
    await hold('Space', 2.5)
    await press('e')
    assert.equal((await read()).scrap, 30)
    await press('b')
    await click('C2')
    await click('install')
    await pilot('fight')
    const battle = await read()
    console.log('battle', key, battle.p, battle.hp, battle.blocks, battle.armor)
    assert.equal(battle.armor, 0)
    await pilot('wreck')
    await press('e')
    assert.ok((await read()).drive)
    await hold('s', 4)
    await hold('Space', 1)
    await pilot('home')
    const result = await read()
    console.log('home', key, result.p, result.mode)
    assert.equal(result.mode, 'won')
    await click('restart')
    assert.equal((await read()).kind, key)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
