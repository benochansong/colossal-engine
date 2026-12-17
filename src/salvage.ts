import { C, distance, type Point } from './config.ts'
import { endFault, online } from './power.ts'
import { tell, type Game } from './state.ts'

export type Site = Point & {
  id: string
  name: string
  scrap: number
  circuits: number
  radius: number
  small?: boolean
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
  if (g.practice || g.mode !== 'drive') return
  if (mode === 'manual') {
    if (!g.salvaged && distance(g.p, yard) <= yard.radius) return yard
    if (!g.armor && !g.drive && distance(g.p, g.enemy) <= C.lootRange)
      return {
        ...g.enemy,
        id: 'drive',
        name: '보조 구동기',
        radius: C.lootRange,
        scrap: 0,
        circuits: 0,
      }
  }
  if (!g.salvaged) return
  return sites
    .filter(
      (p) =>
        !g.collected.includes(p.id) &&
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
  if (g.collected.includes(p.id)) return
  g.collected.push(p.id)
  if (p.id === 'drive') {
    g.drive = true
    tell(g, '보조 구동기 장착 · 최고 속도 13 m/s', 'collect')
    return
  }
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
  if (site) collect(g, site, false)
  else tell(g, '회수할 물자가 없습니다')
}
export function equipment(g: Game, dt: number, wasReduced: boolean) {
  if (g.mode !== 'drive' || g.practice) return
  g.haul = Math.max(0, g.haul - dt)
  const site = online(g, 'crane') ? nearest(g, 'auto') : undefined
  if (g.craneTarget !== site?.id) {
    g.craneClock = 0
    g.craneTarget = site?.id ?? ''
  }
  if (site && (g.craneClock += dt) >= C.craneTime - 1e-8) collect(g, site, true)
  // Run after combat so defeat, a destroyed enemy or natural recovery wins ties.
  const maintaining =
    g.bus.reduced > 0 &&
    g.armor > 0 &&
    online(g, 'drone') &&
    g.bus.grid.generators.some(
      (p) => p.id === 'base-generator' && p.output === C.reduced,
    )
  g.flight = Math.max(
    0,
    Math.min(1, g.flight + (maintaining ? 1 : -1) * dt * 1.8),
  )
  if (!maintaining || !wasReduced) {
    g.droneClock = 0
    return
  }
  g.droneClock = Math.min(C.droneTime, g.droneClock + dt)
  if (g.droneClock >= C.droneTime - 1e-8 && g.scrap >= C.droneCost) {
    g.scrap -= C.droneCost
    g.restores++
    g.droneClock = 0
    endFault(g)
    g.reward = '자동 정비 완료 · 고철 −' + C.droneCost
    g.rewardTime = 2
  }
}
