import { openDeck, apply } from '../src/assembly.ts'
import { choose } from '../src/deck.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PerspectiveCamera, Vector3 } from 'three'
import { C, distance } from '../src/config.ts'
import { fresh } from '../src/state.ts'
import { action, tick } from '../src/mission.ts'
import { contact, drive, fixedClock, penetration } from '../src/motion.ts'
import { covered } from '../src/combat.ts'
import { follow } from '../src/camera.ts'
function equip(g) {
  const foe = g.enemy
  g.enemy = { x: g.p.x + 26, z: g.p.z }
  g.engaged = true
  g.armor = 0
  action(g, 'KeyE')
  g.enemy = foe
}
const game = () => ({ ...fresh(), mode: 'drive' })
function run(g, keys, frames) {
  const set = new Set(keys.split(' '))
  for (let i = 0; i < frames; i++) drive(g, set, C.step)
}
test('30/60/120 fps 고정 시간 간격', () => {
  const rows = [30, 60, 120].map((fps) => {
    const g = game(),
      keys = new Set(['KeyW']),
      clock = fixedClock(() => tick(g, keys, C.step))
    for (let i = 0; i < 10 * fps; i++) clock.advance(1 / fps)
    const d = distance(g.p, C.start)
    assert.equal(g.left, g.right)
    const turn = game(),
      spin = fixedClock(() => tick(turn, new Set(['KeyA']), C.step))
    for (let i = 0; i < 2 * fps; i++) spin.advance(1 / fps)
    return [fps, d, (-turn.yaw * 180) / Math.PI]
  })
  console.log(rows)
  for (const [, d, a] of rows) {
    assert.ok(Math.abs(d - rows[0][1]) < 0.5 && d > 80)
    assert.ok(Math.abs(a - rows[0][2]) < 1 && a > 90)
  }
})
test('상한과 제동, 동시 입력과 반대 방향', () => {
  const g = game()
  run(g, 'KeyW', 220)
  assert.equal(g.speed, 10)
  const z = g.p.z
  run(g, 'Space KeyW KeyA', 90)
  assert.equal(g.speed, 0)
  assert.equal(g.yaw, 0)
  console.log('stop', z - g.p.z)
  assert.ok(Math.abs(z - g.p.z - 6.25) < 0.5)
  run(g, 'KeyW KeyS KeyD KeyA', 60)
  assert.equal(g.speed, 0)
  run(g, 'KeyS', 160)
  assert.equal(g.speed, -5)
  run(g, 'KeyW', 60)
  assert.equal(g.speed, 0)
  equip(g)
  run(g, 'KeyW', 300)
  assert.equal(g.speed, 13)
  g.repair = 1
  run(g, 'KeyW', 1)
  assert.equal(g.speed, 6.5)
  run(g, 'KeyS', 200)
  assert.equal(g.speed, -2.5)
  g.cargo.items[0].state = '보관'
  run(g, 'KeyW', 200)
  assert.equal(g.speed, 5)
})
test('제자리 선회 반대 궤도와 응답 시간', () => {
  const g = game()
  let n = 0
  while (g.yaw < Math.PI / 2 && n < 130) {
    run(g, 'KeyD', 1)
    n++
  }
  console.log('90 degrees', n / 60)
  assert.ok(n <= 120)
  while (g.yaw < Math.PI * 2 && n++ < 450) run(g, 'KeyD', 1)
  assert.ok(
    g.yaw >= Math.PI * 2 &&
      distance(g.p, C.start) < 0.1 &&
      g.left === -g.right &&
      g.left > 0,
  )
  run(g, '', 9)
  assert.ok(Math.abs(g.omega) < 1e-8)
})
test('둔덕과 카메라 독립 방어 판정, 충격 주기', () => {
  const g = game()
  g.side = 1
  for (const z of [201, 178, 155]) {
    g.p = { x: -40, z }
    const pose = contact(g.p, 0)
    assert.equal(Math.sign(pose.pitch), Math.sign(z - 178))
    for (const zoom of [28, 65])
      for (const angle of [0, Math.PI])
        for (const a of [60, 61]) {
          g.enemy = { x: 10, z }
          g.yaw = (a * Math.PI) / 180
          follow(
            new PerspectiveCamera(),
            g,
            new Vector3(-40, pose.y, z),
            {
              angle,
              zoom,
              follow: 0,
              pitch: 0,
              distance: zoom,
              lift: 0,
              focus: 0,
              drag: true,
            },
            0.016,
          )
          assert.equal(covered(g), a === 60)
        }
  }
  for (const side of [-1, 1]) {
    const g = game()
    g.enemy = { x: 60, z: 220 }
    g.salvaged = true
    g.scrap = 30
    openDeck(g)
    choose(g.editor, side === 1 ? 'C2' : 'A2')
    apply(g)
    const go = (n) => {
      for (let i = 0; i < n; i++) tick(g, new Set(), C.step)
    }
    go(119)
    assert.ok(g.wave > 2)
    go(1)
    assert.ok(g.wave <= 2 + 1e-8)
    go(120)
    assert.equal(g.hp, side === 1 ? 96 : 84)
    go(240)
    assert.equal(g.hp, side === 1 ? 92 : 68)
  }
})
test('교각 직진, 대각선 접촉과 후진, 13m/s 관통 방지', () => {
  const g = game()
  equip(g)
  g.p = { x: 43, z: 205 }
  run(g, 'KeyW', 500)
  assert.ok(g.p.z < 130)
  g.p = { x: 43, z: 190 }
  g.yaw = 0.25
  run(g, 'KeyW', 180)
  assert.ok(g.p.z < 157 && g.p.x < 47)
  run(g, 'Space', 110)
  run(g, 'KeyD', 60)
  assert.ok(!penetration(g.p, g.yaw, g.enemy))
  const before = { ...g.p }
  run(g, 'KeyS', 90)
  assert.ok(distance(before, g.p) > 1)
  g.p = { x: 0, z: 165 }
  g.yaw = Math.PI / 2
  g.omega = 0
  g.speed = 13
  run(g, 'KeyW', 220)
  assert.ok(Math.abs(g.p.x - 13.5) < 0.01)
  assert.equal(g.actual, 0)
  const t = g.left
  run(g, 'KeyW', 60)
  assert.equal(g.left, t)
  run(g, 'KeyS', 120)
  assert.ok(g.p.x < 10)
})
