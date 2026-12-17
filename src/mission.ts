import { C, clamp, distance, obstacles, type Point } from './config.ts'
import { fighting, tell, type Game } from './state.ts'
import { combat, repair } from './combat.ts'
import { close } from './assembly.ts'
export function target(g: Game): [Point, string, number] {
  if (!g.salvaged) return [C.yard, '폐차장 · 고철 회수', C.yardRange]
  if (!g.side) return [g.p, '방어막 조립', 0]
  if (g.drive) return [C.tower, '집수탑으로 귀환', C.finish]
  if (!g.armor) return [g.enemy, '보조 구동기 회수', C.lootRange]
  return [
    g.enemy,
    fighting(g) ? '톱니 무력화' : '톱니에 접근',
    g.engaged ? C.shotRange : C.engage,
  ]
}
export function action(g: Game, key: string) {
  if (key === 'Escape') {
    if (g.mode === 'drive') g.mode = 'pause'
    else if (g.mode === 'pause' || g.mode === 'build') close(g)
    return
  }
  if (g.mode !== 'drive') return
  if (key === 'KeyB') {
    if (g.engaged) return tell(g, '교전 개시 후 조립 잠김')
    g.mode = 'build'
    g.notice = 0
  }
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
// Project out of contact along its normal, preserving tangential motion.
function move(p: Point, x: number, z: number, r: number, other: Point) {
  const limit = C.edge - r
  p.x += x
  p.z += z
  function push(q: Point, min: number) {
    const d = distance(p, q)
    if (d < min && d > 0) {
      p.x += ((p.x - q.x) * (min - d)) / d
      p.z += ((p.z - q.z) * (min - d)) / d
    }
  }
  for (let i = 0; i < 3; i++) {
    for (const o of obstacles) push(o, o.r + r)
    push(other, C.radius + C.enemyRadius)
    p.x = clamp(p.x, -limit, limit)
    p.z = clamp(p.z, -limit, limit)
  }
}
export function tick(g: Game, keys: Set<string>, dt: number) {
  if (g.mode !== 'drive') return
  g.time += dt
  g.notice -= dt
  g.flash = Math.max(0, g.flash - dt)
  g.pulse = Math.max(0, g.pulse - dt)
  const k = (s: string) => Number(keys.has(s))
  g.yaw += (k('KeyD') - k('KeyA')) * C.turn * dt
  const input = k('KeyW') - k('KeyS'),
    brake = k('Space')
  const scale = g.repair > 0 ? 0.5 : 1,
    max = (g.drive ? C.boost : C.speed) * scale,
    min = -C.reverse * scale
  const rate = (brake ? C.brake : input ? C.accel : C.drag) * dt
  const desired = brake ? 0 : input > 0 ? max : input < 0 ? min : 0
  g.speed = clamp(g.speed + clamp(desired - g.speed, -rate, rate), min, max)
  const step = g.speed * dt
  g.travel += step
  move(g.p, step * Math.sin(g.yaw), -step * Math.cos(g.yaw), C.radius, g.enemy)
  combat(g, dt, move)
  if (g.drive && distance(g.p, C.tower) <= C.finish) g.mode = 'won'
}
