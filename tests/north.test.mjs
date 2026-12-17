import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh } from '../src/state.ts'
import { enter, ascend, retryNorth } from '../src/expedition.ts'
import { mount } from '../src/garage.ts'
import { lift } from '../src/port.ts'
import { action, tick } from '../src/mission.ts'
import { C, kinds, distance } from '../src/config.ts'
import {
  arrived,
  inner,
  outer,
  pads,
  columns,
  sheltered,
  northHit,
  gapAt,
} from '../src/ring.ts'
import { fixedClock } from '../src/motion.ts'
import { capture, hazard, finish, shielded } from '../src/finale.ts'
import { refresh } from '../src/power.ts'
import { slot } from '../src/inventory.ts'
function works() {
  const g = {
    ...fresh(),
    mode: 'drive',
    side: 1,
    salvaged: true,
    engaged: true,
    armor: 0,
    enemy: { x: 30, z: 220 },
  }
  g.deck.push({ kind: 'shield', cell: 'C2', id: 'test', hp: 60, paid: 20 })
  action(g, 'KeyE')
  g.p = { ...C.tower }
  g.mode = 'won'
  assert.ok(enter(g, '첫 귀환'))
  g.port.route = 'bridge'
  g.port.merged = g.port.closed = g.engaged = true
  g.armor = 0
  g.p = { x: 0, z: -275 }
  action(g, 'KeyE')
  g.mode = 'won'
  g.p = { ...lift }
  g.hp = 70
  g.deck[1].hp = 70
  g.scrap = 5
  return g
}
function start(inside = false) {
  const g = works()
  assert.ok(ascend(g))
  if (inside) {
    g.engaged = g.north.inside = true
    g.p = { ...pads[0] }
  }
  return g
}
function run(g, seconds, key = '') {
  const keys = new Set([key])
  for (let i = 0; i < Math.round(seconds * 60); i++) tick(g, keys, C.step)
}
test('실전 부력판 소유와 승강장 검증, 준비 실패, 수리·재시도 보급과 복원', () => {
  const g = works()
  assert.equal(g.cargo.items[1].state, '보관')
  for (const patch of [
    { training: true },
    { practice: true },
    { armor: 5 },
    { mode: 'lost' },
    { p: C.tower },
    { cargo: { ...g.cargo, items: [slot(g)] } },
    { cargo: { ...g.cargo, keys: [] } },
  ])
    assert.ok(!ascend({ ...g, ...patch }))
  const prev = structuredClone(g)
  assert.throws(() =>
    ascend(g, () => {
      throw Error()
    }),
  )
  assert.deepEqual(g, prev)
  assert.ok(ascend(g))
  assert.ok(!ascend(g))
  assert.equal(g.scrap, 25)
  const saved = structuredClone(g)
  for (let i = 0; i < 3; i++) {
    action(g, 'KeyR')
    assert.equal(g.scrap, 20)
    run(g, 3)
    g.north.charge = true
    g.deck[0].hp = 0
    g.cargo.items[0].state = '보관'
    g.bus.settings.off.push('test')
    g.mode = 'lost'
    assert.ok(retryNorth(g))
    assert.deepEqual(g, saved)
  }
})
test('최고속 8륜 벽 충돌, 후진·닫힘 보류·재개방과 후미 통과', () => {
  const g = start()
  mount(g, 'wheel')
  g.speed = 19
  assert.ok(!gapAt(0, 135, g.north.angle))
  run(g, 3, 'KeyW')
  assert.equal(g.p.z, outer)
  assert.equal(g.hp, 70)
  run(g, 3)
  assert.ok(g.north.opening && gapAt(0, 135, g.north.angle))
  run(g, 3.2, 'KeyW')
  run(g, 13, 'Space')
  assert.ok(!g.north.inside && g.north.opening && g.p.z < outer)
  run(g, 7, 'KeyS')
  assert.ok(!g.north.opening && !g.north.inside)
  const h = start()
  mount(h, 'leg')
  run(h, 6)
  h.p.z = outer
  run(h, 9, 'KeyW')
  assert.ok(h.north.inside && h.p.z <= inner)
  assert.equal(h.hp, 70)
  const k = start()
  run(k, 18)
  assert.ok(!k.north.opening)
  run(k, 10)
  assert.ok(k.north.opening)
})
test('16m 포함, 16.01m 이탈·보존·감소, 순서, 피격과 중복 점유 방지', () => {
  const g = start(true),
    n = g.north
  g.p = { ...pads[2] }
  capture(g, 7)
  assert.equal(n.count, 0)
  g.p = { ...pads[0], x: pads[0].x + 16 }
  capture(g, 3)
  assert.equal(n.progress, 3)
  g.p.x += 0.01
  capture(g, 4)
  assert.equal(n.progress, 2)
  g.p = { ...pads[0] }
  n.phase = 1
  hazard(g, 1)
  capture(g, 2)
  capture(g, 7)
  assert.ok(g.hp < 70)
  assert.equal(n.count, 1)
  assert.equal(n.progress, 0)
  for (const k of kinds)
    for (const p of pads) {
      g.p = { ...p }
      mount(g, k)
      assert.ok(!northHit(g, p) && sheltered(p))
      assert.ok(n.relays.some((r) => distance(r, p) <= 80))
    }
})
test('충격파 방어각·전력·파손, 폭풍 45m와 방향, 동일 행동 ID', () => {
  for (const [angle, disabled] of [
    [60, ''],
    [61, ''],
    [60, 'power'],
    [60, 'broken'],
  ]) {
    const g = start(true)
    g.enemy = { x: g.p.x + 40, z: g.p.z }
    g.yaw = (angle * Math.PI) / 180
    g.north.phase = 1
    if (disabled === 'power') {
      g.deck[2].hp = 1
      g.bus.settings.attack = true
    }
    if (disabled === 'broken') g.deck[3].hp = 0
    refresh(g, g.bus.settings)
    const ok = angle === 60 && !disabled
    assert.equal(shielded(g), ok)
    hazard(g, 1)
    hazard(g, 1)
    assert.equal(g.hp, ok ? 66 : 58)
    assert.equal(g.bus.waves, 0)
  }
  const g = start(true),
    c = columns[0]
  g.north.phase = 3
  g.p.x = c.x + c.w + 45
  hazard(g, 1)
  assert.equal(g.hp, 70)
  assert.equal(g.north.shelters, 1)
  g.p.x += 0.01
  assert.ok(!sheltered(g.p))
  g.p.x = c.x - 10
  hazard(g, 2)
  hazard(g, 2)
  assert.equal(g.hp, 60)
})
test('중계기 실제 사격과 차단권 단일 소비, 12초 후 복구, 패널·일시정지', () => {
  const g = start(true),
    n = g.north
  run(g, 6)
  assert.ok(n.charge)
  assert.equal(n.relays.filter((p) => p.hp === 0).length, 1)
  action(g, 'KeyI')
  assert.equal(g.cargo.panel, 'read')
  run(g, 2)
  action(g, 'Escape')
  assert.equal(n.denied, 1)
  assert.ok(!n.charge)
  assert.equal(n.reboot, 12)
  action(g, 'KeyR')
  action(g, 'Escape')
  const before = structuredClone(g)
  run(g, 20)
  assert.deepEqual(g, before)
  action(g, 'Escape')
  run(g, 11.9)
  assert.ok(n.reboot > 0)
  run(g, 0.1)
  assert.ok(n.relays.every((r) => r.hp === 30))
})
test('동시 피해 우선, 출구 잠금, 실제 통과, 엔딩과 건너뛰기 멱등성', () => {
  for (const hp of [1, 70]) {
    const g = start(true),
      n = g.north
    g.hp = hp
    g.p = { ...pads[2] }
    n.count = 2
    n.progress = 6 - C.step
    n.phase = 1
    n.left = C.step
    run(g, C.step)
    if (hp === 1) {
      assert.equal(g.mode, 'lost')
      assert.equal(n.count, 2)
      continue
    }
    assert.equal(n.count, 3)
    assert.ok(!n.open && !n.charge)
    assert.equal(g.shots.length, 0)
    g.p = { x: 0, z: -205 }
    assert.ok(!arrived(g))
    g.p = { x: 0, z: -100 }
    run(g, 3)
    assert.ok(n.open)
    g.p.z = -205
    run(g, C.step)
    assert.ok(!arrived(g))
    g.p.z = -100
    run(g, 9, 'KeyW')
    assert.equal(g.mode, 'ending')
    const t = g.time
    run(g, 10)
    finish(g)
    action(g, 'Enter')
    assert.equal(g.mode, 'won')
    assert.equal(g.time, t)
    assert.equal(n.rewards.length, 2)
  }
})
test('30/60/120fps 동일 점유와 피해, 포탑 없는 점유와 6족 엄폐 이동', () => {
  const results = []
  for (const fps of [30, 60, 120]) {
    const g = start(true)
    g.deck[0].hp = 0
    refresh(g, g.bus.settings)
    const clock = fixedClock(() => run(g, C.step))
    for (let i = 0; i < fps * 20; i++) clock.advance(1 / fps)
    results.push([
      g.hp,
      g.north.count,
      g.north.shelters,
      g.north.seconds,
      g.processed,
    ])
  }
  assert.deepEqual(results[0], results[1])
  assert.deepEqual(results[1], results[2])
  const h = start(true)
  mount(h, 'leg')
  h.p = { x: -66, z: 49 }
  h.yaw = Math.PI / 2
  h.north.phase = 3
  h.north.left = 5
  assert.ok(!sheltered(h.p))
  run(h, 1.8, 'KeyA')
  run(h, 3.2, 'KeyW')
  assert.equal(h.north.shelters, 1)
})
