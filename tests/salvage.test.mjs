import { test } from 'node:test'
import assert from 'node:assert/strict'
import { C, distance } from '../src/config.ts'
import { fresh } from '../src/state.ts'
import { sites, nearest } from '../src/salvage.ts'
import { action, tick } from '../src/mission.ts'
import { apply, openDeck, close } from '../src/assembly.ts'
import { choose, remove, undo, clear, evaluate } from '../src/deck.ts'
import { manage } from '../src/power.ts'
function run(g, n) {
  for (let i = 0; i < n; i++) tick(g, new Set(), C.step)
}
function add(g, kind, cell) {
  const e = g.editor
  clear(e)
  e.op = { kind }
  choose(e, cell)
}
function take(g, p) {
  g.p = { x: p.x, z: p.z }
  action(g, 'KeyE')
}
function setup(n = 2, crane = false, drone = false) {
  const g = { ...fresh(), mode: 'drive' }
  take(g, C.yard)
  for (const p of sites.slice(0, n)) take(g, p)
  assert.deepEqual(
    [g.scrap, g.circuits],
    [n === 5 ? 90 : n === 2 ? 75 : 30, n ? 1 : 0],
  )
  openDeck(g)
  choose(g.editor, 'A2')
  if (crane || drone) add(g, 'generator', 'A3')
  if (crane) add(g, 'crane', 'C1')
  if (drone) add(g, 'drone', 'C3')
  apply(g)
  return g
}
function amounts(g) {
  return [g.scrap, g.circuits, g.bus.grid.used, g.bus.grid.supply]
}
function fault(g) {
  g.p = { x: 0, z: 0 }
  g.enemy = { x: -60, z: 0 }
  run(g, 600)
  assert.equal(g.bus.reduced, 8)
}
test('직행과 우회 경로 거리, 예약 자원', () => {
  const g = setup(0)
  assert.deepEqual(amounts(g), [10, 0, 6, 6])
  const route = [C.yard, ...sites, { x: 0, z: 65 }]
  let min = Infinity
  for (let i = 1; i < route.length; i++)
    for (let j = 0; j <= 100; j++) {
      const p = route[i - 1],
        q = route[i]
      min = Math.min(
        min,
        distance(C.enemy, {
          x: p.x + ((q.x - p.x) * j) / 100,
          z: p.z + ((q.z - p.z) * j) / 100,
        }),
      )
    }
  console.log('route minimum', min)
  assert.ok(min > 95)
  openDeck(g)
  choose(g.editor, 'A2')
  remove(g.editor)
  add(g, 'generator', 'A3')
  assert.match(g.editor.message, /예약/)
  add(g, 'crane', 'C1')
  assert.match(g.editor.message, /추가 발전기/)
})
test('수집형 자동 회수와 E 중복 방지, 범위·전원·편집 중단', () => {
  const g = setup(2, true)
  assert.deepEqual(amounts(g), [15, 1, 7, 12])
  assert.equal(nearest(g, 'auto'), undefined)
  const p = sites[2]
  g.p = { ...p }
  run(g, 15)
  openDeck(g)
  run(g, 90)
  assert.ok(Math.abs(g.craneClock - 0.25) < 1e-8)
  close(g)
  action(g, 'Escape')
  const stopped = g.craneClock
  run(g, 60)
  assert.equal(g.craneClock, stopped)
  action(g, 'Escape')
  g.p.z += 25
  run(g, 1)
  assert.equal(g.craneClock, 0)
  g.p.z -= 25
  run(g, 15)
  const id = g.deck.find((i) => i.kind === 'crane').id
  manage(g, 'switch', id)
  assert.equal(g.craneClock, 0)
  manage(g, 'all')
  for (const s of sites.slice(2)) {
    g.p = { ...s }
    run(g, 30)
    action(g, 'KeyE')
  }
  assert.equal(g.auto, 15)
  assert.equal(g.scrap, 30)
  const h = setup(2, true)
  h.p = { ...p }
  run(h, 29)
  action(h, 'KeyE')
  run(h, 100)
  assert.equal(h.auto, 0)
  assert.equal(h.scrap, 20)
  for (const s of sites) take(h, s)
  assert.deepEqual([h.manual, h.foundCircuits], [90, 1])
  Object.assign(g, fresh())
  assert.deepEqual(
    [g.haul, g.craneClock, g.collected.length, g.circuits],
    [0, 0, 0, 0],
  )
})
test('정비형 드론 복구와 R 우선 처리', () => {
  for (const repair of [false, true]) {
    const g = setup(2, false, true)
    assert.deepEqual(amounts(g), [5, 0, 8, 12])
    fault(g)
    run(g, 119)
    if (repair) action(g, 'KeyR')
    run(g, 1)
    assert.equal(g.restores, repair ? 0 : 1)
    assert.equal(g.scrap, 0)
    run(g, 360)
    assert.equal(g.bus.reduced, 0)
    assert.equal(g.restores, repair ? 0 : 1)
  }
})
test('복합형 9/12 → 9/9 → 9/12, 보조 부품 우선순위', () => {
  const g = setup(5, true, true)
  assert.deepEqual(amounts(g), [5, 0, 9, 12])
  fault(g)
  assert.deepEqual(amounts(g), [5, 0, 9, 9])
  for (let i = 0; i < 2; i++) {
    action(g, 'KeyQ')
    assert.deepEqual(
      g.bus.grid.consumers.slice(-2).map((p) => p.kind),
      ['drone', 'crane'],
    )
  }
  run(g, 120)
  assert.deepEqual(amounts(g), [0, 0, 9, 12])
})
test('회로 환급·재설치·취소·실구매가 보존, 발전기 철거 제한', () => {
  const g = setup(5, true, true)
  for (let i = 0; i < 12; i++) {
    openDeck(g)
    const e = g.editor
    choose(e, 'A3')
    remove(e)
    assert.match(e.message, /전력/)
    clear(e)
    choose(e, 'C3')
    remove(e)
    assert.equal(evaluate(e).circuits, 1)
    undo(e)
    assert.equal(evaluate(e).circuits, 0)
    choose(e, 'C3')
    remove(e)
    if (i % 2) {
      close(g)
    } else {
      apply(g)
      assert.equal(g.circuits, 1)
      openDeck(g)
      add(g, 'drone', 'C3')
      apply(g)
    }
    assert.deepEqual(amounts(g), [5, 0, 9, 12])
  }
  const h = setup(2)
  h.circuits = 0
  openDeck(h)
  add(h, 'generator', 'A3')
  add(h, 'drone', 'C3')
  assert.match(h.editor.message, /회로 1 부족/)
})
test('드론 전원 중단·자연 복구·적 격파·패배 동시 완료 무과금', () => {
  for (const cause of ['power', 'natural', 'victory', 'loss']) {
    const g = setup(2, false, true)
    fault(g)
    run(g, 119)
    if (cause === 'power') {
      manage(g, 'switch', g.deck.find((p) => p.kind === 'drone').id)
      manage(g, 'all')
    }
    if (cause === 'natural') g.bus.reduced = C.step
    if (cause === 'victory') {
      g.armor = 5
      g.shots = [{ ...g.enemy }]
    }
    if (cause === 'loss') {
      g.hp = 1
      g.wave = C.step
    }
    run(g, 1)
    assert.equal(g.scrap, 5)
    assert.equal(g.restores, 0)
  }
})
