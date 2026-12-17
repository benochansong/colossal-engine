import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 5369 } })
await server.listen()
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
try {
  const p = await b.newPage(),
    errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  const click = (id) => p.click('#' + id),
    press = (k) => p.keyboard.press(k)
  const wait = (t) =>
    p.evaluate(async (t) => {
      simulation.advance(t)
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      )
    }, t)
  await p.goto(server.resolvedUrls.local[0] + '?test')
  await p.click('#languages [data-lang=ko]')
  await click('start')
  await p.evaluate(async () => {
    const v = simulation.vault
    await v.flush()
    const copy = structuredClone(v.saved)
    copy.profile.settings = {
      sound: true,
      low: false,
      shake: false,
      garden: false,
    }
    await new Promise((resolve) => {
      const req = indexedDB.open('colossal-engine')
      req.onsuccess = () => {
        const tx = req.result.transaction('records', 'readwrite')
        tx.objectStore('records').put(copy, 'main')
        tx.oncomplete = () => {
          req.result.close()
          resolve(true)
        }
      }
    })
  })
  await p.reload()
  await p.waitForSelector('#start:enabled')
  assert.equal(await p.getAttribute('html', 'lang'), 'en')
  await click('options')
  await p.click('#archive [data-lang=ko]')
  await p.locator('#archive select').selectOption('0')
  await p.getByText('섬광 줄이기').click()
  await p.getByText('음소거', { exact: true }).click()
  await p.getByLabel('음악', { exact: true }).fill('0')
  await p.getByRole('button', { name: '닫기', exact: true }).click()
  await p.evaluate(() => simulation.vault.flush())
  await p.reload()
  await p.waitForFunction(() => window.simulation)
  assert.deepEqual(
    await p.evaluate(() => {
      const s = simulation.prefs
      return [s.low, s.quality, s.sound, s.shake, s.music, s.reduce]
    }),
    [true, 0, false, false, 0, true],
  )
  await click('continueRun')
  await p.keyboard.down('w')
  await wait(2)
  await p.keyboard.up('w')
  assert.equal(await p.evaluate(() => simulation.stats.voices), 0)
  await press('Escape')
  await click('leave')
  await click('accept')
  for (const width of [1280, 1920]) {
    await p.setViewportSize({ width, height: (width * 9) / 16 })
    for (const foe of ['echo', 'bell', 'saw', 'port', 'north']) {
      if (['port', 'north'].includes(foe)) {
        await click('continueRun')
        await p.evaluate((foe) => {
          const { g, prepare, prepareNorth } = simulation
          g.engaged = true
          if (foe === 'port') {
            prepare()
            Object.assign(g.port, {
              active: true,
              merged: true,
              route: 'bridge',
              closed: true,
            })
            Object.assign(g, {
              p: { x: 0, z: -235 },
              enemy: { x: 0, z: -300 },
              armor: 180,
            })
          } else {
            prepareNorth()
            Object.assign(g.north, {
              active: true,
              inside: true,
              phase: 3,
              left: 5,
            })
            Object.assign(g, {
              p: { x: -56, z: 42 },
              enemy: { x: 0, z: 18 },
              armor: 1,
            })
          }
        }, foe)
      } else {
        await click('duel')
        await click('foe-' + foe)
        await click('fight')
        await p.evaluate(() => {
          for (let i = 0; i < 100 && simulation.g.ai.phase !== 'warn'; i++)
            simulation.advance(0.1)
        })
      }
      await wait(0.35)
      const left = await p.evaluate(() =>
        simulation.g.north.active ? simulation.g.north.left : simulation.g.wave,
      )
      assert.ok(left > 0)
      const before = await p.evaluate(() => simulation.stats.alarms)
      await wait(0.1)
      assert.equal(await p.evaluate(() => simulation.stats.alarms), before)
      await p.screenshot({ path: 'dist/' + foe + '-low-' + width + '.jpg' })
      await wait(left)
      assert.equal(await p.evaluate(() => simulation.stats.voices), 0)
      await press('Escape')
      if (['port', 'north'].includes(foe)) {
        await click('leave')
        await click('accept')
      } else {
        await click('quitDuel')
        await click('back')
      }
    }
    console.log(width, 'five silent warnings and outcomes OK')
  }
  assert.deepEqual(errors, [])
} finally {
  await b.close()
  await server.close()
}
