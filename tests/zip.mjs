import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { chromium } from 'playwright-core'
import { unzipSync, zipSync } from 'three/addons/libs/fflate.module.js'
import { publicFlight } from './public-flight.mjs'
const path = 'release/COLOSSAL_ENGINE_EN_KO_itchio.zip'
const zip = readFileSync(path),
  sha256 = createHash('sha256').update(zip).digest('hex')
const root = mkdtempSync(join(tmpdir(), 'colossal-'))
const paths = [
  'index.html',
  'licenses/three.txt',
  'licenses/anton.txt',
  'licenses/noto_kr.txt',
]
const names = []
const entries = unzipSync(zip, {
  filter(entry) {
    assert.ok(paths.includes(entry.name) && entry.originalSize < 10000000)
    names.push(entry.name)
    return true
  },
})
assert.deepEqual(names, paths)
// Deterministic re-encoding checks the headers, CRCs, entry order and compressed bytes.
assert.ok(
  zip.equals(zipSync(entries, { level: 6, mtime: new Date(2020, 0, 1) })),
)
for (const name of paths) {
  const file = join(root, name)
  if (name === paths[1])
    (await import('node:fs')).mkdirSync(join(root, 'licenses'))
  writeFileSync(file, entries[name], { flag: 'wx' })
  assert.ok(readFileSync(file).equals(entries[name]))
}
const nested = '/games/colossal-engine/'
const server = createServer((req, res) => {
  const u = req.url
  if (u === '/frame') {
    res.setHeader('content-type', 'text/html')
    return res.end(
      '<button onclick="document.querySelector(\'iframe\').requestFullscreen()">Full</button><br><iframe allowfullscreen width="960" height="540" src="' +
        nested +
        '"></iframe>',
    )
  }
  const file = u.slice(u.startsWith(nested) ? nested.length : 1) || 'index.html'
  if (!paths.includes(file)) {
    res.writeHead(404)
    return res.end()
  }
  res.setHeader(
    'content-type',
    file.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain',
  )
  res.end(readFileSync(join(root, file)))
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const url = 'http://127.0.0.1:' + server.address().port
const b = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const errors = []
async function page(width = 1280) {
  const p = await b.newPage({
    locale: 'ko-KR',
    viewport: { width, height: (width * 9) / 16 },
    serviceWorkers: 'block',
  })
  p.setDefaultTimeout(12000)
  await p.context().route('**/*', (r) => {
    if (new URL(r.request().url()).origin === url) return r.continue()
    errors.push('external ' + r.request().url())
    return r.abort()
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url())
  })
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 200))
  })
  await p.addInitScript(() => {
    addEventListener('unhandledrejection', (e) =>
      console.error(String(e.reason)),
    )
    const resume = AudioContext.prototype.resume
    AudioContext.prototype.resume = async function () {
      await resume.call(this)
      window.audioState = this.state
    }
  })
  return p
}
const ready = async (f) => {
  await f.waitForSelector('#start:enabled')
  assert.ok(
    await f.evaluate(async () => {
      await document.fonts.ready
      return (
        !window.simulation &&
        !window.playTrace &&
        document.fonts.check('16px "Noto Sans KR Variable"', '새 원정') &&
        document.querySelector('#standard').ariaPressed === 'true'
      )
    }),
  )
}
async function menus(p, f) {
  const click = (id) => f.click('#' + id)
  for (const id of ['controlsGuide', 'book', 'options', 'storage']) {
    await click(id)
    await f.waitForSelector('#archive[open]')
    await p.keyboard.press('Escape')
    await f.waitForSelector('#archive', { state: 'hidden' })
  }
  await click('duel')
  await click('back')
  await click('free')
  await click('shield')
  await click('A2')
  assert.match(await f.innerText('#build'), /Left/)
  await click('install')
  await click('home')
}
try {
  const main = await page(1920)
  await main.goto(url + '/')
  await ready(main)
  await menus(main, main)
  await main.click('#start')
  await main.waitForSelector('#drive')
  await main.close()
  console.log('root menus OK')
  const p = await page()
  await p.goto(url + '/frame')
  const f = p.frames().find((x) => x.url() === url + nested)
  await ready(f)
  assert.equal(await f.getAttribute('html', 'lang'), 'en')
  for (const lang of ['ko', 'en']) {
    await f.click('#languages [data-lang=' + lang + ']')
    await f.waitForFunction(
      (lang) =>
        document
          .querySelector('#saveState')
          .innerText.includes(lang === 'ko' ? '저장 완료' : 'Saved'),
      lang,
    )
    assert.equal(await f.getAttribute('html', 'lang'), lang)
  }
  await p.screenshot({ path: '.tools/embed.jpg' })
  await menus(p, f)
  await p.click('button')
  await p.waitForFunction(() => document.fullscreenElement)
  await menus(p, f)
  await f.click('#start')
  await f.waitForFunction(() => window.audioState === 'running')
  await p.evaluate(() => document.exitFullscreen())
  await p.locator('iframe').evaluate((e) => {
    e.width = 1024
    e.height = 576
  })
  await f.waitForFunction(() => innerWidth === 1024)
  await f.click('#drive', { position: { x: 500, y: 300 } })
  await p.mouse.move(510, 300)
  await p.mouse.down({ button: 'right' })
  await p.mouse.move(1150, 300)
  await p.mouse.up({ button: 'right' })
  await p.mouse.move(510, 300)
  await p.mouse.wheel(0, 100)
  await p.keyboard.press('p')
  await f.waitForSelector('#panel')
  await p.keyboard.press('Escape')
  await p.keyboard.press('Escape')
  await f.waitForSelector('#pause')
  await f.click('#sound')
  await f.click('#saveNow')
  await f.waitForFunction(() =>
    document.querySelector('#saveState').innerText.includes('Saved'),
  )
  await p.reload()
  const next = p.frames().find((x) => x.url() === url + nested)
  await next.click('#continueRun')
  await next.waitForSelector('#drive')
  await p.keyboard.press('Escape')
  await next.click('#leave')
  await next.click('#accept')
  await next.click('#start')
  await next.click('#accept')
  await next.waitForSelector('#drive')
  await p.close()
  console.log('iframe, fullscreen, audio, save, resume and restart OK')
  const outcomes = {}
  for (const lang of ['en', 'ko']) {
    const run = await page()
    outcomes[lang] = await publicFlight(
      run,
      url + nested,
      async (name) => {
        console.log(lang, name)
        await run.screenshot({
          path: 'release/' + lang + '-' + name + '.jpg',
          quality: 92,
        })
      },
      lang,
    )
    await run.close()
  }
  assert.deepEqual(errors, [])
  const report = {
    path,
    sha256,
    bytes: zip.length,
    names,
    browser: b.version(),
    outcomes,
    errors,
  }
  writeFileSync(
    'release/verified16.json',
    JSON.stringify(report, null, 2) + '\n',
  )
  console.log(sha256)
} finally {
  console.log(errors)
  await b.close()
  server.close()
}
