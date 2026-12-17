import { fresh, type Game } from './state.ts'
import { returning, performanceOf, slot, summary } from './inventory.ts'
import { refresh } from './power.ts'
import { base, paths, type Route } from './port.ts'
import { mount } from './garage.ts'
import { C, distance } from './config.ts'

const snapshots = new WeakMap<Game, Game>()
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
  Object.assign(
    next,
    structuredClone({
      deck: g.deck,
      collected: g.collected,
      cargo: g.cargo,
      side: g.side,
      hp: g.hp,
      scrap: g.scrap + 15,
      circuits: g.circuits,
      mode: 'drive',
      p: base,
      enemy: { x: 0, z: -300 },
      armor: 180,
      salvaged: true,
    }),
  )
  next.cargo.panel = 'closed'
  next.cargo.pending = ''
  refresh(next, structuredClone(g.bus.settings))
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
    g.mode === 'won'
      ? '북부 승강장 도착　 /　다음 지역 · 북부 집수탑'
      : '방류로 코어가 파괴되었습니다.',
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
