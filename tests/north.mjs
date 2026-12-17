import assert from 'node:assert/strict'
export async function northernRun(p, kind) {
  const press = (k) => p.keyboard.press(k),
    click = (id) => p.click('#' + id)
  const read = () => p.evaluate(() => simulation.g)
  const wait = (t) => p.evaluate((t) => simulation.advance(t), t)
  const shot = async (id) => {
    if (kind === 'leg') return
    await p.evaluate(
      () =>
        new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r(true))),
        ),
    )
    await p.screenshot({ path: 'dist/' + id + kind + '.jpg', quality: 91 })
  }
  const width = kind === 'wheel' ? 1920 : 1280
  await p.setViewportSize({ width, height: (width * 9) / 16 })
  if (kind === 'track') {
    await p.evaluate(() => {
      const probe = (window.northAudit = { listeners: 0, cues: 0 })
      const listen = window.addEventListener
      window.addEventListener = function (type, ...args) {
        if (['keydown', 'keyup', 'wheel', 'mousedown'].includes(type))
          probe.listeners++
        return listen.call(this, type, ...args)
      }
      const start = OscillatorNode.prototype.start
      OscillatorNode.prototype.start = function (...args) {
        probe.cues++
        return start.apply(this, args)
      }
    })
  }
  await click('ascend')
  const begin = await read()
  console.log(
    'Korean local voice',
    await p.evaluate(() =>
      speechSynthesis
        .getVoices()
        .some((v) => v.lang.startsWith('ko') && v.localService),
    ),
  )
  assert.equal(begin.north.active, true)
  const move = async (x, z, gate = false) => {
    const result = await p.evaluate(
      ({ x, z, gate }) => {
        const { g, advance } = simulation
        const keys = new Set()
        function input(...on) {
          for (const key of ['KeyW', 'KeyD', 'KeyA', 'Space'])
            if (keys.has(key) !== on.includes(key)) {
              if (keys.has(key)) keys.delete(key)
              else keys.add(key)
              window.dispatchEvent(
                new KeyboardEvent(keys.has(key) ? 'keydown' : 'keyup', {
                  code: key,
                }),
              )
            }
        }
        let stopped = 0
        for (let j = 0; j < 1800 && g.mode === 'drive'; j++) {
          const a = Math.atan2(x - g.p.x, g.p.z - z) - g.yaw
          const err = Math.atan2(Math.sin(a), Math.cos(a)) - g.omega * 0.08
          const d = Math.hypot(g.p.x - x, g.p.z - z)
          if (d < 2 + (g.speed * g.speed) / (g.kind === 'leg' ? 64 : 16)) {
            input('Space')
            if (Math.abs(g.speed) < 0.05) break
          } else
            input(
              (Math.abs(err) < 0.42 && g.speed < 10) ||
                (g.kind === 'wheel' && g.speed < 5)
                ? 'KeyW'
                : '',
              Math.abs(err) > 0.04 ? (err > 0 ? 'KeyD' : 'KeyA') : '',
            )
          advance(1 / 60)
          if (gate && !g.north.opening && !g.north.inside && !g.speed)
            stopped += 1 / 60
        }
        input()
        return { p: g.p, hp: g.hp, t: g.time, stopped, mode: g.mode }
      },
      { x, z, gate },
    )
    assert.ok(
      result.mode === 'ending' ||
        Math.hypot(x - result.p.x, z - result.p.z) < 8,
      JSON.stringify({ kind, x, z, result }),
    )
    return result
  }
  if (kind === 'track')
    for (let i = 0; i < 3; i++) {
      await move(0, 109, true)
      await wait(205)
      assert.equal((await read()).mode, 'lost')
      await click('retryNorth')
      const reset = await read()
      assert.deepEqual(
        [
          reset.hp,
          reset.scrap,
          reset.time,
          reset.north.count,
          reset.processed.length,
        ],
        [begin.hp, begin.scrap, 0, 0, 0],
      )
    }
  if (kind === 'wheel') {
    await press('i')
    await p.click('[id^="part-boost-"]')
    await click('wear')
    await press('Escape')
  }
  if (kind === 'track') assert.equal(begin.bus.settings.attack, false)
  if (kind === 'track') {
    await press('Escape')
    assert.equal((await read()).mode, 'pause')
    await press('Escape')
    await press('h')
    assert.ok((await read()).service)
    await press('Escape')
  }
  await shot('ring')
  await press('p')
  await shot('powerNorth')
  await press('Escape')
  const arrival = await move(0, 102, true)
  assert.ok((await read()).north.inside)
  for (const [i, [x, z]] of [
    [-55, 65],
    [-81, -8],
    [-48, -72],
  ].entries()) {
    await move(x, z)
    if (i === 1) await shot('west')
    if (!i) {
      await shot('capture')
      await p.evaluate(() => {
        Object.defineProperty(document, 'hidden', {
          configurable: true,
          value: true,
        })
        document.dispatchEvent(new Event('visibilitychange'))
      })
      const frozen = await read()
      await wait(25)
      assert.deepEqual((await read()).north, frozen.north)
      await p.evaluate(() => {
        delete document.hidden
        document.dispatchEvent(new Event('visibilitychange'))
      })
      await press('Escape')
      const paused = await read()
      await wait(18)
      assert.deepEqual((await read()).north, paused.north)
      await press('Escape')
    }
    if (!i && kind === 'track') {
      const counts = await p.evaluate(async () => {
        const frame = () =>
          new Promise((r) =>
            requestAnimationFrame(() => requestAnimationFrame(() => r(true))),
          )
        await frame()
        const { g, advance } = simulation,
          previous = northAudit.cues
        let t = 0
        while (!g.north.count && t < 4) {
          advance(1 / 60)
          t += 1 / 60
        }
        await frame()
        return {
          cues: northAudit.cues - previous,
          listeners: northAudit.listeners,
          t,
        }
      })
      console.log('after three retries', counts)
      assert.equal(counts.cues, 1)
      assert.equal(counts.listeners, 0)
      await wait(4 - counts.t)
    } else await wait([4, 5, 6][i])
    const g = await read()
    assert.equal(g.north.count, i + 1, JSON.stringify(g.north))
  }
  await wait(3.1)
  await move(0, -113)
  await move(0, -202)
  const end = await read()
  assert.equal(end.mode, 'ending')
  await wait(8.5)
  await shot('ending')
  if (kind === 'wheel') await click('skip')
  else if (kind === 'leg') await press('Enter')
  else await wait(2)
  assert.equal((await read()).mode, 'won')
  assert.equal((await read()).north.rewards.length, 2)
  await shot('result')
  const saved = await p.evaluate(async () => {
    const v = simulation.vault
    await v.flush()
    return {
      error: v.error,
      completed: v.saved?.profile.completed.length,
      run: v.saved?.run?.latest.point ?? null,
    }
  })
  assert.deepEqual(saved, {
    error: '',
    completed: ['track', 'wheel', 'leg'].indexOf(kind) + 1,
    run: null,
  })
  console.log(
    kind,
    'gate',
    arrival.stopped,
    'pads',
    end.north.seconds,
    'hp',
    end.hp,
    'cover',
    end.north.shelters,
    'relay',
    end.north.denied,
    'blocks',
    end.blocks,
    'elapsed',
    end.time,
  )
  await click('restart')
  const next = await read()
  assert.equal(next.north.rewards.length, 0)
  assert.equal(next.cargo.items.length, 0)
}
