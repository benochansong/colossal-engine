import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fresh, power } from '../src/state.ts'
import { apply, cancel, close, openDeck, editorKey } from '../src/assembly.ts'
import { action, tick, target } from '../src/mission.ts'
import {
  choose,
  clear,
  move,
  remove,
  undo,
  evaluate,
  totals,
  proposal,
} from '../src/deck.ts'
import { C } from '../src/config.ts'
function start(practice = false) {
  const g = {
    ...fresh(),
    practice,
    mode: practice ? 'preview' : 'drive',
    salvaged: !practice,
    scrap: practice ? 90 : 30,
  }
  openDeck(g)
  return g
}
function add(e, kind, cell) {
  clear(e)
  e.op = { kind }
  choose(e, cell)
}
function relocate(e, from, to) {
  clear(e)
  choose(e, from)
  move(e)
  choose(e, to)
}
function sell(e, cell) {
  clear(e)
  choose(e, cell)
  remove(e)
}
function unchanged(e, operation) {
  const before = structuredClone([e.draft, e.history])
  operation()
  assert.deepEqual([e.draft, e.history], before)
  assert.ok(e.message)
}
test('좌현 설치 → 우현 이동 → 단일 적용', () => {
  const g = start(),
    e = g.editor
  choose(e, 'A2')
  relocate(e, 'A2', 'C2')
  assert.equal(g.scrap, 30)
  assert.equal(g.deck.length, 3)
  assert.equal(g.side, 0)
  apply(g)
  apply(g)
  assert.deepEqual(
    [g.side, g.scrap, g.deck.length, power(g), totals(g.deck).supply],
    [1, 10, 4, 6, 6],
  )
})
test('철거 되돌리기 취소, 환급, 목표 복귀와 재설치', () => {
  const g = start()
  choose(g.editor, 'A2')
  apply(g)
  const original = structuredClone(g.deck)
  openDeck(g)
  sell(g.editor, 'A2')
  undo(g.editor)
  cancel(g)
  assert.deepEqual(g.deck, original)
  assert.equal(g.scrap, 10)
  openDeck(g)
  sell(g.editor, 'A2')
  apply(g)
  assert.deepEqual(
    [g.scrap, power(g), g.side, target(g)[1]],
    [30, 3, 0, '방어막 설치'],
  )
  openDeck(g)
  choose(g.editor, 'C2')
  apply(g)
  assert.equal(g.scrap, 10)
})
test('설치와 철거 20회, 연속 적용과 신규 구매 취소', () => {
  const g = start()
  for (let i = 0; i < 20; i++) {
    openDeck(g)
    choose(g.editor, 'A2')
    apply(g)
    apply(g)
    assert.equal(g.scrap, 10)
    openDeck(g)
    sell(g.editor, 'A2')
    apply(g)
    apply(g)
    assert.equal(g.scrap, 30)
  }
  openDeck(g)
  choose(g.editor, 'C2')
  sell(g.editor, 'C2')
  assert.equal(evaluate(g.editor).scrap, 30)
  undo(g.editor)
  undo(g.editor)
  undo(g.editor)
  assert.equal(g.editor.draft.length, 3)
})
test('전력 초과 차단, 공급원 이동 원자성, 유료 부품 구매가 보존', () => {
  const g = start(true),
    e = g.editor
  add(e, 'shield', 'A2')
  assert.equal(evaluate(e).scrap, 70)
  unchanged(e, () => add(e, 'turret', 'C1'))
  assert.equal(e.message, '전력 3 부족')
  add(e, 'generator', 'A3')
  add(e, 'turret', 'C1')
  const { scrap, use, supply } = evaluate(e)
  assert.deepEqual([scrap, use, supply], [25, 9, 12])
  unchanged(e, () => sell(e, 'A3'))
  assert.equal(e.message, '전력 3 부족')
  const id = e.draft.find((p) => p.cell === 'A3').id
  relocate(e, 'A3', 'C3')
  assert.equal(evaluate(e).scrap, 25)
  assert.equal(e.draft.find((p) => p.cell === 'C3').id, id)
  relocate(e, 'B1', 'A1')
  relocate(e, 'B3', 'C2')
  apply(g)
  assert.equal(g.scrap, 25)
  assert.equal(g.mode, 'preview')
  openDeck(g)
  sell(g.editor, 'C1')
  apply(g)
  assert.equal(g.scrap, 45)
})
test('고철 0, 공급 여유에도 구매 차단', () => {
  const e = start(true).editor
  for (const [k, c] of [
    ['generator', 'A1'],
    ['turret', 'A3'],
    ['generator', 'C1'],
    ['turret', 'C3'],
  ])
    add(e, k, c)
  assert.equal(evaluate(e).scrap, 0)
  assert.equal(evaluate(e).supply, 18)
  unchanged(e, () => add(e, 'shield', 'C2'))
  assert.equal(e.message, '고철 20 부족')
})
test('기본 부품, 좌표, 소유권, 중복과 덮어쓰기 검증', () => {
  for (const free of [true, false]) {
    const g = start(free),
      e = g.editor
    for (const c of ['B1', 'B2', 'B3']) unchanged(e, () => sell(e, c))
    unchanged(e, () => add(e, 'shield', 'A3'))
    unchanged(e, () => add(e, 'shield', 'B2'))
    unchanged(e, () => add(e, 'turret', 'D1'))
    unchanged(e, () => add(e, 'generator', 'A0'))
    if (!free) unchanged(e, () => add(e, 'turret', 'C1'))
    add(e, 'shield', 'A2')
    unchanged(e, () => add(e, 'shield', 'C2'))
    unchanged(e, () => relocate(e, 'A2', 'B3'))
    const copy = structuredClone(e.draft)
    copy[3].paid = 0
    assert.ok(evaluate(e, copy).reason)
    g.scrap--
    apply(g)
    assert.equal(g.deck.length, 3)
  }
})
test('미리보기·취소는 교전 금지, 적용 후 첫 틱에서만 시작', () => {
  const g = start()
  g.enemy = { x: 50, z: 220 }
  proposal(g.editor, 'A2')
  choose(g.editor, 'A2')
  tick(g, new Set(), C.step)
  assert.equal(g.engaged, false)
  cancel(g)
  assert.equal(g.editor.dialog, 'discard')
  close(g)
  tick(g, new Set(), C.step)
  assert.equal(g.engaged, false)
  openDeck(g)
  choose(g.editor, 'C2')
  apply(g)
  tick(g, new Set(), C.step)
  assert.ok(g.engaged)
  const wave = g.wave
  action(g, 'KeyB')
  tick(g, new Set(), C.step)
  assert.equal(g.mode, 'drive')
  assert.ok(g.wave < wave)
})
test('자유 설계와 새 출격 초기 상태 격리, Esc 선택 해제 우선', () => {
  const g = start(true)
  add(g.editor, 'shield', 'A2')
  g.editor.op = { kind: 'turret' }
  editorKey(g, 'Escape')
  assert.equal(g.editor.dialog, undefined)
  editorKey(g, 'Escape')
  assert.equal(g.editor.dialog, 'discard')
  editorKey(g, 'Escape')
  apply(g)
  tick(g, new Set(['KeyW']), C.step)
  assert.equal(g.time, 0)
  for (const mode of ['title', 'lost']) {
    g.mode = mode
    Object.assign(g, fresh())
    assert.deepEqual(
      [g.deck.length, g.side, g.scrap, power(g), totals(g.deck).supply],
      [3, 0, 0, 3, 6],
    )
  }
})
