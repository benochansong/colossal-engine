import { manage } from './power.ts'
import { drive, moveEnemy } from './motion.ts'
import { C, distance, type Point } from './config.ts'
import { fighting, tell, type Game } from './state.ts'
import { combat, repair } from './combat.ts'
import { close, openDeck, editorKey } from './assembly.ts'
export function target(g: Game): [Point, string, number] {
  if (!g.salvaged) return [C.yard, '폐차장 · 고철 회수', C.yardRange]
  if (!g.side) return [g.p, '방어막 설치', 0]
  if (g.drive) return [C.tower, '집수탑으로 귀환', C.finish]
  if (!g.armor) return [g.enemy, '보조 구동기 회수', C.lootRange]
  return [
    g.enemy,
    fighting(g) ? '톱니 무력화' : '톱니에 접근',
    g.engaged ? C.shotRange : C.engage,
  ]
}
export function action(g: Game, key: string) {
  if (g.mode === 'build') return editorKey(g, key)
  if (g.mode === 'drive' || g.mode === 'preview') {
    if (key === 'KeyP') {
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
  if (key === 'KeyB') return openDeck(g)
  if (key === 'Escape') {
    if (g.mode === 'drive') g.mode = 'pause'
    else if (g.mode === 'pause') close(g)
    return
  }
  if (g.mode !== 'drive') return

  if (key === 'KeyR') repair(g)
  if (key === 'KeyE') {
    if (!g.salvaged && distance(g.p, C.yard) <= C.yardRange) {
      g.salvaged = true
      g.scrap += C.scrap
      tell(g, '고철 +30 · B로 방어막 조립', 'collect')
    } else if (!g.armor && !g.drive && distance(g.p, g.enemy) <= C.lootRange) {
      g.drive = true
      tell(g, '보조 구동기 장착 · 최고 속도 13 m/s', 'collect')
    } else tell(g, '회수할 물자가 없습니다')
  }
}
export function tick(g: Game, keys: Set<string>, dt: number) {
  if (g.mode !== 'drive') return
  g.time += dt
  g.notice -= dt
  g.flash = Math.max(0, g.flash - dt)
  g.pulse = Math.max(0, g.pulse - dt)
  drive(g, keys, dt)
  combat(g, dt, moveEnemy)
  if (g.drive && distance(g.p, C.tower) <= C.finish) g.mode = 'won'
}
