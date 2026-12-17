import { tick, action } from '../src/mission.ts'
import { fixedClock } from '../src/motion.ts'
import { choose } from '../src/deck.ts'
import { apply } from '../src/assembly.ts'
import { enter, ascend } from '../src/expedition.ts'
import { install } from '../src/inventory.ts'
import { blank, award } from '../src/checkpoint.ts'
import { readFileSync } from 'node:fs'
export const controls = ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space']
// Each character starting at A is a five-bit held-key mask for one 60 Hz simulation step.
export const route = readFileSync(
  new URL('standard.route', import.meta.url),
  'utf8',
)
  .split(/\r?\n/)
  .filter(Boolean)
export function replay(g, fps) {
  const data = blank()
  const keys = new Set(),
    states = []
  let mask = 0
  const timer = fixedClock(() => {
    tick(g, keys, 1 / 60)
    if (g.mode === 'ending') award(data, g)
  })
  const step = (dt) => timer.advance(dt)
  for (const op of route) {
    if (op.startsWith('!')) {
      if (op === '!start') {
        g.mode = 'drive'
        data.run = { latest: { runId: g.cargo.run } }
      }
      if (op === '!C2') choose(g.editor, 'C2')
      if (op === '!install') apply(g)
      if (op === '!nextRegion') {
        states.push([g.mode, g.hp, g.blocks, g.time])
        enter(g, '소금 평원')
      }
      if (op === '!wear')
        install(g, g.cargo.items.find((i) => i.kind === 'float').id)
      if (op === '!ascend') {
        states.push([g.mode, g.hp, g.port.evaded, g.time])
        ascend(g)
      }
      continue
    }
    if (op.startsWith('+')) {
      action(g, op.slice(1))
      continue
    }
    for (let i = 0; i < op.length;) {
      const next = op.charCodeAt(i) - 65
      if (mask !== next) {
        keys.clear()
        controls.forEach((k, j) => {
          if (next & (1 << j)) keys.add(k)
        })
        mask = next
      }
      let n = 1
      while (i + n < op.length && op[i] === op[i + n] && n < 60 / fps) n++
      if (fps > 60) for (let j = 0; j < fps / 60; j++) step(1 / fps)
      else step(n / 60)
      i += n
    }
    keys.clear()
    mask = 0
  }
  states.push([
    g.mode,
    g.hp,
    g.north.seconds,
    g.p,
    g.time,
    g.cargo.items.length,
    data.profile.completed.length,
  ])
  return states
}
