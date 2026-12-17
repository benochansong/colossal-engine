import { online, updateFault, endFault, waveFired } from './power.ts'
import { C, distance, type Point } from './config.ts'
import { fighting, tell, type Game } from './state.ts'
export function covered(g: Game) {
  const dx = g.enemy.x - g.p.x,
    dz = g.enemy.z - g.p.z
  return (
    (g.side * (dx * Math.cos(g.yaw) + dz * Math.sin(g.yaw))) /
      Math.hypot(dx, dz) >=
    C.threshold - 1e-10
  )
}
export function repair(g: Game) {
  if (!fighting(g)) return tell(g, '교전 중에만 수리 가능')
  if (g.repair > 0) return tell(g, '이미 수리 중입니다')
  if (g.hp >= C.hp) return tell(g, '코어가 온전합니다')
  if (g.scrap < C.repairCost) return tell(g, '수리용 고철 부족')
  g.scrap -= C.repairCost
  g.repairs++
  g.repair = C.duration
}
export function combat(
  g: Game,
  dt: number,
  move: (p: Point, x: number, z: number, r: number, other: Point) => void,
) {
  const e = g.enemy,
    p = g.p,
    d = distance(p, e)
  if (!g.engaged && g.side && d <= C.engage) {
    g.engaged = true
    tell(g, '교전 개시 · 장착한 측면을 톱니 쪽으로')
  }
  if (fighting(g)) {
    updateFault(g, dt)
    const x = (p.x - e.x) / d,
      z = (p.z - e.z) / d
    const v = d > C.far ? C.chase : d < C.near ? -C.chase : 0
    move(
      e,
      (x * v - z * C.orbit) * dt,
      (z * v + x * C.orbit) * dt,
      C.enemyRadius,
      p,
    )
    const range = distance(p, e)
    const active = online(g, 'turret')
    if (active) g.gun = Math.max(0, g.gun - dt)
    if (
      active &&
      range <= C.shotRange &&
      g.gun < 1e-8 &&
      g.shots.length < C.maxShots
    ) {
      g.shots.push({
        x: p.x + 8 * Math.sin(g.yaw),
        z: p.z - 8 * Math.cos(g.yaw),
      })
      g.gun = C.shotDelay
    }
    g.shots = g.shots.filter((b) => {
      const gap = distance(b, e),
        step = C.projectile * dt
      if (gap <= step + 5) {
        g.armor = Math.max(0, g.armor - C.damage)
        return false
      }
      b.x += ((e.x - b.x) * step) / gap
      b.z += ((e.z - b.z) * step) / gap
      return true
    })
    if (!g.armor) {
      endFault(g)
      g.shots = []
      g.pulse = 0
      g.wave = C.period
      tell(g, '톱니 정지 · 잔해로 접근하세요', 'collect')
    } else if ((g.wave -= dt) <= 1e-8) {
      g.wave = C.period
      if (range <= C.waveRange) {
        g.pulse = 1
        g.flash = 0.32
        if (online(g, 'shield') && covered(g)) {
          g.hp -= C.blocked
          g.blocks++
          tell(g, '방어 성공 · 12 흡수', 'block')
        } else {
          g.hp -= C.hit
          tell(g, '코어 손상 −16', 'hit')
        }
        if (g.hp <= 0) {
          g.hp = 0
          g.mode = 'lost'
          g.bus.panel = false
          g.repair = 0
          return
        }
        waveFired(g)
      } else tell(g, '범위 이탈 · 피해 없음')
    }
  }
  if (g.repair > 0) {
    const t = Math.min(dt, g.repair)
    g.hp = Math.min(C.hp, g.hp + (C.heal * t) / C.duration)
    g.repair -= t
    if (g.repair < 1e-8) g.repair = 0
  }
}
