import { launch } from './launch.mjs'
import { northernRun } from './north.mjs'
const final = process.argv.includes('--north')
import { pilot } from './pilot.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 5364 } })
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
  const pick = (kind) => p.click('[id^="part-' + kind + '-"]')
  await p.goto(server.resolvedUrls.local[0] + '?test')
  for (const width of [1280]) {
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
    await pilot(p, 'home')
    assert.equal((await read()).mode, 'won')
    await click('nextRegion')
    for (const kind of ['track', 'wheel', 'leg'])
      for (const route of ['bridge', 'canal']) {
        const w = route === 'bridge' ? 1280 : 1920
        await p.setViewportSize({ width: w, height: (w * 9) / 16 })
        if ((await read()).mode === 'won') await click('retryPort')
        assert.equal((await read()).scrap, 25)
        await press('g')
        await click('pick-' + kind)
        await click('swap')
        if (kind === 'track') {
          await capture('fork' + route)
          await press('h')
          await capture('service' + route)
          await press('Escape')
        }
        const run = async (stage) => {
          const data = await p.evaluate(
            async ({ route, stage }) => {
              const { bridge } = await import('/src/port.ts')
              const { advance, g } = simulation
              const keys = new Set()
              function input(...codes) {
                for (const key of ['KeyW', 'KeyS', 'KeyD', 'KeyA', 'Space'])
                  if (keys.has(key) !== codes.includes(key)) {
                    if (keys.has(key)) keys.delete(key)
                    else keys.add(key)
                    window.dispatchEvent(
                      new KeyboardEvent(keys.has(key) ? 'keydown' : 'keyup', {
                        code: key,
                      }),
                    )
                  }
              }
              const path =
                stage === 'road'
                  ? route === 'bridge'
                    ? [
                        { x: -18, z: 128 },
                        ...Array.from({ length: 16 }, (_, i) => bridge(i * 12)),
                      ]
                    : [
                        { x: 40, z: 115 },
                        { x: 40, z: 10 },
                      ]
                  : stage === 'plaza'
                    ? route === 'bridge'
                      ? [
                          ...Array.from({ length: 15 }, (_, i) =>
                            bridge(192 + i * 12),
                          ),
                          { x: -8, z: -105 },
                        ]
                      : [
                          { x: 40, z: -95 },
                          { x: 2, z: -139 },
                        ]
                    : stage === 'home'
                      ? [
                          { x: 0, z: -310 },
                          { x: 0, z: -445 },
                        ]
                      : []
              let index = 0
              for (let n = 0; n < 7500 && g.mode === 'drive'; n++) {
                const q = path[index] || g.enemy
                const d = Math.hypot(q.x - g.p.x, q.z - g.p.z)
                if (
                  (stage === 'fight' && !g.armor) ||
                  (stage === 'wreck' && d < 28) ||
                  (stage === 'road' && index === path.length - 1 && d < 5) ||
                  (stage === 'plaza' && g.p.z < -213) ||
                  (stage === 'warn' && g.engaged)
                )
                  break
                if (
                  (index < path.length - 1 ||
                    (stage === 'plaza' && index < path.length)) &&
                  d < 17
                ) {
                  index++
                  continue
                }
                const angle = Math.atan2(q.x - g.p.x, g.p.z - q.z) - g.yaw
                const a =
                  Math.atan2(Math.sin(angle), Math.cos(angle)) - g.omega * 0.08
                let turn = Math.abs(a) > 0.043 ? (a > 0 ? 'KeyD' : 'KeyA') : ''
                let go =
                  (Math.abs(a) < 0.55 &&
                    g.speed <
                      (stage === 'road' || stage === 'plaza' ? 12 : 9)) ||
                  (g.kind === 'wheel' && g.speed < 5)
                if (stage === 'fight' && g.p.z < -241) {
                  const face =
                    Math.atan2(Math.cos(g.yaw), Math.sin(g.yaw)) -
                    g.omega * 0.07
                  turn =
                    Math.abs(face) > 0.05 ? (face > 0 ? 'KeyD' : 'KeyA') : ''
                  const dest =
                    g.ai.phase === 'warn' ? (g.port.band > 0 ? -17 : 17) : g.p.x
                  const dx = dest - g.p.x
                  if (Math.abs(face) > 0.18)
                    input(turn, g.kind === 'wheel' && g.speed < 4 ? 'KeyW' : '')
                  else if (Math.abs(dx) < 2 + g.speed ** 2 / 16) input('Space')
                  else input(dx > 0 ? 'KeyW' : 'KeyS', turn)
                } else input(turn, go ? 'KeyW' : '')
                advance(1 / 60)
              }
              input()
              return {
                p: g.p,
                mode: g.mode,
                hp: g.hp,
                armor: g.armor,
                elapsed: g.port.elapsed,
                evaded: g.port.evaded,
                meters: g.port.meters,
              }
            },
            { stage, route },
          )
          if (stage === 'home')
            console.log(
              kind,
              route,
              data.mode,
              data.elapsed.toFixed(2),
              data.meters.toFixed(2),
              data.evaded,
              (await read()).scrap,
              (await read()).circuits,
              (await read()).time.toFixed(1),
            )
          if (stage === 'plaza')
            assert.ok(data.p.z < -213, JSON.stringify(data))
        }
        await run('road')
        if (kind === 'track') {
          await capture('mid' + route)
          await p.setViewportSize({
            width: w === 1280 ? 1920 : 1280,
            height: w === 1280 ? 1080 : 720,
          })
          await capture('otherMid' + route)
          await p.setViewportSize({ width: w, height: (w * 9) / 16 })
        }
        await press('e')
        await press('e')
        assert.equal((await read()).scrap, route === 'bridge' ? 45 : 30)
        assert.equal((await read()).circuits, route === 'bridge' ? 0 : 1)
        await run('plaza')
        assert.ok((await read()).port.merged)
        await run('warn')
        if (kind === 'track') {
          await press('Escape')
          const paused = await read()
          await wait(8)
          assert.equal((await read()).wave, paused.wave)
          await press('Escape')
          await capture('warn' + route)
          await p.evaluate(() => {
            Object.defineProperty(document, 'hidden', {
              configurable: true,
              value: true,
            })
            document.dispatchEvent(new Event('visibilitychange'))
            simulation.advance(12)
            delete document.hidden
            document.dispatchEvent(new Event('visibilitychange'))
          })
          assert.equal((await read()).wave, paused.wave)
          await press('i')
          assert.equal((await read()).cargo.panel, 'read')
          await press('Escape')
        }
        await run('fight')
        assert.equal((await read()).armor, 0)
        await run('wreck')
        await press('e')
        await press('e')
        assert.equal((await read()).cargo.items.length, 2)
        await hold('Space', 2)
        if (route === 'canal') {
          await press('i')
          await pick('float')
          await click('wear')
          await press('Escape')
        }
        assert.equal(
          (await read()).cargo.items.find((i) => i.state === '장착').kind,
          route === 'canal' ? 'float' : 'boost',
        )
        await run('home')
        if (kind === 'track') await capture('endPort' + route)
        assert.equal((await read()).mode, 'won')
        if (route === 'canal' && final) {
          await northernRun(p, kind)
          if (kind !== 'leg') {
            await press('g')
            await click('pick-track')
            await click('swap')
            await pilot(p, 'yard')
            await hold('Space', 2.5)
            await press('e')
            await press('b')
            await click('C2')
            await click('install')
            await pilot(p, 'fight')
            await pilot(p, 'wreck')
            await press('e')
            await hold('s', 4)
            await pilot(p, 'home')
            assert.equal((await read()).mode, 'won')
            await click('nextRegion')
          }
        }
      }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
