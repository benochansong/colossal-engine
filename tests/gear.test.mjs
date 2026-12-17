import { test } from 'node:test'
import assert from 'node:assert/strict'
import { C, distance, kinds, chassis } from '../src/config.ts'
import { fresh } from '../src/state.ts'
import { action, tick } from '../src/mission.ts'
import { mount, closeGarage } from '../src/garage.ts'
import { fixedClock, drive, height } from '../src/motion.ts'
import { worldPoint } from '../src/runningGear.ts'
import { sites } from '../src/salvage.ts'
import { manage } from '../src/power.ts'
import { apply } from '../src/assembly.ts'
import { choose } from '../src/deck.ts'
import { kneeAt } from '../src/undercarriage.ts'
import { Vector3 } from 'three'
function setup(kind, p = C.start, yaw = 0) {
  const g = { ...fresh(), mode: 'drive', p: { ...p }, yaw }
  mount(g, kind)
  return g
}
function run(g, keys, n) {
  const s = new Set(keys.split(' '))
  for (let i = 0; i < n; i++) tick(g, s, C.step)
}
const close = (v, w) => assert.ok(Math.abs(v - w) < 0.001, v + ' != ' + w)
test('세 구동계 속도 상한, 후진 조향, 제동, 고정 프레임 간격', () => {
  for (const [i, key] of kinds.entries()) {
    const d = []
    for (const fps of [30, 60, 120]) {
      const g = setup(key)
      const clock = fixedClock(() => run(g, 'KeyW', 1))
      for (let j = 0; j < fps * 10; j++) clock.advance(1 / fps)
      d.push(distance(g.p, C.start))
      close(g.actual, [10, 16, 8][i])
      const foe = g.enemy
      g.enemy = { x: g.p.x + 26, z: g.p.z }
      g.engaged = true
      g.armor = 0
      action(g, 'KeyE')
      g.enemy = foe
      run(g, 'KeyW', 120)
      close(g.actual, [13, 19, 11][i])
      g.manualId = 'base-core'
      g.repair = 1
      drive(g, new Set(['KeyW']), C.step)
      close(g.actual, [6.5, 9.5, 5.5][i])
      run(g, 'Space', 120)
      close(g.actual, 0)
      run(g, 'KeyS', 200)
      close(g.actual, -[5, 6, 4][i])
      run(g, 'KeyS KeyA', 30)
      assert.ok(g.yaw < 0)
    }
    assert.ok(Math.max(...d) - Math.min(...d) < 0.5)
    console.log(key, '10s', d)
    const g = setup(key)
    run(g, 'KeyD', 120)
    if (key === 'wheel') {
      assert.equal(g.yaw, 0)
      assert.equal(g.gear.steer, 1)
      run(g, 'KeyD KeyW', 120)
      assert.ok(g.yaw > 0 && g.gear.spin[0] !== g.gear.spin[4])
    } else assert.ok(g.yaw > Math.PI / 2)
  }
})
test('정방향 코스의 실측 시간, 순위, 노면 상한 및 최단 회차 보존', () => {
  const rows = []
  for (const [i, key] of kinds.entries()) {
    const g = setup(key, C.start, Math.PI / 2)
    const max = [0, 0, 0]
    for (let j = 0; j < 3000 && g.p.x < 231; j++) {
      run(g, 'KeyW', 1)
      for (const [index, x] of [50, 120, 190].entries())
        if (g.p.x > x && g.p.x < x + 18)
          max[index] = Math.max(max[index], g.actual)
    }
    max.forEach((v, j) =>
      close(
        v,
        [
          [10, 9.5, 5],
          [16, 6.4, 4],
          [8, 6.8, 7.6],
        ][i][j],
      ),
    )
    const best = g.trial.last
    assert.equal(best.length, 4)
    rows.push(best)
    console.log(key, 'course', best)
    g.p = { ...C.start }
    mount(g, key)
    run(g, 'KeyW', 520)
    assert.ok(g.trial.next)
    run(g, 'Space', 170)
    const t = g.time
    action(g, 'Escape')
    run(g, 'KeyW', 600)
    assert.equal(g.time, t)
    action(g, 'Escape')
    run(g, 'KeyW', 2300)
    assert.ok(g.trial.last[3] > best[3])
    mount(g, 'leg')
    assert.deepEqual(g.trial.best[key], best)
    assert.equal(g.scrap, 0)
  }
  for (const [i, winner] of [1, 0, 2].entries())
    assert.equal(Math.min(...rows.map((r) => r[i])), rows[winner][i])
})
test('시험로 이탈과 후진은 진행 기록만 취소', () => {
  for (const leave of [false, true]) {
    const g = setup('track', C.start, Math.PI / 2)
    run(g, 'KeyW', 400)
    assert.equal(g.trial.next, 1)
    if (leave) g.p.z += 18
    run(g, 'KeyS', 140)
    assert.equal(g.trial.next, 0)
    assert.deepEqual(g.trial.best, {})
  }
})
test('6족 지지 발 고정, 단차, 회전, 24m 통로와 경계', () => {
  for (const [p, yaw, keys, frames] of [
    [C.start, Math.PI / 2, 'KeyW', 2700],
    [C.start, 0, 'KeyD', 700],
    [C.start, 0, 'KeyW KeyD', 700],
    [C.start, 0, 'KeyS KeyA', 700],
    [{ x: 43, z: 216 }, 0, 'KeyW', 780],
    [{ x: -40, z: 220 }, 0, 'KeyW', 750],
  ]) {
    const g = setup('leg', p, yaw)
    let support = 6,
      slip = 0,
      max = 0,
      min = 100
    for (let j = 0; j < frames; j++) {
      const prev = g.gear.feet.map((f) => ({ ...f })),
        y = g.gear.body
      run(g, keys, 1)
      assert.ok(Math.abs(g.gear.body - y) < 0.15)
      support = Math.min(support, g.gear.feet.filter((f) => !f.up).length)
      for (const [i, f] of g.gear.feet.entries()) {
        if (!f.up && !prev[i].up) slip = Math.max(slip, distance(f, prev[i]))
        if (!f.up) close(f.y, height(f.x, f.z))
        if (p.x === 43 && Math.abs(f.z - 165) < 19)
          assert.ok(Math.abs(f.x - 43) + 1.2 < 12)
        const pt = worldPoint(g.p, g.yaw, f.side * 5.9, f.row * 8)
        const hip = new Vector3(pt.x, g.gear.body + 5.45, pt.z),
          foot = new Vector3(f.x, f.y + 0.73, f.z)
        max = Math.max(max, hip.distanceTo(foot))
        min = Math.min(min, hip.distanceTo(foot))
        const knee = kneeAt(hip, foot, f.side)
        close(knee.distanceTo(hip), chassis.link)
        close(knee.distanceTo(foot), chassis.link)
        assert.ok(
          Number.isFinite(f.y) && Math.abs(f.x) < 300 && Math.abs(f.z) < 300,
        )
      }
    }
    console.log(p, keys, { support, slip, min, max })
    assert.ok(
      support >= 3 && slip <= 0.1 && min > 0.5 && max < 2 * chassis.link,
    )
    if (p.x === 43) assert.ok(g.p.z < 140)
    run(g, 'Space', 60)
    const steps = g.gear.steps
    run(g, '', 120)
    assert.equal(steps, g.gear.steps)
    assert.ok(g.gear.feet.every((f) => !f.up))
  }
})
test('정비소 진입 조건, 10회 교체와 취소 후 임무 및 갑판 보존', () => {
  const g = setup('track')
  for (const p of [C.yard, ...sites.slice(0, 2)]) {
    g.p = { x: p.x, z: p.z }
    action(g, 'KeyE')
  }
  action(g, 'KeyB')
  choose(g.editor, 'A2')
  apply(g)
  manage(g, 'switch', 'base-turret')
  action(g, 'KeyG')
  assert.equal(g.mode, 'drive')
  g.p = { ...C.start }
  g.actual = 0.3
  action(g, 'KeyG')
  assert.equal(g.mode, 'drive')
  g.actual = 0
  const snapshot = () =>
    structuredClone([
      g.p,
      g.yaw,
      g.deck,
      g.bus.settings,
      g.hp,
      g.scrap,
      g.circuits,
      g.collected,
      g.crafted,
      g.side,
      g.salvaged,
    ])
  const before = snapshot()
  assert.equal(g.scrap, 55)
  assert.equal(g.circuits, 1)
  for (let i = 0; i < 10; i++) {
    action(g, 'KeyG')
    run(g, 'KeyW', 120)
    assert.equal(g.time, 0)
    g.choice = kinds[i % 3]
    action(g, 'Escape')
    assert.deepEqual(snapshot(), before)
    action(g, 'KeyG')
    g.choice = kinds[i % 3]
    closeGarage(g, true)
    assert.equal(g.kind, kinds[i % 3])
    assert.deepEqual(snapshot(), before)
  }
  g.enemy = { x: 24, z: 220 }
  action(g, 'KeyG')
  g.choice = 'leg'
  closeGarage(g, true)
  assert.equal(g.mode, 'garage')
  assert.equal(g.kind, 'track')
  assert.ok(g.garageError)
  action(g, 'Escape')
  g.engaged = true
  action(g, 'KeyG')
  assert.equal(g.mode, 'drive')
})
