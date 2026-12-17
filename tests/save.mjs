import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdtempSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
mkdirSync('dist', { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 5367 } })
await server.listen()
const temp = () => mkdtempSync(join(tmpdir(), 'colossal-engine-'))
const first = temp(),
  url = server.resolvedUrls.local[0] + '?test',
  errors = []
let p, ctx
const ready = () => p.waitForFunction(() => !!window.simulation)
async function open() {
  p = await ctx.newPage()
  p.setDefaultTimeout(10000)
  p.on('pageerror', (e) => {
    console.error(e)
    errors.push(e.message)
  })
  await p.goto(url)
  await ready()
}
async function launch(folder) {
  ctx = await chromium.launchPersistentContext(folder, {
    channel: 'chrome',
    args: ['--enable-unsafe-swiftshader'],
    viewport: { width: 1280, height: 720 },
  })
  await open()
}
const click = (id) => p.click('#' + id),
  press = (k) => p.keyboard.press(k)
const korean = process.argv.includes('--ko')
const words = {
  등록: 'Save Design',
  '닫기 ×': 'Close ×',
  '저장 파일 내보내기': 'Export Save',
  '저장 재시도': 'Retry Save',
  '정상 백업 복구': 'Restore Backup',
}
const named = (t) =>
  p.getByRole('button', { name: korean ? t : words[t], exact: true }).click()
const flush = () =>
  p.evaluate(async () => {
    const v = simulation.vault
    await v.flush()
    return { error: v.error, saved: v.saved }
  })
const data = async () => {
  const r = await flush()
  assert.equal(r.error, '')
  return r.saved
}
const reload = async () => {
  await p.reload()
  await ready()
}
const upload = () =>
  p.locator('input[type=file]').setInputFiles(join(first, 'out.json'))
const corrupt = (version) =>
  p.evaluate(
    (version) =>
      new Promise((resolve) => {
        const op = indexedDB.open('colossal-engine')
        op.onsuccess = () => {
          const tx = op.result.transaction('records', 'readwrite'),
            s = tx.objectStore('records'),
            req = s.get('main')
          req.onsuccess = () => {
            const record = req.result
            record.schemaVersion = version
            record.profile.settings.sound = 'bad'
            s.put(record, 'main')
          }
          tx.oncomplete = () => {
            op.result.close()
            resolve(true)
          }
        }
      }),
    version,
  )
try {
  await launch(first)
  assert.equal(await data(), null)
  if (korean) await p.click('#languages [data-lang=ko]')
  await click('explore')
  await click('start')
  await p.evaluate(() => (simulation.g.p = { x: 0, z: 120 }))
  await press('e')
  await press('b')
  await click('A2')
  await click('install')
  const yard = await data()
  assert.equal(yard.run.latest.scrap, 10)
  assert.equal(yard.run.latest.difficulty, 'explore')
  await reload()
  await p.screenshot({ path: 'dist/title12.jpg' })
  await click('start')
  assert.equal(await p.evaluate(() => document.activeElement.id), 'decline')
  await click('decline')
  await click('continueRun')
  await press('e')
  assert.deepEqual(
    await p.evaluate(() => {
      const g = simulation.g
      return [g.scrap, g.side, g.bus.grid.used, g.bus.grid.supply, g.collected]
    }),
    [10, -1, 6, 6, ['salt:yard']],
  )
  await press('Escape')
  await click('sound')
  await click('saveNow')
  const stored = await data()
  assert.equal(stored.profile.settings.sound, false)
  await p.close()
  await open()
  assert.deepEqual(await data(), stored)
  await ctx.close()
  await launch(first)
  assert.deepEqual(await data(), stored)
  console.log('reload, tab close and Chrome restart OK')
  await click('continueRun')
  await p.evaluate(async () => {
    const { g, advance } = simulation
    const { recoverPart } = await import('/src/inventory.ts')
    g.engaged = true
    g.armor = 0
    g.p = { ...g.enemy }
    recoverPart(g, 'saw')
    g.hp = g.deck[1].hp = 50
    g.p = { x: 0, z: -202 }
    advance(0.1)
  })
  assert.equal((await data()).run.latest.mode, 'won')
  await reload()
  await click('continueRun')
  await click('register')
  await p.locator('#archive input').fill('톱니 Dawn <script>')
  await p.keyboard.type(' W B R')
  assert.equal(await p.evaluate(() => simulation.g.mode), 'won')
  await named('등록')
  await named('닫기 ×')
  await click('nextRegion')
  for (const north of [false, true]) {
    const start = await data()
    assert.equal(start.run.latest.scrap, 25)
    await press('r')
    await p.evaluate(() => simulation.advance(1))
    assert.deepEqual(await data(), start)
    await p.evaluate(() => simulation.advance(1.2))
    const after = await data()
    assert.equal(after.run.latest.scrap, 20)
    await reload()
    await click('continueRun')
    assert.deepEqual(
      await p.evaluate(() => [simulation.g.scrap, Math.round(simulation.g.hp)]),
      [20, 65],
    )
    await p.evaluate(() => {
      simulation.g.mode = 'lost'
      simulation.g.hp = 0
    })
    await click(north ? 'retryNorth' : 'retryPort')
    assert.deepEqual(
      await p.evaluate(() => [simulation.g.scrap, simulation.g.hp]),
      [25, 50],
    )
    if (!north) {
      await p.evaluate(async () => {
        const { g, advance } = simulation
        const { recoverPart } = await import('/src/inventory.ts')
        const { lift } = await import('/src/port.ts')
        g.port.route = 'canal'
        g.port.merged = true
        g.engaged = true
        g.armor = 0
        g.p = { ...g.enemy }
        recoverPart(g, 'keeper')
        g.scrap = 5
        g.p = { ...lift }
        advance(0.1)
      })
      assert.equal((await data()).run.latest.mode, 'won')
      await reload()
      await click('continueRun')
      await click('ascend')
    }
  }
  const exported = await data()
  assert.equal(exported.profile.plans.length, 1)
  await press('Escape')
  await click('saveOptions')
  const download = p.waitForEvent('download')
  await named('저장 파일 내보내기')
  await (await download).saveAs(join(first, 'out.json'))
  await ctx.close()
  await launch(temp())
  await click('storage')
  await p.locator('input[type=file]').setInputFiles({
    name: 'bad.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{'),
  })
  await p.getByText(/Import failed/).waitFor()
  await upload()
  await click('decline')
  assert.equal(await data(), null)
  await click('storage')
  await upload()
  assert.ok(await p.isChecked('#keepLanguage'))
  if (korean) await p.uncheck('#keepLanguage')
  await Promise.all([p.waitForEvent('load'), click('accept')])
  await ready()
  const imported = await data()
  assert.deepEqual(imported.run, exported.run)
  assert.equal(imported.run.entry.difficulty, 'explore')
  assert.deepEqual(imported.profile, exported.profile)
  assert.equal(imported.profile.plans[0].name, '톱니 Dawn <script> W B R')
  assert.equal(await p.getAttribute('html', 'lang'), korean ? 'ko' : 'en')
  console.log('port, north, retry, import and profile OK')
  await click('continueRun')
  await p.evaluate(() => {
    const { g, advance } = simulation
    Object.assign(g.north, { inside: true, passed: true, open: true, count: 3 })
    g.p = { x: 0, z: -202 }
    advance(0.1)
  })
  assert.equal(await p.evaluate(() => simulation.g.mode), 'ending')
  assert.equal((await data()).profile.completed.length, 1)
  await reload()
  assert.equal(await p.isVisible('#continueRun'), false)
  await click('recent')
  await named('닫기 ×')
  await click('garden')
  await click('start')
  assert.deepEqual(
    await p.evaluate(() => {
      const g = simulation.g
      return [
        g.garden,
        g.scrap,
        g.cargo.items.length,
        g.north.count,
        g.deck.length,
      ]
    }),
    [true, 0, 0, 0, 3],
  )
  await p.evaluate(() => (simulation.g.p = { x: 0, z: 120 }))
  await press('e')
  await press('b')
  await click('plans')
  await p.locator('#archive').hover()
  await p.mouse.wheel(0, 400)
  await p.waitForFunction(
    () => document.getElementById('archive').scrollTop > 0,
  )
  await p
    .getByText(korean ? '초안에 배치' : 'Use in Draft')
    .first()
    .click()
  await click('install')
  const before = await data()
  assert.equal(before.run.latest.scrap, 10)
  await press('Escape')
  await p.evaluate(() => {
    window.originalPut = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function () {
      throw new DOMException('full', 'QuotaExceededError')
    }
  })
  await click('shake')
  const failure = await flush()
  assert.ok(failure.error)
  assert.deepEqual(failure.saved, before)
  await p.evaluate(() => (IDBObjectStore.prototype.put = window.originalPut))
  await click('saveOptions')
  await named('저장 재시도')
  await data()
  await reload()
  const old = p
  await open()
  await click('continueRun')
  await press('q')
  const newest = await data()
  await p.close()
  p = old
  await p.bringToFront()
  await click('continueRun')
  await press('Escape')
  await click('sound')
  assert.match((await flush()).error, /다른 탭/)
  await reload()
  assert.deepEqual(await data(), newest)
  await corrupt(1)
  await reload()
  await named('정상 백업 복구')
  await Promise.all([p.waitForEvent('load'), click('accept')])
  await ready()
  assert.equal((await data()).run.latest.attack, false)
  await corrupt(2)
  await reload()
  assert.match((await flush()).error, /최신/)
  assert.equal(await p.evaluate(() => simulation.vault.write()), false)
  assert.deepEqual(errors, [])
  console.log(
    'ending reload, garden, plan, quota retry, conflict, backup and future version OK',
  )
} finally {
  await ctx?.close()
  await server.close()
}
