import { levels } from './difficulty.ts'
import { fresh, type Game } from './state.ts'
import { C, distance, course } from './config.ts'
import { direction } from './deck.ts'
import { mount } from './garage.ts'
import { base, lift } from './port.ts'
import { refresh } from './power.ts'
import { rememberEntrance } from './expedition.ts'
import { report } from './finale.ts'
import { layout, type Plan } from './blueprints.ts'
import { returning } from './inventory.ts'
export const regions = ['소금 평원', '침몰 공업지대', '북부 집수탑']
export const points = {
  start: '출발 정비소',
  yard: '폐차장 준비 지점',
  port: '입구 정비소',
  north: '승강장 정비소',
  result: '통과 결산',
}
export const region = (g: Game) => (g.north.active ? 2 : g.port.active ? 1 : 0)
export function reason(g: Game) {
  if (g.training || g.practice || g.trial.next)
    return '연습 또는 주행 시험 중에는 저장할 수 없습니다'
  if (g.mode !== 'drive' && g.mode !== 'pause')
    return '운전 화면 또는 일시정지에서 저장하세요'
  if (g.engaged || g.port.route || g.departed)
    return '위험 구간 · 재개 위치는 마지막 정비 지점입니다'
  if (g.repair || g.manualId || g.droneId || g.emergencyId)
    return '정비 완료 후 저장 가능'
  if (region(g) && distance(g.p, base) > course.garage)
    return '정비소 25m 안에서 저장 가능'
  return ''
}
import { defaults as prefs } from './options.ts'
export { prefs }
export function profile() {
  return {
    settings: prefs(),
    unlocked: [] as number[],
    first: [] as string[],
    collector: false,
    plans: [] as Plan[],
    completed: [] as {
      runId: string
      report: string
      layout: Plan['layout']
    }[],
  }
}
export type Profile = ReturnType<typeof profile>
export function pack(g: Game) {
  const area = region(g),
    won = g.mode === 'won'
  const point: keyof typeof points = won
    ? 'result'
    : g.north.active
      ? 'north'
      : g.port.active
        ? 'port'
        : g.salvaged
          ? 'yard'
          : 'start'
  const { run, keys, items, scrap, circuits } = g.cargo
  const { route, meters, elapsed, evaded, first } = g.port
  return structuredClone({
    difficulty: g.difficulty,
    checkpointAt: Date.now(),
    runId: run,
    area,
    point,
    mode: won ? ('won' as const) : ('drive' as const),
    time: g.time,
    history: g.history,
    kind: g.kind,
    garden: g.garden,
    hp: g.hp,
    deck: g.deck,
    scrap: g.scrap,
    circuits: g.circuits,
    off: g.bus.settings.off,
    attack: g.bus.settings.attack,
    collected: g.collected,
    cargo: { keys, items, scrap, circuits },
    supply: [0, 15, 20][area],
    port: { route, meters, elapsed, evaded, first },
    north: { previous: g.north.previous, route: g.north.route },
    metrics: {
      manual: g.manual,
      auto: g.auto,
      foundCircuits: g.foundCircuits,
      crafted: g.crafted,
      restores: g.restores,
      cost: g.cost,
      repairs: g.repairs,
      broken: g.broken,
      moduleRepairs: g.moduleRepairs,
      dispatches: g.dispatches,
      emergencies: g.emergencies,
      blocks: g.blocks,
    },
  })
}
export type PointSave = ReturnType<typeof pack>
export type Run = { latest: PointSave; entry: PointSave }
export type Data = { profile: Profile; run: Run | null }
export const blank = (): Data => ({ profile: profile(), run: null })
export function restore(save: PointSave) {
  const s = structuredClone(save)
  const g = fresh()
  g.mode = s.mode
  g.difficulty = s.difficulty
  g.time = s.time
  g.hp = s.hp
  g.deck = s.deck
  g.side = direction(s.deck)
  g.history = s.history
  g.scrap = s.scrap
  g.circuits = s.circuits
  g.garden = s.garden
  g.collected = s.collected
  Object.assign(g, s.metrics)
  Object.assign(g.cargo, s.cargo, { run: s.runId })
  Object.assign(g.port, s.port, { active: s.area === 1 })
  Object.assign(g.north, s.north, { active: s.area === 2 })
  g.salvaged = s.point !== 'start'
  if (s.area) {
    g.p = { ...base }
    g.enemy = { x: 0, z: s.area === 1 ? -300 : 18 }
    g.armor = s.area === 1 ? 180 : 1
  } else if (g.salvaged) g.p = { x: 0, z: 128 }
  if (s.mode === 'won') {
    g.engaged = true
    g.armor = 0
    g.ai.phase = 'dead'
    if (s.area === 1) {
      g.port.closed = g.port.merged = g.port.cleared = true
      g.p = { ...lift }
    } else g.p = { x: 0, z: C.tower.z + 24 }
  }
  refresh(g, { off: s.off, attack: s.attack, outputs: {} })
  g.bus.tone = g.bus.notification = ''
  g.bus.revision = 0
  mount(g, s.kind)
  return g
}
export function resume(
  g: Game,
  r: Run,
  prepare: () => void,
  north: () => void,
) {
  const next = restore(r.latest),
    entry = restore(r.entry)
  if (next.port.active) prepare()
  if (next.north.active) north()
  Object.assign(g, next)
  rememberEntrance(g, entry)
}
export function award(data: Data, g: Game) {
  const a = region(g),
    id = g.cargo.run,
    p = data.profile
  if (
    g.training ||
    g.practice ||
    !g.hp ||
    g.trial.next ||
    data.run?.latest.runId !== id
  )
    return false
  if (a === 2) {
    if (
      !g.north.passed ||
      !g.north.open ||
      g.north.count !== 3 ||
      !['ending', 'won'].includes(g.mode)
    )
      return false
    if (p.completed.some((r) => r.runId === id)) return false
    p.collector = true
    p.completed.push({
      runId: id,
      report: report({
        ...g,
        north: {
          ...g.north,
          rewards: ['온실용 집수 장치', '온실 호송형 설계도'],
        },
      }),
      layout: layout(g.deck),
    })
    data.run = null
  } else {
    if (g.mode !== 'won' || !returning(g)) return false
    data.run.latest = pack(g)
  }
  if (!p.unlocked.includes(a)) {
    p.unlocked.push(a)
    p.first.push(id)
  }
  return true
}
export function describe(s: PointSave) {
  return (
    regions[s.area] +
    ' · ' +
    points[s.point] +
    '\n' +
    levels[s.difficulty].name +
    ' · 코어 ' +
    Math.ceil(s.hp) +
    '　' +
    { track: '무한궤도', wheel: '8륜', leg: '6족' }[s.kind] +
    '　고철 ' +
    s.scrap +
    '　누적 ' +
    Math.floor(s.time + s.history.reduce((v, r) => v + r.time, 0)) +
    '초'
  )
}
