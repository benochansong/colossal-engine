import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({ server: { host: '127.0.0.1', port: 5380 } })
await server.listen()
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const ctx = await b.newContext({
  locale: 'ko-KR',
  viewport: { width: 960, height: 540 },
})
await ctx.addInitScript(() => {
  const active = new Set()
  const interval = window.setInterval.bind(window),
    clear = window.clearInterval.bind(window)
  window.setInterval = (...args) => {
    const id = interval(...args)
    active.add(id)
    return id
  }
  window.clearInterval = (id) => {
    active.delete(id)
    clear(id)
  }
  window.timerCount = () => active.size
})
const errors = new Set()
ctx.on('page', (p) => {
  p.setDefaultTimeout(9000)
  p.on('pageerror', (e) => errors.add(e.message))
  p.on('console', (m) => {
    if (m.text().startsWith('Missing translation')) errors.add(m.text())
  })
})
const start = async () => {
  const p = await ctx.newPage()
  await p.goto(server.resolvedUrls.local[0] + '?test')
  await p.waitForFunction(() => window.simulation)
  return p
}
let p
const click = (id) => p.click('#' + id)
const save = () =>
  p.evaluate(async () => {
    await simulation.vault.flush()
    return simulation.vault.saved
  })
const check = async (lang) => {
  assert.equal(await p.getAttribute('html', 'lang'), lang)
  assert.equal(
    await p.getAttribute('#languages [data-lang=' + lang + ']', 'aria-pressed'),
    'true',
  )
}
const toggle = (lang) => p.click('#archive [data-lang=' + lang + ']')
const esc = () => p.keyboard.press('Escape')
const game = () => p.evaluate(() => simulation.g)
try {
  p = await start()
  await check('en')
  for (const lang of ['ko', 'en', 'ko']) {
    await p.focus('#languages [data-lang=' + lang + ']')
    await p.keyboard.press(lang === 'ko' ? 'Space' : 'Enter')
    await check(lang)
    assert.equal((await save()).profile.settings.language, lang)
    await p.reload()
    await p.waitForFunction(() => window.simulation)
    await check(lang)
    await p.close()
    p = await start()
    await check(lang)
  }
  await click('start')
  await p.keyboard.down('w')
  await p.evaluate(() => simulation.advance(11))
  await p.keyboard.up('w')
  await p.keyboard.down('Space')
  await p.evaluate(() => simulation.advance(1))
  await p.keyboard.up('Space')
  await p.keyboard.press('e')
  await p.keyboard.press('b')
  await click('A2')
  await click('install')
  const yard = await save()
  assert.equal(yard.run.latest.scrap, 10)
  await esc()
  await click('pauseOptions')
  const checkPicker = async () => {
    const dialog = p.getByRole('dialog')
    for (const name of ['English', '한국어']) {
      assert.equal(await dialog.getByRole('button', { name, exact: true }).count(), 1)
    }
  }
  await checkPicker()
  const cdp = await ctx.newCDPSession(p)
  const metrics = async () => {
    await cdp.send('HeapProfiler.collectGarbage')
    const counts = await cdp.send('Memory.getDOMCounters')
    return [
      counts.jsEventListeners,
      ...(await p.evaluate(() => [
        window.timerCount(),
        simulation.stats.voices,
        simulation.stats.starts,
        simulation.info.memory.textures,
        simulation.info.memory.geometries,
      ])),
    ]
  }
  await toggle('en')
  await checkPicker()
  const before = await game()
  assert.equal(before.mode, 'pause')
  const first = await metrics()
  await p.evaluate(() => {
    for (let i = 0; i < 20; i++)
      document
        .querySelector('#archive [data-lang=' + (i % 2 ? 'en' : 'ko') + ']')
        .click()
  })
  await check('en')
  assert.deepEqual((await save()).run, yard.run)
  assert.deepEqual(await game(), before)
  const final = await metrics()
  console.log('20 switches', first, final)
  assert.deepEqual(first, final)
  for (const lang of ['en', 'ko']) {
    await p.close()
    p = await start()
    await check(lang)
    await click('continueRun')
    const g = await game()
    for (const k of [
      'deck',
      'hp',
      'scrap',
      'circuits',
      'time',
      'difficulty',
      'collected',
    ])
      assert.deepEqual(g[k], yard.run.latest[k])
    assert.deepEqual(g.cargo.items, yard.run.latest.cargo.items)
    await esc()
    await click('pauseOptions')
    await toggle(lang === 'en' ? 'ko' : 'en')
    await check(lang === 'en' ? 'ko' : 'en')
    assert.deepEqual((await save()).run, yard.run)
  }
  await esc()
  await click('resume')
  for (const k of ['p', 'h', 'i']) {
    await p.keyboard.press(k)
    await p.waitForTimeout(150)
    await esc()
  }
  await esc()
  await click('leave')
  await click('accept')
  for (const id of ['controlsGuide', 'book', 'storage', 'options']) {
    await click(id)
    await p.waitForSelector('#archive[open]')
    await esc()
  }
  await click('free')
  await click('shield')
  await click('C2')
  await click('install')
  await click('home')
  await click('duel')
  await click('fight')
  await p.evaluate(() => simulation.advance(5.5))
  await esc()
  await click('pauseOptions')
  const battle = await game()
  await toggle('ko')
  await p.evaluate(() => simulation.advance(22))
  assert.deepEqual(await game(), battle)
  await toggle('en')
  await esc()
  await click('resume')
  await p.evaluate(() => simulation.advance(1.6))
  const after = await game()
  assert.equal(after.ai.success + after.ai.fail, 1)
  await p.evaluate(() => simulation.advance(100))
  assert.equal((await game()).mode, 'lost')
  await click('toTitle')
  await save()
  await p.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw Error('quota')
    }
  })
  for (const lang of ['ko', 'en']) {
    await p.click('#languages [data-lang=' + lang + ']')
    await save()
    await check(lang)
    await p.waitForFunction(
      () => document.querySelector('#languageNote').textContent.length,
    )
    assert.match(
      await p.innerText('#languageNote'),
      lang === 'en' ? /tab/ : /탭/,
    )
  }
  console.log('language storage, restored yard, pause and error checks OK')
} finally {
  console.log([...errors])
  await b.close()
  await server.close()
}
assert.equal(errors.size, 0)
