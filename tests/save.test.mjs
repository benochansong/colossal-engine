import test from 'node:test'
import assert from 'node:assert/strict'
import { fresh } from '../src/state.ts'
import { C, wrecks } from '../src/config.ts'
import { manual } from '../src/salvage.ts'
import { openDeck, apply } from '../src/assembly.ts'
import { loadPlan, templates, validLayout } from '../src/blueprints.ts'
import { undo } from '../src/deck.ts'
import {
  recoverPart,
  slot,
  toggleCargo,
  recycle,
  askRecycle,
  performanceOf,
} from '../src/inventory.ts'
import { change, request, serviceTick } from '../src/service.ts'
import { enter, retryPort, ascend, retryNorth } from '../src/expedition.ts'
import { lift } from '../src/port.ts'
import { refresh } from '../src/power.ts'
import {
  pack,
  resume,
  blank,
  award,
  reason,
  restore,
} from '../src/checkpoint.ts'
import { validate } from '../src/validation.ts'
function entry(g) {
  return { entry: pack(g), latest: pack(g) }
}
const read = (v) => validate(JSON.parse(JSON.stringify(v)))
function salt() {
  const g = fresh()
  g.mode = 'drive'
  const v = {
    ...blank(),
    schemaVersion: 1,
    revision: 1,
    savedAt: 1,
    run: entry(g),
  }
  g.p = { ...C.yard }
  manual(g)
  openDeck(g)
  loadPlan(g.editor, templates[0].layout)
  apply(g)
  v.run.latest = pack(g)
  return { g, v }
}
function win(g, v) {
  g.engaged = true
  g.armor = 0
  g.p = { ...g.enemy }
  if (!g.port.active) {
    assert.ok(recoverPart(g, 'saw'))
    for (const w of wrecks) {
      g.p = { ...w }
      assert.ok(recoverPart(g, w.id))
    }
    g.p = { ...C.tower }
  } else {
    g.port.route = 'bridge'
    g.port.merged = true
    assert.ok(recoverPart(g, 'keeper'))
    g.p = { ...lift }
  }
  g.mode = 'won'
  assert.ok(award(v, g))
  const saved = read(v)
  resume(
    g,
    saved.run,
    () => {},
    () => {},
  )
  assert.equal(g.mode, 'won')
}
test('폐차장 중복 회수 방지와 안전 지점 검증', () => {
  const { v } = salt()
  const g = restore(read(v).run.latest)
  manual(g)
  assert.deepEqual(
    [g.scrap, g.side, g.bus.grid.used, g.bus.grid.supply],
    [10, -1, 6, 6],
  )
  for (const corrupt of [
    (s) => (s.deck[2].id = s.deck[1].id),
    (s) => (s.deck[3].cell = 'B2'),
    (s) => (s.point = 'north'),
    (s) => (s.hp = 0),
    (s) => (s.deck[3].paid = 0),
    (s) => (s.attack = 1),
    (s) => (s.meta = {}),
    (s) => (s.collected = []),
  ]) {
    const copy = structuredClone(v)
    corrupt(copy.run.latest)
    assert.throws(() => read(copy))
  }
  assert.throws(() => read({ ...v, schemaVersion: 2 }))
  for (const key of ['training', 'practice', 'engaged'])
    assert.ok(reason({ ...g, [key]: true }))
})
test('두 정비소 입구와 정비 결과 분리, 보급·장비·결산 복원', () => {
  const { g, v } = salt()
  change(g, g.deck[2], 10)
  refresh(g, { off: ['base-turret'], attack: true, outputs: {} })
  win(g, v)
  assert.ok(enter(g, '첫 결산'))
  for (const north of [false, true]) {
    v.run = entry(g)
    assert.equal(g.scrap, 25)
    const initial = g.deck[2].hp
    g.selected = 'B3'
    request(g)
    assert.ok(reason(g))
    serviceTick(g, 3, false)
    assert.ok(!reason(g))
    v.run.latest = pack(g)
    for (let i = 0; i < 2; i++) {
      resume(
        g,
        read(v).run,
        () => {},
        () => {},
      )
      assert.equal(g.scrap, 20)
      assert.ok(g.deck[2].hp > initial)
      g.hp = 0
      g.mode = 'lost'
      g.north.count = 2
      assert.ok(north ? retryNorth(g) : retryPort(g))
      assert.deepEqual([g.scrap, g.deck[2].hp, g.north.count], [25, initial, 0])
    }
    if (!north) {
      for (const cell of ['B3', 'B3', 'B1', 'B1']) {
        const item = g.deck.find((q) => q.cell === cell)
        if (item.hp === 60) change(g, item, 1)
        g.selected = cell
        request(g)
        serviceTick(g, 3, false)
      }
      assert.equal(g.scrap, 5)
      change(g, g.deck[2], 10)
      win(g, v)
      assert.ok(ascend(g))
    }
  }
  toggleCargo(g)
  const id = g.cargo.items[1].id
  askRecycle(g, id)
  assert.ok(recycle(g, id))
  v.run.latest = pack(g)
  const g2 = restore(read(v).run.latest)
  assert.deepEqual(g2.cargo.items, g.cargo.items)
  assert.equal(g2.cargo.items.at(-1).state, '보관')
  assert.equal(slot(g2).kind, 'boost')
  assert.equal(performanceOf(g2.kind, slot(g2).kind).speed, 13)
  assert.deepEqual(g2.bus.grid, g.bus.grid)
  assert.equal(g2.bus.settings.attack, true)
  for (const bad of [
    (s) => (s.items[0].state = '분해'),
    (s) => (s.items[1].id = s.items[0].id),
    (s) => (s.items[2].state = '장착'),
    (s) => s.items.pop(),
  ]) {
    const copy = structuredClone(v)
    bad(copy.run.latest.cargo)
    assert.throws(() => read(copy))
  }
  Object.assign(g.north, { passed: true, count: 3, open: true })
  g.mode = 'ending'
  assert.ok(award(v, g))
  g.mode = 'won'
  assert.ok(!award(v, g))
  assert.equal(read(v).profile.completed.length, 1)
  assert.equal(v.run, null)
})
test('도안 재사용과 실행 취소, 재료 부족, 중복 적용 방지', () => {
  const d = templates[2].layout
  assert.ok(!validLayout([...d, { kind: 'turret', cell: 'A1' }]))
  for (const [scrap, circuits] of [
    [84, 1],
    [90, 0],
    [90, 1],
  ]) {
    const g = fresh()
    Object.assign(g, { mode: 'drive', salvaged: true, scrap, circuits })
    openDeck(g)
    assert.ok(loadPlan(g.editor, d))
    undo(g.editor)
    assert.deepEqual(g.editor.draft, g.deck)
    loadPlan(g.editor, d)
    apply(g)
    if (scrap < 85 || !circuits) {
      assert.equal(g.deck.length, 3)
      assert.equal(g.scrap, scrap)
      continue
    }
    assert.deepEqual(
      [g.scrap, g.circuits, g.bus.grid.used, g.bus.grid.supply],
      [5, 0, 9, 12],
    )
    const item = g.deck.find((i) => i.kind === 'shield')
    item.hp = 7
    openDeck(g)
    loadPlan(g.editor, d)
    apply(g)
    assert.equal(g.scrap, 5)
    loadPlan(
      g.editor,
      d.map((a) => (a.kind === 'shield' ? { ...a, cell: 'C2' } : a)),
    )
    apply(g)
    assert.equal(g.deck.find((i) => i.id === item.id).hp, 7)
    assert.equal(g.scrap, 5)
    assert.equal(g.side, 1)
  }
})
