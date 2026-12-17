import test from 'node:test'
import assert from 'node:assert/strict'
import { duel } from '../src/training.ts'
import { fresh } from '../src/state.ts'
import { strike, release } from '../src/combat.ts'
import { hazard } from '../src/finale.ts'
import { damage, absorbed } from '../src/difficulty.ts'
import { guidance } from '../src/guidance.ts'
import { validate } from '../src/validation.ts'
import { blank, restore, pack } from '../src/checkpoint.ts'
import { tick, action } from '../src/mission.ts'
import { fixedClock } from '../src/motion.ts'
import { replay } from './replay.mjs'
for (const [difficulty, fail, block, flow, storm] of [
  ['explore', 12, 3, 9, 8],
  ['standard', 16, 4, 12, 10],
  ['challenge', 20, 5, 15, 13],
]) {
  test(difficulty + ' 코어 배율, 실제 흡수, 중복 방지와 모듈 독립', () => {
    const g = duel('saw', 'track', 1)
    g.difficulty = difficulty
    assert.equal(damage(g, 0), 0)
    assert.equal(absorbed(g), fail - block)
    strike(g, 1)
    strike(g, 1)
    assert.equal(g.hp, 100 - fail)
    assert.equal(g.deck[0].hp, 40)
    g.yaw = -Math.PI / 2
    strike(g, 2)
    assert.equal(g.hp, 100 - fail - block)
    assert.match(g.message, new RegExp(fail - block + ' 흡수'))
    g.enemy.x += 100
    strike(g, 3)
    assert.equal(g.hp, 100 - fail - block)
    g.port.active = true
    g.ai.phase = 'warn'
    g.port.band = g.p.x
    release(g, 4)
    release(g, 4)
    assert.equal(g.hp, 100 - fail - block - flow)
    Object.assign(g.north, { active: true, inside: true, phase: 3 })
    hazard(g, 5)
    hazard(g, 5)
    assert.equal(g.hp, 100 - fail - block - flow - storm)
  })
  test(difficulty + ' 저장과 구버전 복원', () => {
    const g = fresh()
    g.difficulty = difficulty
    const f = {
      schemaVersion: 1,
      savedAt: 1,
      revision: 1,
      ...blank(),
      run: { latest: pack(g), entry: pack(g) },
    }
    assert.equal(restore(validate(f).run.latest).difficulty, difficulty)
    f.run.entry.difficulty = 'impossible'
    assert.throws(() => validate(f))
    delete f.run.latest.difficulty
    delete f.run.entry.difficulty
    delete f.profile.settings.help
    assert.equal(restore(validate(f).run.latest).difficulty, 'standard')
  })
}
test('6초와 12초 안내 및 회수 시 해제', () => {
  const g = fresh(),
    help = guidance(g)
  g.mode = 'drive'
  g.p = { x: 0, z: 120 }
  help.sample(6)
  assert.match(help.hint(), /E로/)
  action(g, 'KeyE')
  help.sample(1)
  assert.equal(help.hint(), '')
  help.sample(11)
  assert.match(help.hint(), /변경 적용/)
})
test('30/60/120fps 표준 연속 원정 이동과 피해·점유·전리품·완료 일치', () => {
  const results = [30, 60, 120].map((fps) => replay(fresh(), fps))
  assert.deepEqual(results[0], results[1])
  assert.deepEqual(results[1], results[2])
  console.log(results[0])
  assert.equal(results[0][2][0], 'ending')
  assert.deepEqual(results[0][2].slice(-2), [2, 1])
})
test('종지기 정지 유지와 피해도 렌더 속도에 독립', () => {
  const rows = [30, 60, 120].map((fps) => {
    const g = duel('bell', 'leg', 1),
      clock = fixedClock(() => tick(g, new Set(['Space']), 1 / 60))
    for (let i = 0; i < 11 * fps; i++) clock.advance(1 / fps)
    return [g.hp, g.ai.success, g.ai.fail]
  })
  assert.ok(rows[0][1] > 0)
  assert.deepEqual(rows[0], rows[1])
  assert.deepEqual(rows[1], rows[2])
})

test('연속 방향 실패와 전원 원인별 도움, 방어면 복구 후 즉시 숨김', () => {
  const g = duel('saw', 'track', 1)
  g.training = false
  g.ready = 0
  g.time = 1
  const coach = guidance(g)
  for (let i = 1; i <= 2; i++) {
    strike(g, ++g.waveSeq)
    coach.sample(0.01)
  }
  assert.match(coach.hint(), /A ↶/)
  const s = g.bus.grid.consumers.find((c) => c.kind === 'shield')
  for (const [status, key] of [
    ['수동 꺼짐', 'P'],
    ['전력 대기', 'Q'],
    ['파손', 'H'],
  ]) {
    s.status = status
    assert.ok(coach.hint().includes(key))
  }
  s.status = '가동'
  g.yaw = -Math.PI / 2
  assert.equal(coach.hint(), '')
  strike(g, ++g.waveSeq)
  coach.sample(0.01)
  g.enemy.x += 110
  strike(g, ++g.waveSeq)
  coach.sample(0.01)
  assert.equal(coach.rate(), 1 / 3)
})
