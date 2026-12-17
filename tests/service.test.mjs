import { test } from 'node:test'
import assert from 'node:assert/strict'
import { C } from '../src/config.ts'
import { fresh } from '../src/state.ts'
import { apply, openDeck, cancel } from '../src/assembly.ts'
import { choose, move, totals } from '../src/deck.ts'
import { manage, endFault, online, updateFault } from '../src/power.ts'
import { action, tick } from '../src/mission.ts'
import { strike, impact } from '../src/combat.ts'
import { request, experiment, change, serviceTick } from '../src/service.ts'
const part = (g, cell) => g.deck.find((p) => p.cell === cell)
const hp = (g, c) => part(g, c).hp
const damage = (g, c, n) => change(g, part(g, c), n)
const toggle = (g, c) => manage(g, 'switch', part(g, c).id)
function run(g, n) {
  for (let i = 0; i < n; i++) tick(g, new Set(), C.step)
}
function game(full = false, practice = false) {
  const g = {
    ...fresh(),
    mode: practice ? 'preview' : 'drive',
    salvaged: true,
    scrap: full ? 90 : 30,
    circuits: full ? 1 : 0,
    practice,
    p: { x: 0, z: 0 },
    enemy: { x: 0, z: 60 },
  }
  openDeck(g)
  for (const [kind, cell] of [
    ['shield', 'A2'],
    ...(full
      ? [
          ['generator', 'A3'],
          ['drone', 'C3'],
          ['crane', 'C1'],
        ]
      : []),
  ]) {
    g.editor.op = { kind }
    choose(g.editor, cell)
  }
  apply(g)
  g.engaged = !practice
  return g
}
test('충격파 ID, 방어 성공, 거리와 후방 발전기 연속 손상', () => {
  const g = game()
  for (const [i, value] of [40, 20, 0].entries()) {
    assert.equal(impact(g).target.cell, 'B3')
    strike(g, i)
    strike(g, i)
    assert.deepEqual(
      [g.hp, hp(g, 'B3'), g.bus.grid.supply],
      [84 - 16 * i, value, [6, 3, 0][i]],
    )
  }
  assert.equal(g.broken, 1)
  assert.equal(g.bus.waves, 3)
  g.enemy.z = 86
  strike(g, 4)
  assert.equal(g.hp, 52)
  const h = game()
  h.enemy = { x: -60, z: 0 }
  strike(h, 1)
  assert.equal(h.hp, 96)
  assert.ok(h.deck.every((p) => p.kind === 'core' || p.hp === 60))
  h.enemy = { ...h.p }
  assert.equal(impact(h).target.cell, 'B1')
  h.enemy = { x: 0, z: 60 }
  h.yaw = Math.PI
  assert.equal(impact(h).target.cell, 'B1')
  const many = game(true)
  assert.equal(impact(many).target.cell, 'B3')
  damage(many, 'B3', 0)
  assert.equal(impact(many).target.cell, 'A3')
})
test('수동 대상 고정, 파손 발전기 0 → 30 → 60, 수동 꺼짐 유지', () => {
  const g = game()
  g.enemy.x = 220
  damage(g, 'B3', 0)
  toggle(g, 'B1')
  for (const v of [30, 60]) {
    g.selected = 'B3'
    request(g)
    request(g)
    g.selected = 'A2'
    run(g, 119)
    assert.equal(hp(g, 'B3'), v - 30)
    run(g, 1)
    assert.deepEqual(
      [hp(g, 'B3'), g.scrap, g.bus.grid.supply, g.selected],
      [v, 10 - v / 6, v / 10, 'B2'],
    )
    assert.equal(online(g, 'turret'), false)
  }
  assert.equal(g.moduleRepairs, 2)
  const h = game()
  damage(h, 'B1', 50)
  h.selected = 'B1'
  request(h)
  damage(h, 'B1', 20)
  run(h, 120)
  assert.equal(hp(h, 'B1'), 50)
})
test('발전기 상한과 내구도 분리, 효과 없는 자동 작업 금지', () => {
  for (const n of [0, 20, 50]) {
    const g = game(true)
    damage(g, 'B3', n)
    g.bus.warning = C.step
    updateFault(g, C.step)
    assert.equal(g.bus.grid.supply, n ? 9 : 6)
    if (n === 50) {
      damage(g, 'B3', 20)
      damage(g, 'B3', 50)
      assert.equal(g.bus.grid.supply, 9)
      damage(g, 'B3', 20)
    }
    for (let i = 0; i < 150; i++) serviceTick(g, C.step, true)
    assert.equal(g.scrap, 5)
    assert.equal(g.droneId, '')
    endFault(g)
    assert.equal(g.bus.grid.supply, n ? 9 : 6)
    assert.equal(totals(g.deck).supply, 12)
  }
})
test('드론 자기 정비·중복·전원 중단과 마지막 고철 수동 우선', () => {
  const g = game(true)
  g.enemy.x = 220
  damage(g, 'C3', 40)
  g.selected = 'C3'
  request(g, true)
  assert.equal(g.droneId, '')
  damage(g, 'B1', 40)
  g.selected = 'B1'
  request(g, true)
  request(g)
  assert.equal(g.scrap, 5)
  run(g, 60)
  toggle(g, 'C3')
  assert.equal(g.droneId, '')
  assert.equal(g.scrap, 5)
  toggle(g, 'C3')
  request(g, true)
  run(g, 119)
  g.selected = 'C3'
  request(g)
  run(g, 1)
  assert.equal(g.scrap, 0)
  assert.equal(hp(g, 'B1'), 40)
  assert.equal(g.dispatches, 0)
  run(g, 119)
  assert.equal(hp(g, 'C3'), 60)
})
test('지정 드론 정비는 귀환 중 완료, 사망과 귀환 결과 시 결제 중단', () => {
  for (const mode of ['return', 'lost', 'won']) {
    const g = game(true)
    damage(g, 'B1', 45)
    g.selected = 'B1'
    request(g, true)
    run(g, 119)
    if (mode === 'lost') {
      g.hp = 1
      g.wave = C.step
    } else {
      g.armor = 0
      if (mode === 'won') {
        g.enemy = { x: g.p.x + 26, z: g.p.z }
        action(g, 'KeyE')
        g.p = { x: 0, z: -201 }
      }
    }
    run(g, 2)
    assert.equal(g.scrap, mode === 'return' ? 0 : 5)
    assert.equal(hp(g, 'B1'), mode === 'return' ? 60 : 45)
    assert.equal(g.droneId, '')
  }
})
test('모든 발전기와 유일 포탑 파손, 비상 정비 순서와 재개', () => {
  const g = game(true)
  g.scrap = 0
  g.enemy = { x: 250, z: 0 }
  for (const cell of ['B3', 'A3', 'B1']) damage(g, cell, 0)
  run(g, 479)
  assert.equal(hp(g, 'B3'), 0)
  action(g, 'Escape')
  run(g, 500)
  assert.equal(hp(g, 'B3'), 0)
  action(g, 'Escape')
  run(g, 1)
  assert.deepEqual([hp(g, 'B3'), hp(g, 'B1')], [1, 0])
  run(g, 480)
  assert.deepEqual(
    [hp(g, 'A3'), hp(g, 'B1'), g.emergencies, g.scrap],
    [0, 1, 2, 0],
  )
  assert.ok(!online(g, 'turret'))
  action(g, 'KeyQ')
  assert.ok(online(g, 'turret'))
  g.enemy = { x: 60, z: 0 }
  run(g, 60)
  assert.equal(g.armor, 195)
})
test('자유 설계 장비 파손, ID 유지, 상한과 시험 초기화, 실전 격리', () => {
  const g = game(true, true)
  for (const c of ['C1', 'C3']) {
    g.selected = c
    experiment(g, 'break')
    assert.equal(hp(g, c), 0)
    assert.ok(!online(g, part(g, c).kind))
    assert.equal(g.broken, 0)
    experiment(g, 'fix')
    assert.equal(hp(g, c), 30)
  }
  const id = part(g, 'C3').id
  openDeck(g)
  cancel(g)
  assert.equal(hp(g, 'C3'), 30)
  openDeck(g)
  choose(g.editor, 'C3')
  move(g.editor)
  choose(g.editor, 'A1')
  apply(g)
  assert.equal(part(g, 'A1').id, id)
  assert.equal(hp(g, 'A1'), 30)
  damage(g, 'B3', 0)
  manage(g, 'test', 'base-generator', 3)
  damage(g, 'B3', 60)
  assert.equal(g.bus.grid.supply, 9)
  experiment(g, 'reset')
  assert.equal(g.bus.grid.supply, 12)
  assert.equal(hp(g, 'A1'), 60)
  assert.deepEqual([g.scrap, g.circuits], [5, 0])
  Object.assign(g, fresh())
  assert.equal(g.deck.length, 3)
  assert.equal(hp(g, 'B3'), 60)
})
