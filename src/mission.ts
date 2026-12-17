import { finalTick, finish } from './finale.ts'
import { northTarget } from './ring.ts'
import { destination, lift } from './port.ts'
import { openGarage, closeGarage } from './garage.ts'
import { manual, equipment } from './salvage.ts'
import { manage } from './power.ts'
import { drive } from './motion.ts'
import { C, distance, type Point } from './config.ts'
import { fighting, tell, type Game } from './state.ts'
import { request, serviceTick, stopService } from './service.ts'
import { combat } from './combat.ts'
import { close, openDeck, editorKey } from './assembly.ts'
import { returning, toggleCargo, closeCargo } from './inventory.ts'
export function target(g: Game): [Point, string, number] {
  if (g.north.active) return northTarget(g)
  if (g.port.active) return destination(g)
  if (g.training) return [g.enemy, '모의 교전', C.shotRange]
  if (!g.salvaged) return [C.yard, '폐차장 · 고철 회수', C.yardRange]
  if (!g.side) return [g.p, '방어막 설치', 0]
  if (returning(g)) return [C.tower, '집수탑으로 귀환', C.finish]
  if (!g.armor) return [g.enemy, '보조 구동기 회수', C.lootRange]
  return [
    g.enemy,
    fighting(g) ? '톱니 무력화' : '톱니에 접근',
    g.engaged ? C.shotRange : C.engage,
  ]
}
export function action(g: Game, key: string) {
  if (g.mode === 'ending') {
    if (key === 'Enter') finish(g)
    return
  }
  if (g.north.active && key === 'KeyE') return
  if (g.north.active && key === 'KeyB' && g.mode === 'drive')
    return tell(g, '최종전 중 갑판 조립 잠김')
  if (g.cargo.panel !== 'closed') {
    if (key === 'Escape' && g.cargo.pending) {
      g.cargo.pending = ''
      return
    }
    if (key === 'Escape' || key === 'KeyI') return closeCargo(g)
    if (g.cargo.panel === 'read' && key === 'KeyE') manual(g)
    return
  }
  if (key === 'KeyI') return toggleCargo(g)
  if (g.training && g.mode === 'drive') {
    if (g.ready && key !== 'Escape') return
    if (key === 'KeyG' || key === 'KeyB')
      return tell(g, '상대 선택 화면에서 장비를 변경하세요')
    if (key === 'KeyE') return
  }
  if (g.mode === 'garage') {
    if (key === 'Escape') closeGarage(g)
    return
  }
  if (key === 'KeyG') return openGarage(g)
  if (g.mode === 'build') return editorKey(g, key)
  if (g.mode === 'drive' || g.mode === 'preview') {
    if (key === 'KeyH') {
      g.service = !g.service
      g.bus.panel = false
      return
    }
    if (key === 'Escape' && g.service) {
      g.service = false
      return
    }
    if (key === 'KeyP') {
      g.service = false
      g.bus.panel = !g.bus.panel
      return
    }
    if (key === 'KeyQ')
      return manage(g, g.bus.settings.attack ? 'defend' : 'attack')
    if (key === 'Escape' && g.bus.panel) {
      g.bus.panel = false
      return
    }
  }
  if (key === 'KeyB' && g.port.active && g.mode === 'drive')
    return tell(g, '공업지대에서는 갑판 조립이 잠깁니다')
  if (key === 'KeyB') return openDeck(g)
  if (key === 'Escape') {
    if (g.mode === 'drive') g.mode = 'pause'
    else if (g.mode === 'pause') close(g)
    return
  }
  if (g.mode !== 'drive') return

  if (key === 'KeyR') request(g)
  if (key === 'KeyE') manual(g)
}
export function tick(g: Game, keys: Set<string>, dt: number) {
  if (g.mode === 'ending') {
    g.north.ending += dt
    if (g.north.ending >= 10 - 1e-8) finish(g)
    return
  }
  if (g.mode !== 'drive' || g.cargo.panel === 'manage') return
  if (g.ready > 0) {
    g.ready = Math.max(0, g.ready - dt)
    if (g.ready < 1e-8) g.ready = 0
    return
  }
  g.time += dt
  g.notice -= dt
  g.flash = Math.max(0, g.flash - dt)
  g.pulse = Math.max(0, g.pulse - dt)
  drive(g, keys, dt)
  const wasReduced = g.bus.reduced > 0
  g.rewardTime -= dt
  if (g.north.active) {
    finalTick(g, dt)
    if (g.mode === 'drive') serviceTick(g, dt, false)
    return
  }
  combat(g, dt)
  if (g.mode !== 'drive') return closeCargo(g)
  if (
    returning(g) &&
    distance(g.p, g.port.active ? lift : C.tower) <= C.finish
  ) {
    g.mode = 'won'
    closeCargo(g)
    stopService(g)
    return
  }
  if (!g.training) equipment(g, dt)
  serviceTick(g, dt, wasReduced)
}
