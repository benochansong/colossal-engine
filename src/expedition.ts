import { fresh, type Game } from './state.ts'
import { returning, performanceOf, slot, summary } from './inventory.ts'
import { refresh } from './power.ts'
import { lift, base, paths, type Route } from './port.ts'
import { mount } from './garage.ts'
import { C, distance } from './config.ts'

function record(g: Game) {
  return { time: g.time, hp: g.hp, cost: g.cost, blocks: g.blocks }
}
const snapshots = new WeakMap<Game, Game>()
export function rememberEntrance(g: Game, entry: Game) {
  snapshots.set(g, structuredClone(entry))
}
export function entrance(g: Game) {
  return snapshots.get(g)
}
export function enter(g: Game, first: string, prepare = () => {}) {
  if (
    g.mode !== 'won' ||
    g.port.active ||
    !returning(g) ||
    distance(g.p, C.tower) > C.finish
  )
    return false
  const next = fresh()
  next.port.active = true
  next.port.first = first
  return transfer(g, next, prepare)
}
function transfer(g: Game, next: Game, prepare: () => void) {
  const north = next.north.active
  Object.assign(
    next,
    structuredClone({
      difficulty: g.difficulty,
      garden: g.garden,
      history: [...g.history, record(g)],
      deck: g.deck,
      collected: g.collected,
      cargo: g.cargo,
      side: g.side,
      hp: g.hp,
      scrap: g.scrap + (north ? 20 : 15),
      circuits: g.circuits,
      mode: 'drive',
      p: base,
      enemy: { x: 0, z: north ? 18 : -300 },
      armor: north ? 1 : 180,
      salvaged: true,
    }),
  )
  next.cargo.panel = 'closed'
  next.cargo.pending = ''
  refresh(next, structuredClone(g.bus.settings))
  next.bus.tone = next.bus.notification = ''
  mount(next, g.kind)
  prepare()
  snapshots.set(g, structuredClone(next))
  Object.assign(g, next)
  return true
}
export function retryPort(g: Game) {
  const next = snapshots.get(g)
  if (
    !next ||
    !g.port.active ||
    next.cargo.run !== g.cargo.run ||
    !['won', 'lost'].includes(g.mode)
  )
    return false
  Object.assign(g, structuredClone(next))
  return true
}
export function estimate(g: Game, key: Route) {
  const d = performanceOf(g.kind, slot(g)?.kind),
    p = paths[key]
  return (
    (p.length - p.slow + p.slow / (key === 'bridge' ? d.rough : d.water)) /
    d.speed
  )
}
export function results(g: Game) {
  const h = g.port,
    p = h.route && paths[h.route]
  return [
    g.mode === 'won' ? '북부 승강장 도착' : '방류로 코어가 파괴되었습니다.',
    (p ? p.name : '미선택') +
      '　' +
      h.meters.toFixed(1) +
      'm · ' +
      h.elapsed.toFixed(2) +
      '초',
    '입구 보급 +15　 /　상자 ' +
      (p && g.collected.includes(p.id)
        ? '고철 +' + p.scrap + ' · 회로 +' + p.circuits
        : '미회수'),
    '방류 회피 ' + h.evaded + '회　 /　지역 경과 ' + g.time.toFixed(1) + '초',
    '잔여 고철 ' + g.scrap + ' · 회로 ' + g.circuits,
    summary(g),
  ].join('\n')
}

export function ascend(g: Game, prepare = () => {}) {
  if (
    g.mode !== 'won' ||
    !g.port.active ||
    !g.port.merged ||
    !g.hp ||
    !returning(g) ||
    distance(g.p, lift) > 25
  )
    return false
  const next = fresh()
  next.north.active = true
  next.north.previous = g.port.first + '\n' + results(g)
  next.north.route = g.port.route ? paths[g.port.route].name : ''
  return transfer(g, next, prepare)
}
export function retryNorth(g: Game) {
  const saved = snapshots.get(g)
  if (
    !saved?.north.active ||
    !g.north.active ||
    g.mode !== 'lost' ||
    saved.cargo.run !== g.cargo.run
  )
    return false
  Object.assign(g, structuredClone(saved))
  return true
}
