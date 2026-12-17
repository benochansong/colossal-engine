import { launch } from './launch.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 5358 } })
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
  p.setDefaultTimeout(12000)
  const state = () => p.evaluate(() => simulation.g)
  const click = (id) => p.click('#' + id)
  const wait = (t) => p.evaluate((t) => simulation.advance(t), t)
  const frame = () =>
    p.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r(true))),
        ),
    )
  const capture = async (name) => {
    await frame()
    await p.screenshot({ path: 'dist/' + name + '.jpg', quality: 90 })
  }
  await p.goto(server.resolvedUrls.local[0] + '?test')
  await p.click('#languages [data-lang=ko]')
  await click('duel')
  for (const width of [1280, 1920]) {
    await p.setViewportSize({ width, height: (width * 9) / 16 })
    await capture('opponents' + width)
    assert.ok(
      await p
        .locator('#match section')
        .evaluate(
          (e) => e.offsetHeight <= innerHeight && e.offsetWidth <= innerWidth,
        ),
    )
  }
  await p.setViewportSize({ width: 1280, height: 720 })
  for (const foe of ['echo', 'bell', 'saw'])
    for (const kind of ['track', 'wheel', 'leg']) {
      await click('foe-' + foe)
      await click('sim-' + kind)
      await click('port')
      await click('fight')
      await wait(3)
      assert.equal((await state()).time, 0)
      if (kind === 'track' && foe !== 'saw') {
        await wait(2.5)
        if (foe === 'bell') await wait(3.1)
        await capture(foe)
        await wait(foe === 'bell' ? 0.38 : 3.48)
        await p.keyboard.press('Escape')
        const before = await state()
        await wait(10)
        assert.deepEqual(await state(), before)
        await p.keyboard.press('Escape')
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
        assert.equal((await state()).wave, before.wave)
        if (foe === 'bell') {
          await p.mouse.move(500, 360)
          await p.mouse.down({ button: 'right' })
          await p.mouse.move(790, 380)
          await p.mouse.up({ button: 'right' })
          await wait(0.04)
          assert.equal((await state()).ai.success, 1)
        }
        await clickPause()
        async function clickPause() {
          await p.keyboard.press('Escape')
          await click('quitDuel')
          await click('fight')
          await wait(3)
        }
      }
      const play = async (frames) =>
        p.evaluate((frames) => {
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
          for (let i = 0; i < frames && g.mode === 'drive'; i++) {
            const a = g.ai
            if (g.foe === 'saw') {
              const diff =
                Math.atan2(g.enemy.x - g.p.x, g.p.z - g.enemy.z) -
                g.yaw +
                Math.PI / 2
              const angle = Math.atan2(Math.sin(diff), Math.cos(diff))
              const wheel = g.kind === 'wheel',
                turn = Math.abs(angle) > (wheel ? 0.36 : 0.09)
              set('KeyA', turn && angle < 0)
              set('KeyD', turn && angle > 0)
              set('KeyW', wheel && turn && g.speed < 8)
              set('Space', wheel && !turn)
            } else {
              const echo = g.foe === 'echo'
              const move = echo
                ? !!a.marked &&
                  Math.hypot(a.marked.x - g.p.x, a.marked.z - g.p.z) < 10
                : !!a.veil
              const forward = g.processed.length % 2 === (echo ? 0 : 1)
              set('KeyW', move && forward)
              set('KeyS', move && !forward)
              set('Space', !move)
            }
            advance(1 / 60)
          }
          for (const b of buttons) set(b, false)
        }, frames)
      if (foe === 'saw' && kind === 'track') {
        await play(172)
        await capture('saw')
      }
      if (foe === 'bell' && kind === 'leg') {
        await play(365)
        await capture('veil')
      }
      await play(7200)
      const g = await state()
      console.log(
        foe,
        kind,
        g.mode,
        g.ai.success,
        g.ai.fail,
        g.ai.miss,
        g.hp,
        g.time.toFixed(2),
      )
      assert.equal(g.mode, 'won')
      assert.equal(g.ai.fail, 0)
      assert.equal(g.ai.success + g.ai.miss, g.processed.length)
      if (kind === 'leg') {
        await capture('result-' + foe)
        assert.match(await p.innerText('#resultName'), /전투 훈련/)
      }
      await click('retry')
      assert.equal((await state()).ready, 3)
      assert.equal((await state()).processed.length, 0)
      await p.keyboard.press('Escape')
      await click('quitDuel')
    }
  await click('foe-echo')
  await click('fight')
  await wait(3)
  await p.keyboard.press('p')
  await click('switch-B1')
  await wait(60)
  assert.equal((await state()).mode, 'lost')
  await click('toTitle')
  await launch(p, 'start')
  const g = await state()
  assert.ok(!g.training && !g.engaged && !g.ai.marked && !g.scrap && !g.ai.fail)
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
