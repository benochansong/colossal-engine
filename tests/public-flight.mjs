// A controlled display clock drives the unmodified release page. Only DOM events enter the game.
import { route, controls } from './replay.mjs'
import assert from 'node:assert/strict'
export async function publicFlight(
  p,
  url,
  capture = async () => {},
  lang = 'en',
) {
  await p.addInitScript(() => {
    const queue = new Map()
    let id = 0,
      frame = 0
    window.requestAnimationFrame = (cb) => {
      queue.set(++id, cb)
      return id
    }
    window.cancelAnimationFrame = (key) => queue.delete(key)
    window.present = (n = 0) => {
      frame += n
      const tasks = [...queue.values()]
      queue.clear()
      for (const cb of tasks) cb(1000 + (frame * 1000) / 60)
    }
  })
  await p.goto(url)
  await p.waitForFunction(
    () => !document.querySelector('#start').disabled && !!window.present,
    undefined,
    { polling: 40 },
  )
  assert.equal(await p.evaluate(() => typeof window.simulation), 'undefined')
  const refresh = () => p.evaluate(() => present())
  await refresh()
  if (lang === 'ko')
    await p.evaluate(() =>
      document.querySelector('#languages [data-lang=ko]').click(),
    )
  assert.equal(await p.getAttribute('html', 'lang'), lang)
  await capture('title')
  // Use real pointer input to grant audio activation. Game timing and simulation stay in the built page.
  const rect = await p.locator('#start').boundingBox()
  await p.mouse.click(rect.x + 10, rect.y + 10)
  await refresh()
  await capture('salt')
  let battle = false
  const pauses = new Set()
  async function pauseSwitch(stage) {
    if (lang !== 'ko' || pauses.has(stage)) return
    const snapshot = () =>
      p.evaluate(() =>
        ['hp', 'alert', 'locks', 'dangerLine'].map(
          (id) => document.getElementById(id).textContent,
        ),
      )
    const before = await snapshot()
    await p.evaluate(async () => {
      for (const type of ['keydown', 'keyup'])
        window.dispatchEvent(new KeyboardEvent(type, { code: 'Escape' }))
      present()
      document.querySelector('#pauseOptions').click()
      for (const lang of ['en', 'ko']) {
        document.querySelector('#archive [data-lang=' + lang + ']').click()
        for (let i = 0; i < 30; i++) present(6)
        if (
          document.querySelector('#pause').hidden ||
          document.documentElement.lang !== lang ||
          !document.querySelector('#archive').open
        )
          throw Error('Pause lost')
      }
      // Wait for the native close event that releases held inputs and resets the frame baseline.
      const closed = new Promise((resolve) =>
        document
          .querySelector('#archive')
          .addEventListener('close', () => resolve(), { once: true }),
      )
      document.querySelector('#archive > button:last-child').click()
      await closed
      present()
      document.querySelector('#resume').click()
      present()
    })
    assert.deepEqual(await snapshot(), before)
    pauses.add(stage)
    console.log('paused switch', stage)
  }
  let stage = 0
  const outcomes = []
  async function scan() {
    const text = await p.innerText('body')
    if (lang === 'en')
      assert.doesNotMatch(text.replaceAll('한국어', ''), /[가-힣]/)
    else
      assert.doesNotMatch(
        text,
        /New Expedition|Gatekeeper|Core Integrity|Flotation Plate|Shockwave|The Tax King|Blueprints|Dismantle/,
      )
    assert.doesNotMatch(text, /undefined|\{\w+\}/)
  }
  for (const op of route) {
    await scan()
    if (op === '!start') continue
    if (op.startsWith('!') || op.startsWith('+')) {
      if (['!nextRegion', '!ascend'].includes(op)) {
        const stats = await p.innerText('#stats')
        outcomes.push(stats)
        assert.ok(await p.isVisible('#' + op.slice(1)), stats)
        stage++
      }
      await p.evaluate((op) => {
        if (op.startsWith('+')) {
          for (const type of ['keydown', 'keyup'])
            window.dispatchEvent(
              new KeyboardEvent(type, { code: op.slice(1), cancelable: true }),
            )
        } else {
          const btn =
            op === '!part-float'
              ? document.querySelector('[id^="part-float-"]')
              : document.getElementById(op.slice(1))
          if (!btn?.getClientRects().length || btn.disabled)
            throw Error(
              'Unavailable ' + op + ' ' + document.body.innerText.slice(0, 320),
            )
          btn.click()
        }
        present()
      }, op)
      if (op === '!ascend') await capture('north')
      continue
    }
    let photographed = false
    for (let offset = 0; offset < op.length; offset += 120) {
      const warning = await p.evaluate(
        ({ seq, controls }) => {
          let held = 0
          function set(mask) {
            controls.forEach((code, i) => {
              if ((held ^ mask) & (1 << i))
                window.dispatchEvent(
                  new KeyboardEvent(mask & (1 << i) ? 'keydown' : 'keyup', {
                    code,
                    cancelable: true,
                  }),
                )
            })
            held = mask
          }
          for (let i = 0; i < seq.length;) {
            set(seq.charCodeAt(i) - 65)
            let n = 1
            while (n < 6 && seq[i + n] === seq[i]) n++
            present(n)
            i += n
          }
          set(0)
          const a = document.getElementById('alert')
          return !a.hidden && a.innerText.includes('방류')
        },
        { seq: op.slice(offset, offset + 120), controls },
      )
      await scan()
      if (
        stage === 2 &&
        !pauses.has(2) &&
        (await p.evaluate(() => document.querySelector('#occupy').value > 0))
      )
        await pauseSwitch(2)
      if (
        !battle &&
        !stage &&
        (await p.isVisible('#alert')) &&
        /충격파|Shockwave/i.test(await p.innerText('#alert'))
      ) {
        await capture('battle')
        battle = true
        await pauseSwitch(0)
      }
      if (stage === 1 && warning && !photographed) {
        await capture('port')
        await pauseSwitch(1)
        photographed = true
      }
    }
  }
  assert.ok(
    await p.isVisible('#ending'),
    await p.evaluate(() => document.body.innerText.slice(0, 600)),
  )
  await p.evaluate(() => {
    for (let i = 0; i < 101; i++) present(6)
  })
  assert.match(
    await p.innerText('#result'),
    lang === 'ko' ? /첫 비가 내렸다/ : /The first rain fell/,
  )
  outcomes.push(await p.innerText('#stats'))
  assert.match(
    outcomes[2],
    lang === 'ko' ? /온실용 집수 장치/ : /Greenhouse Collector/,
  )
  assert.match(outcomes[2], lang === 'ko' ? /온실 호송형/ : /Greenhouse Escort/)
  await scan()
  if (lang === 'ko') assert.equal(pauses.size, 3)
  assert.match(outcomes[2], /282\.6/)
  console.log('Public flight', outcomes[2])
  await p.evaluate(() => {
    document.getElementById('exitRun').click()
    present()
  })
  assert.ok(await p.isVisible('#recent'))
  assert.equal(await p.isVisible('#continueRun'), false)
  return outcomes
}
