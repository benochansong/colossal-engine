// Browser inputs only. Can also record key changes with simulation timestamps for offline replay.
import { pilot } from './pilot.mjs'
import assert from 'node:assert/strict'
export const portPilot = async ({ route, stage }) => {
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
              ...Array.from({ length: 15 }, (_, i) => bridge(192 + i * 12)),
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
      (index < path.length - 1 || (stage === 'plaza' && index < path.length)) &&
      d < 17
    ) {
      index++
      continue
    }
    const angle = Math.atan2(q.x - g.p.x, g.p.z - q.z) - g.yaw
    const a = Math.atan2(Math.sin(angle), Math.cos(angle)) - g.omega * 0.08
    let turn = Math.abs(a) > 0.043 ? (a > 0 ? 'KeyD' : 'KeyA') : ''
    let go =
      (Math.abs(a) < 0.55 &&
        g.speed < (stage === 'road' || stage === 'plaza' ? 12 : 9)) ||
      (g.kind === 'wheel' && g.speed < 5)
    if (stage === 'fight' && g.p.z < -241) {
      const face = Math.atan2(Math.cos(g.yaw), Math.sin(g.yaw)) - g.omega * 0.07
      turn = Math.abs(face) > 0.05 ? (face > 0 ? 'KeyD' : 'KeyA') : ''
      const dest = g.ai.phase === 'warn' ? (g.port.band > 0 ? -17 : 17) : g.p.x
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
}
export const northPilot = ({ x, z, gate }) => {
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
}
export async function flight(p) {
  const click = (id) => p.click('#' + id),
    press = (k) => p.keyboard.press(k)
  const read = () => p.evaluate(() => simulation.g)
  const wait = (dt) => p.evaluate((t) => simulation.advance(t), dt)
  const hold = async (k, t) => {
    await p.keyboard.down(k)
    await wait(t)
    await p.keyboard.up(k)
  }
  await p.evaluate(() => {
    window.route = []
    if (window.recording) return
    window.recording = true
    const add = (...op) => route.push(op)
    document.addEventListener('click', (e) => {
      const id = e.target.closest('button')?.id
      if (id) add('click', id.startsWith('part-float-') ? 'part-float' : id)
    })
    for (const event of ['keydown', 'keyup'])
      window.addEventListener(event, (e) => add(event, e.code))
    const advance = simulation.advance
    simulation.advance = (t) => {
      const frames = Math.round(t * 60)
      if (route.at(-1)?.[0] === 'frames') route.at(-1)[1] += frames
      else add('frames', frames)
      advance(frames / 60)
    }
  })
  await click('start')
  await pilot(p, 'yard')
  await hold('Space', 2.5)
  await press('e')
  await press('e')
  await press('b')
  await click('C2')
  await click('install')
  assert.equal((await read()).scrap, 10)
  await pilot(p, 'fight')
  await pilot(p, 'wreck')
  await press('e')
  await hold('s', 4)
  await pilot(p, 'home')
  const salt = await read()
  assert.equal(salt.mode, 'won')
  await click('nextRegion')
  const run = (stage) => p.evaluate(portPilot, { stage, route: 'canal' })
  await run('road')
  await press('e')
  await run('plaza')
  await run('warn')
  await run('fight')
  await run('wreck')
  await press('e')
  await hold('Space', 2)
  await press('i')
  await p.click('[id^="part-float-"]')
  await click('wear')
  await press('Escape')
  await run('home')
  const port = await read()
  assert.equal(port.mode, 'won')
  await click('ascend')
  const move = (x, z) => p.evaluate(northPilot, { x, z })
  await move(0, 102)
  for (const [x, z, seconds] of [
    [-55, 65, 4],
    [-81, -8, 5],
    [-48, -72, 6],
  ]) {
    await move(x, z)
    await wait(seconds)
  }
  await wait(3.1)
  await move(0, -113)
  await move(0, -202)
  const end = await read()
  console.log(
    'flight',
    salt.hp,
    salt.blocks,
    port.hp,
    port.port.evaded,
    end.hp,
    end.mode,
    end.north.count,
  )
  return { end, route: await p.evaluate(() => window.route) }
}
