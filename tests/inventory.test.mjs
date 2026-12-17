import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Scene } from 'three'
import { fresh } from '../src/state.ts'
import { C, wrecks, kinds } from '../src/config.ts'
import { action, tick } from '../src/mission.ts'
import { mount } from '../src/garage.ts'
import { drive } from '../src/motion.ts'
import { slot, install, recycle, askRecycle } from '../src/inventory.ts'
import { fittings } from '../src/cargoView.ts'
import { fortress } from '../src/models.ts'
export const start = () => ({
  ...fresh(),
  mode: 'drive',
  engaged: true,
  salvaged: true,
  side: 1,
  armor: 0,
  scrap: 10,
  enemy: { x: 30, z: 220 },
})
const grab = (g) => action(g, 'KeyE')
function all() {
  const g = start()
  grab(g)
  for (const w of wrecks) {
    g.p = { x: -26, z: w.z }
    grab(g)
  }
  g.p = { ...C.start }
  action(g, 'KeyI')
  assert.equal(g.cargo.items.length, 3)
  return g
}
test('회수 거리, 교전 및 모의 조건과 30m 경계', () => {
  const g = start()
  for (const patch of [
    { armor: 5 },
    { training: true },
    { enemy: { x: 30.01, z: 220 } },
  ])
    grab({ ...g, ...patch })
  assert.equal(g.cargo.items.length, 0)
  grab(g)
  grab(g)
  assert.equal(g.cargo.items.length, 1)
  assert.equal(slot(g).kind, 'boost')
})
const move = (g, key, n) => {
  const keys = new Set([key])
  for (let j = 0; j < n; j++) drive(g, keys, C.step)
}
test('슬롯 20회 교환과 세 구동계 실속도', () => {
  const view = fittings(fortress(new Scene()))
  for (const [i, k] of kinds.entries()) {
    const g = all(),
      [a, b] = g.cargo.items
    for (let n = 0; n < 20; n++)
      for (const p of [b, a]) {
        assert.ok(install(g, p.id))
        assert.ok(!install(g, p.id))
        view.show(g)
        assert.deepEqual(
          Object.keys(view.models).filter((m) => view.models[m].visible),
          [p.kind],
        )
      }
    for (const [p, v] of [
      [a, [13, 19, 11][i]],
      [null, [10, 16, 8][i]],
      [b, [7.5, 8, 8][i]],
    ]) {
      g.yaw = p === b ? Math.PI / 2 : 0
      g.p = p === b ? { x: 174, z: 220 } : { ...C.start }
      mount(g, k)
      if (p !== a) assert.ok(install(g, (p ?? a).id, !p))
      action(g, 'KeyI')
      move(g, 'KeyW', 350)
      assert.ok(Math.abs(g.actual - v) < 0.01, k + ' ' + g.actual)
      if (p === b && !i) {
        g.repair = 1
        move(g, 'KeyW', 1)
        assert.equal(g.actual, 3.75)
      }
      mount(g, k)
      action(g, 'KeyI')
    }
  }
})
test('제동 거리', () => {
  for (const brake of [false, true]) {
    const g = all()
    install(g, g.cargo.items[brake ? 2 : 0].id, !brake)
    action(g, 'KeyI')
    move(g, 'KeyW', 240)
    const z = g.p.z
    move(g, 'Space', 120)
    console.log('brake', brake, z - g.p.z)
    assert.equal(g.actual, 0)
    assert.ok(Math.abs(z - g.p.z - (brake ? 4.17 : 6.25)) < 0.5)
  }
})
test('잠금, 취소, 분해 재실행, 재방문, 정비와 새 출격', () => {
  const g = all(),
    [a, b, c] = g.cargo.items
  install(g, b.id)
  for (const p of [a, b]) {
    askRecycle(g, p.id)
    assert.equal(g.cargo.pending, '')
  }
  install(g, a.id)
  askRecycle(g, b.id)
  action(g, 'Escape')
  assert.ok(!recycle(g, b.id))
  for (const p of [b, c]) {
    askRecycle(g, p.id)
    assert.ok(recycle(g, p.id))
    assert.ok(!recycle(g, p.id))
  }
  action(g, 'Escape')
  for (const w of wrecks) {
    g.p = { x: -26, z: w.z }
    grab(g)
  }
  assert.deepEqual(
    [
      g.scrap,
      g.circuits,
      g.cargo.scrap,
      g.cargo.circuits,
      g.cargo.items.length,
    ],
    [35, 1, 25, 1, 3],
  )
  g.hp = 70
  action(g, 'KeyR')
  assert.equal(g.scrap, 30)
  const h = start()
  assert.equal(h.cargo.scrap, 0)
  grab(h)
  assert.notEqual(slot(h).id, a.id)
})
test('기록과 소유 모두 필요, 장착·교체·빈 슬롯 귀환', () => {
  for (const mode of ['none', 'missing', 'record', 'boost', 'other', 'empty']) {
    const g = all(),
      [a, b] = g.cargo.items
    if (mode === 'other') install(g, b.id)
    if (mode === 'empty') install(g, a.id, true)
    if (mode === 'record') g.cargo.keys = []
    if (mode === 'missing') g.cargo.items.shift()
    if (mode === 'none') Object.assign(g, start())
    action(g, 'Escape')
    g.mode = 'drive'
    g.p = { x: 0, z: -200 }
    tick(g, new Set(), C.step)
    assert.equal(g.mode === 'won', ['boost', 'other', 'empty'].includes(mode))
  }
})
