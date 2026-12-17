import { openDeck } from '../src/assembly.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh } from '../src/state.ts'
import { action, tick } from '../src/mission.ts'
import { choose, move } from '../src/deck.ts'
import { apply } from '../src/assembly.ts'
import { covered } from '../src/combat.ts'
import { C } from '../src/config.ts'
const make = () => ({ ...fresh(), mode: 'drive' })
function run(g, n) {
  for (let i = 0; i < n; i++) tick(g, new Set(), C.step)
}
test('60° 포함, 61° 제외, 반대편과 90° 선회', () => {
  const g = make()
  g.side = 1
  g.p = { x: 0, z: 0 }
  g.enemy = { x: 50, z: 0 }
  for (const [a, ok] of [
    [60, true],
    [-60, true],
    [61, false],
    [180, false],
    [90, false],
  ]) {
    g.yaw = (a * Math.PI) / 180
    assert.equal(covered(g), ok)
  }
  g.enemy = { x: 0, z: -50 }
  g.side = -1
  assert.ok(covered(g))
  g.side = 1
  assert.ok(!covered(g))
})
test('순서와 잔액, 설치 취소, 중복 차감 방지, 무료 이전', () => {
  const g = make()
  const install = (s) => {
    action(g, 'KeyB')
    if (!g.editor) return
    if (g.side) {
      choose(g.editor, g.side < 0 ? 'A2' : 'C2')
      move(g.editor)
    }
    choose(g.editor, s < 0 ? 'A2' : 'C2')
    apply(g)
  }
  install(1)
  assert.equal(g.side, 0)
  assert.equal(g.mode, 'drive')
  g.p = { ...C.yard }
  action(g, 'KeyE')
  action(g, 'KeyE')
  action(g, 'KeyB')
  choose(g.editor, 'A2')
  action(g, 'Escape')
  assert.equal(g.scrap, 30)
  assert.equal(g.editor.dialog, 'discard')
  action(g, 'Escape')
  action(g, 'Undo')
  action(g, 'Escape')
  g.scrap = 19
  install(1)
  assert.equal(g.side, 0)
  action(g, 'Escape')
  action(g, 'Escape')
  g.scrap = 30
  install(1)
  apply(g)
  install(1)
  assert.equal(g.scrap, 10)
  install(-1)
  assert.equal(g.side, -1)
  assert.equal(g.scrap, 10)
})
test('수리 상한과 일시정지, 사망 즉시 회복 중단', () => {
  const g = { ...make(), engaged: true, scrap: 10, side: 1 }
  action(g, 'KeyR')
  assert.equal(g.scrap, 10)
  g.hp = 95
  action(g, 'KeyR')
  action(g, 'KeyR')
  assert.equal(g.scrap, 5)
  action(g, 'Escape')
  run(g, 300)
  assert.equal(g.repair, 2)
  assert.equal(g.wave, 4)
  action(g, 'Escape')
  run(g, 120)
  assert.equal(g.hp, 100)
  g.hp = 1
  g.wave = 0.001
  g.enemy = { x: 0, z: 160 }
  action(g, 'KeyR')
  run(g, 200)
  assert.equal(g.hp, 0)
  assert.equal(g.mode, 'lost')
})
test('조기 귀환 차단, 구동기 단일 회수', () => {
  const g = make()
  g.p = { x: 0, z: -201 }
  run(g, 1)
  assert.equal(g.mode, 'drive')
  g.armor = 0
  g.engaged = true
  g.enemy = { x: 26, z: -201 }
  action(g, 'KeyE')
  assert.equal(g.cargo.items[0].state, '장착')
  action(g, 'KeyE')
  assert.match(g.message, /없습니다/)
  run(g, 1)
  assert.equal(g.mode, 'won')
})
test('첫 충격과 발사 간격, 사거리 이탈', () => {
  const g = { ...make(), salvaged: true, scrap: 30, enemy: { x: 60, z: 220 } }
  openDeck(g)
  choose(g.editor, 'C2')
  apply(g)
  run(g, 239)
  assert.equal(g.hp, 100)
  assert.equal(g.armor, 180)
  run(g, 1)
  assert.equal(g.hp, 96)
  g.enemy.x = 160
  run(g, 240)
  assert.equal(g.hp, 96)
})
