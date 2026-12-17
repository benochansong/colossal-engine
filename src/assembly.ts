import { C } from './config.ts'
import { tell, type Game, type Side } from './state.ts'
export function problem(g: Game, s: Side) {
  if (g.engaged) return '교전 개시 후 조립 잠김'
  if (!g.salvaged) return '폐차장에서 먼저 고철을 회수하세요'
  if (!s) return '좌현 또는 우현을 선택하세요'
  if (s === g.side) return '이미 설치한 위치입니다'
  if (!g.side && g.scrap < C.cost) return '고철 부족'
  if (C.turret + C.shield > C.power) return '공급 전력 부족'
  return ''
}
export function close(g: Game) {
  g.mode = 'drive'
  g.choice = 0
  g.notice = 0
}
export function confirmShield(g: Game) {
  if (g.mode !== 'build') return
  const reason = problem(g, g.choice)
  if (reason) return tell(g, reason)
  if (!g.side) g.scrap -= C.cost
  g.side = g.choice
  close(g)
  tell(g, '방어막 가동', 'collect')
}
