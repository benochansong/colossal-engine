import { paths } from './port.ts'
import { C, distance, type Point } from './config.ts'
import { online } from './power.ts'
import { tell, type Game } from './state.ts'

import { available, recoverPart, specials, type Special } from './inventory.ts'
export type Site = Point & {
  id: string
  name: string
  scrap: number
  circuits: number
  radius: number
  small?: boolean
  reward?: Special
}
export const sites: Site[] = [
  {
    id: 'mill',
    name: '폐압연기',
    x: -65,
    z: 120,
    scrap: 25,
    circuits: 0,
    radius: 20,
  },
  {
    id: 'substation',
    name: '폐변전소',
    x: -115,
    z: 85,
    scrap: 20,
    circuits: 1,
    radius: 20,
  },
  ...[
    [-100, 45],
    [-63, 45],
    [-26, 65],
  ].map(([x, z], i) => ({
    id: 'pile' + i,
    name: '소형 잔해 ' + (i + 1),
    x,
    z,
    scrap: 5,
    circuits: 0,
    radius: 12,
    small: true,
  })),
]
const yard: Site = {
  ...C.yard,
  id: 'yard',
  name: '폐차장',
  scrap: C.scrap,
  circuits: 0,
  radius: C.yardRange,
}
export function nearest(
  g: Game,
  mode: 'auto' | 'manual' | 'guide',
): Site | undefined {
  if (g.north.active || g.training || g.practice || g.mode !== 'drive') return
  if (mode !== 'auto') {
    const w = available(g).find((w) =>
      mode === 'guide'
        ? w.id !== 'saw' && w.id !== 'keeper'
        : distance(g.p, w) <= w.radius,
    )
    if (w)
      return {
        ...w,
        name: w.name + ' · ' + specials[w.reward].name,
        scrap: 0,
        circuits: 0,
      }
    if (mode === 'manual' && !g.salvaged && distance(g.p, yard) <= yard.radius)
      return yard
  }
  if (g.port.active) {
    if (!g.port.route || g.port.merged || mode === 'auto') return
    const w = paths[g.port.route]
    if (
      !g.collected.includes(w.id) &&
      (mode === 'guide' || distance(g.p, w) <= 20)
    )
      return {
        ...w,
        name: '회수함 · 고철 ' + w.scrap + (w.circuits ? ' / 회로 1' : ''),
        radius: 20,
      }
    return
  }
  if (!g.salvaged) return
  return sites
    .filter(
      (p) =>
        !g.collected.includes('salt:' + p.id) &&
        (mode === 'guide' ||
          (mode === 'manual'
            ? distance(g.p, p) <= p.radius
            : p.small && distance(g.p, p) <= C.craneRange)),
    )
    .sort(
      (a, b) => distance(a, g.p) - distance(b, g.p) || a.id.localeCompare(b.id),
    )[0]
}
function collect(g: Game, p: Site, auto: boolean) {
  const id = g.port.active ? p.id : 'salt:' + p.id
  if (g.collected.includes(id)) return
  g.collected.push(id)

  g.scrap += p.scrap
  g.circuits += p.circuits
  g.foundCircuits += p.circuits
  if (auto) {
    g.auto += p.scrap
    g.haulFrom = { x: p.x, z: p.z }
    g.haul = C.haulTime
  } else g.manual += p.scrap
  if (p.id === g.craneTarget) {
    g.craneTarget = ''
    g.craneClock = 0
  }
  g.reward =
    (auto ? '자동 회수 · ' : '') +
    '고철 +' +
    p.scrap +
    (p.circuits ? ' · 회로 +' + p.circuits : '')
  g.rewardTime = 2
  g.cue = 'collect'
  if (p.id === 'yard') {
    g.salvaged = true
    g.reward +=
      '\n바로 출격하려면 B로 방어막 설치 · 추가 부품은 서쪽 폐공장 탐색'
    g.rewardTime = 6
  }
}
export function manual(g: Game) {
  const site = nearest(g, 'manual')
  if (site?.reward) recoverPart(g, site.id)
  else if (site) collect(g, site, false)
  else tell(g, '회수할 물자가 없습니다')
}
export function equipment(g: Game, dt: number) {
  if (g.mode !== 'drive' || g.practice) return
  g.haul = Math.max(0, g.haul - dt)
  const site = online(g, 'crane') ? nearest(g, 'auto') : undefined
  if (g.craneTarget !== site?.id) {
    g.craneClock = 0
    g.craneTarget = site?.id ?? ''
  }
  if (site && (g.craneClock += dt) >= C.craneTime - 1e-8) collect(g, site, true)
}
