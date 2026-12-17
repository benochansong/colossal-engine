import { C, clamp } from './config.ts'
import { parts, type Item } from './deck.ts'
import { online, endFault, refresh, manage } from './power.ts'
import { tell, fighting, type Game } from './state.ts'
export const selected = (g: Game) => g.deck.find((p) => p.cell === g.selected)
export const find = (g: Game, id: string) => g.deck.find((p) => p.id === id)
export function condition(g: Game, p: Item) {
  if (p.kind === 'core') return '코어'
  if (!p.hp) return '파손'
  if (p.kind === 'generator')
    return '출력 ' + g.bus.grid.generators.find((i) => i.id === p.id)?.output
  return g.bus.grid.consumers.find((i) => i.id === p.id)?.status ?? ''
}
export function change(g: Game, p: Item, value: number) {
  if (p.kind === 'core') return
  const before = p.hp
  p.hp = clamp(value, 0, C.moduleHP)
  if (before === p.hp) return
  if (before > 0 && !p.hp && !g.practice) g.broken++
  if (p.hp < before) {
    g.blink = p.id
    g.blinkUntil = (g.practice ? performance.now() / 1000 : g.time) + 0.5
  }
  refresh(g, g.bus.settings)
  if (p.hp > before && !g.practice)
    tell(
      g,
      p.cell +
        ' ' +
        parts[p.kind].name +
        ' ' +
        p.hp +
        '/' +
        C.moduleHP +
        ' · ' +
        condition(g, p) +
        (p.kind === 'generator' && p.hp === C.critical
          ? ' · 추가 수리로 정상 출력'
          : ''),
      'restore',
    )
}
export function experiment(g: Game, op: 'damage' | 'break' | 'fix' | 'reset') {
  if (!g.practice || g.mode !== 'preview') return
  if (op === 'reset') {
    manage(g, 'reset')
    return
  }
  const p = selected(g)
  if (p && p.kind !== 'core')
    change(
      g,
      p,
      op === 'break'
        ? 0
        : p.hp + (op === 'damage' ? -C.moduleHit : C.moduleHeal),
    )
}
function cancelDrone(g: Game) {
  g.droneId = ''
  g.droneClock = 0
  g.automatic = false
}
export function stopService(g: Game) {
  g.repair = 0
  g.manualId = ''
  g.emergencyId = ''
  g.emergencyClock = 0
  g.service = false
  g.bus.panel = false
  cancelDrone(g)
}
export function request(g: Game, drone = false) {
  if (g.mode !== 'drive' || g.practice) return
  const p = selected(g)
  if (!p) return tell(g, '빈칸입니다')
  if (!g.engaged && !g.port.active && !g.north.active)
    return tell(g, '교전 시작 후 수리 가능')
  if (drone && (p.kind === 'core' || p.kind === 'drone'))
    return tell(g, '코어와 드론은 수동 수리만 가능합니다')
  if (!drone && g.manualId) return tell(g, '수동 수리 진행 중')
  if (drone && !online(g, 'drone'))
    return tell(g, '정비 드론이 가동 중이 아닙니다')
  if (drone && g.droneId) return tell(g, '드론 작업 진행 중')
  if (p.id === g.manualId || p.id === g.droneId)
    return tell(g, '이미 정비 중인 부품입니다')
  if (p.kind === 'core' ? g.hp >= C.hp : p.hp >= C.moduleHP)
    return tell(g, '내구도가 최대입니다')
  if (g.scrap < (drone ? C.droneCost : C.repairCost))
    return tell(g, '수리용 고철 부족')
  if (drone) {
    g.droneId = p.id
    g.flightCell = p.cell
    g.automatic = false
    g.droneClock = 0
  } else {
    g.cost += C.repairCost
    g.scrap -= C.repairCost
    g.manualId = p.id
    g.repair = C.duration
    if (p.kind === 'core') g.repairs++
    if (g.droneId && g.scrap < C.droneCost) {
      cancelDrone(g)
      tell(g, '수동 수리에 고철 사용')
    }
  }
}
function manualTick(g: Game, dt: number) {
  const p = find(g, g.manualId)
  if (!p) return
  const t = Math.min(dt, g.repair)
  if (p.kind === 'core') g.hp = Math.min(C.hp, g.hp + (C.heal * t) / C.duration)
  g.repair -= t
  if (g.repair <= 1e-8) {
    if (p.kind !== 'core') {
      change(g, p, p.hp + C.moduleHeal)
      g.moduleRepairs++
    }
    g.manualId = ''
    g.repair = 0
    g.selected = 'B2'
  }
}
export function canAuto(g: Game) {
  const p = find(g, 'base-generator')
  return (
    !!p &&
    p.hp > C.critical &&
    g.bus.reduced > 0 &&
    fighting(g) &&
    g.manualId !== p.id &&
    online(g, 'drone')
  )
}
function droneTick(g: Game, dt: number, wasReduced: boolean) {
  if (!g.droneId && canAuto(g) && g.scrap >= C.droneCost) {
    g.automatic = true
    g.droneId = 'base-generator'
    g.flightCell = 'B3'
    g.droneClock = 0
  }
  const p = find(g, g.droneId)
  if (
    !p ||
    g.scrap < C.droneCost ||
    !online(g, 'drone') ||
    p.id === g.manualId ||
    (g.automatic ? !canAuto(g) : p.hp >= C.moduleHP)
  ) {
    cancelDrone(g)
    return
  }
  if (g.automatic && !wasReduced) return
  g.droneClock += dt
  if (g.droneClock < C.droneTime - 1e-8) return
  const auto = g.automatic
  cancelDrone(g)
  g.cost += C.droneCost
  g.scrap -= C.droneCost
  if (auto) {
    endFault(g)
    g.restores++
    g.reward = '자동 정비 완료 · 고철 −' + C.droneCost
    g.rewardTime = 2
  } else {
    change(g, p, p.hp + C.moduleHeal)
    g.dispatches++
  }
}
function emergencyTick(g: Game, dt: number) {
  const gens = g.deck.filter((p) => p.kind === 'generator')
  const guns = g.deck.filter((p) => p.kind === 'turret')
  const p =
    fighting(g) && g.hp > 0 && g.scrap < C.repairCost
      ? gens.every((i) => !i.hp)
        ? find(g, 'base-generator')
        : guns.length === 1 && !guns[0].hp
          ? guns[0]
          : undefined
      : undefined
  const id = p && p.id !== g.manualId && p.id !== g.droneId ? p.id : ''
  if (g.emergencyId !== id) {
    g.emergencyId = id
    g.emergencyClock = 0
  }
  if (!id || !p) return
  g.emergencyClock += dt
  if (g.emergencyClock >= C.emergencyTime - 1e-8) {
    change(g, p, 1)
    g.emergencies++
    g.emergencyId = ''
    g.emergencyClock = 0
  }
}
export function serviceTick(g: Game, dt: number, wasReduced: boolean) {
  if (g.mode !== 'drive' || g.practice) return
  manualTick(g, dt)
  droneTick(g, dt, wasReduced)
  emergencyTick(g, dt)
  g.flight = clamp(g.flight + (g.droneId ? 1 : -1) * dt * 1.8, 0, 1)
  for (const p of g.deck) if (p.kind === 'core') p.hp = g.hp
}
