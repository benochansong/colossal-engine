import { test } from 'node:test'
import assert from 'node:assert/strict'
import { C } from '../src/config.ts'
import { fresh } from '../src/state.ts'
import { manage, online } from '../src/power.ts'
import { apply, openDeck, cancel } from '../src/assembly.ts'
import {
  allocate,
  choose,
  move,
  remove,
  resetDraft,
  undo,
} from '../src/deck.ts'
import { action, tick } from '../src/mission.ts'
import { covered } from '../src/combat.ts'

function setup(practice = false) {
  const g = {
    ...fresh(),
    mode: practice ? 'preview' : 'drive',
    practice,
    salvaged: true,
    scrap: practice ? 90 : 30,
    enemy: { x: 60, z: 220 },
  }
  openDeck(g)
  const add = (kind, cell) => {
    g.editor.op = { kind }
    choose(g.editor, cell)
  }
  add('shield', 'C2')
  if (practice) {
    add('generator', 'A3')
    add('turret', 'C1')
  }
  apply(g)
  return g
}
const id = (g, cell) => g.deck.find((p) => p.cell === cell).id
const output = (g, cell, n) => manage(g, 'test', id(g, cell), n)
const toggle = (g, cell) => manage(g, 'switch', id(g, cell))
const run = (g, n) => {
  for (let i = 0; i < n; i++) tick(g, new Set(), C.step)
}
const states = (g) =>
  g.bus.grid.consumers.filter((c) => c.status === '가동').map((c) => c.cell)
function check(g, used, supply, demand) {
  const t = g.bus.grid
  assert.deepEqual(
    [t.used, t.supply, t.demand, t.shortage],
    [used, supply, demand, demand - used],
  )
  assert.ok(t.used >= 0 && t.used <= t.supply)
  assert.deepEqual(t, allocate(g.deck, g.bus.settings))
}
test('정상 우선순위, 두 번째 실제 충격, 예고 변경과 8초간 저하', () => {
  const g = setup()
  action(g, 'KeyQ')
  check(g, 6, 6, 6)
  assert.equal(g.bus.revision, 0)
  run(g, 479)
  assert.equal(g.bus.warning, 0)
  run(g, 1)
  assert.equal(g.bus.warning, 2)
  assert.match(g.bus.prediction, /방어막/)
  action(g, 'KeyQ')
  assert.match(g.bus.prediction, /포탑/)
  toggle(g, 'B1')
  assert.equal(g.bus.prediction, '')
  manage(g, 'all')
  run(g, 119)
  check(g, 6, 6, 6)
  run(g, 1)
  check(g, 3, 3, 6)
  assert.equal(g.bus.reduced, 8)
  assert.deepEqual(states(g), ['C2'])
  run(g, 119)
  action(g, 'KeyQ')
  run(g, 1)
  assert.equal(g.hp, 76)
  assert.deepEqual(states(g), ['B1'])
  action(g, 'KeyQ')
  run(g, 240)
  assert.equal(g.hp, 72)
  run(g, 119)
  check(g, 3, 3, 6)
  run(g, 1)
  check(g, 6, 6, 6)
  const revision = g.bus.revision
  g.enemy.x = 220
  run(g, 240)
  g.enemy.x = 60
  run(g, 480)
  assert.equal(g.bus.revision, revision)
  assert.equal(g.bus.warning, 0)
})
test('사거리 밖에서는 미발동, 패널 우선 닫기와 일시정지, 격파 복구', () => {
  for (const extra of [0, 150]) {
    const g = setup()
    g.engaged = true
    g.enemy.x = 210
    run(g, 480)
    assert.equal(g.bus.waves, 0)
    g.enemy.x = 60
    run(g, 480 + extra)
    action(g, 'KeyP')
    action(g, 'Escape')
    assert.equal(g.mode, 'drive')
    action(g, 'Escape')
    const frozen = structuredClone(g)
    run(g, 900)
    action(g, 'KeyP')
    action(g, 'KeyQ')
    assert.deepEqual(g, frozen)
    action(g, 'Escape')
    g.armor = 5
    g.shots = [{ ...g.enemy }]
    run(g, 1)
    assert.equal(g.armor, 0)
    assert.equal(g.bus.reduced + g.bus.warning, 0)
    check(g, 6, 6, 6)
  }
})
test('패배 동결과 새 출격 초기화', () => {
  const g = setup()
  run(g, 600)
  g.hp = 1
  g.wave = 0.01
  run(g, 1)
  assert.equal(g.mode, 'lost')
  const frozen = structuredClone(g)
  run(g, 900)
  assert.deepEqual(g, frozen)
  Object.assign(g, fresh())
  assert.deepEqual(g.bus, fresh().bus)
})
test('발전기 순차 정지·복귀, 우선순위와 중복 알림 억제', () => {
  const g = setup(true)
  check(g, 9, 12, 9)
  output(g, 'A3', 0)
  check(g, 6, 6, 9)
  assert.deepEqual(states(g), ['C2', 'B1'])
  const grid = g.bus.grid,
    revision = g.bus.revision
  output(g, 'A3', 0)
  manage(g, 'defend')
  assert.equal(g.bus.grid, grid)
  assert.equal(g.bus.revision, revision)
  action(g, 'KeyQ')
  assert.deepEqual(states(g), ['B1', 'C1'])
  output(g, 'B3', 0)
  check(g, 0, 0, 9)
  toggle(g, 'B1')
  manage(g, 'all')
  check(g, 0, 0, 9)
  output(g, 'A3', 6)
  check(g, 6, 6, 9)
  output(g, 'B3', 6)
  check(g, 9, 12, 9)
  toggle(g, 'C2')
  output(g, 'B3', 0)
  action(g, 'KeyQ')
  output(g, 'B3', 6)
  check(g, 6, 12, 6)
  assert.equal(online(g, 'shield'), false)
  assert.equal(g.scrap, 25)
  manage(g, 'all')
  check(g, 9, 12, 9)
})
test('설계 한도 독립, 취소·이동·철거와 재설치, 복원', () => {
  const g = setup(true)
  toggle(g, 'C1')
  output(g, 'A3', 0)
  action(g, 'KeyQ')
  openDeck(g)
  choose(g.editor, 'A3')
  remove(g.editor)
  assert.match(g.editor.message, /전력 3 부족/)
  cancel(g)
  check(g, 6, 6, 6)
  openDeck(g)
  const e = g.editor
  choose(e, 'C1')
  move(e)
  choose(e, 'A1')
  undo(e)
  assert.deepEqual(g.bus.settings.off, [id(g, 'C1')])
  choose(e, 'C1')
  move(e)
  choose(e, 'A1')
  apply(g)
  assert.deepEqual(g.bus.settings.off, [id(g, 'A1')])
  openDeck(g)
  choose(g.editor, 'A1')
  remove(g.editor)
  apply(g)
  assert.deepEqual(g.bus.settings.off, [])
  openDeck(g)
  g.editor.op = { kind: 'turret' }
  choose(g.editor, 'C1')
  apply(g)
  check(g, 6, 6, 9)
  openDeck(g)
  g.editor.dialog = 'reset'
  resetDraft(g.editor)
  apply(g)
  assert.deepEqual(g.bus.settings, fresh().bus.settings)
  assert.equal(g.scrap, 90)
})
test('60도·61도와 전원 차단 중 피해, 복귀 후 방어', () => {
  const g = setup()
  g.yaw = Math.PI / 3
  assert.ok(covered(g))
  g.yaw = (61 * Math.PI) / 180
  assert.ok(!covered(g))
  g.yaw = 0
  toggle(g, 'C2')
  g.wave = 0.001
  run(g, 1)
  assert.equal(g.hp, 84)
  toggle(g, 'C2')
  g.wave = 0.001
  run(g, 1)
  assert.equal(g.hp, 80)
})
test('이미 발사한 구체는 한 번만 적중하고 전원 반복 조작 중 쿨다운 보존', () => {
  const g = setup()
  run(g, 1)
  assert.equal(g.shots.length, 1)
  toggle(g, 'B1')
  const cd = g.gun
  run(g, 100)
  assert.equal(g.gun, cd)
  assert.equal(g.armor, 195)
  for (let i = 0; i < 60; i++) {
    toggle(g, 'B1')
    toggle(g, 'B1')
    run(g, 1)
  }
  assert.equal(g.gun, cd)
  toggle(g, 'B1')
  run(g, 59)
  assert.equal(g.shots.length, 0)
  run(g, 1)
  assert.equal(g.shots.length, 1)
})
test('수동 해제는 편집기 전력 초과를 허용하지 않는다', () => {
  const g = setup(true)
  toggle(g, 'C1')
  toggle(g, 'B1')
  openDeck(g)
  choose(g.editor, 'A3')
  remove(g.editor)
  assert.equal(g.editor.history.length, 0)
  const deck = g.deck.filter((p) => p.cell !== 'A3')
  const withExtras = [
    ...deck,
    { id: 'extra-12', cell: 'A1', kind: 'turret', paid: 20 },
    { id: 'extra-9', cell: 'A2', kind: 'turret', paid: 20 },
  ]
  assert.deepEqual(
    allocate(withExtras).consumers.map((c) => c.id),
    [id(g, 'C2'), 'base-turret', id(g, 'C1'), 'extra-9', 'extra-12'],
  )
})
