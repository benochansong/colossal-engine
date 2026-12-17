import { local, parts, type Item } from './deck.ts'
import { change, stopService } from './service.ts'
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
export function impact(g: Game) {
  const d = distance(g.p, g.enemy)
  const blocked = online(g, 'shield') && covered(g)
  let target: Item | undefined
  if (d > C.waveRange || blocked)
    return { outside: d > C.waveRange, blocked, target: undefined }
  const dx = g.enemy.x - g.p.x,
    dz = g.enemy.z - g.p.z,
    c = Math.cos(g.yaw),
    s = Math.sin(g.yaw)
  const x = d ? (dx * c + dz * s) / d : 0,
    z = d ? (dz * c - dx * s) / d : -1
  const scores = g.deck
    .filter((p) => p.hp > 0 && p.kind !== 'core')
    .map((p) => {
      const v = local(p.cell)
      return { p, score: x * v.x + z * v.z, r: v.x * v.x + v.z * v.z }
    })
  scores.sort(
    (a, b) =>
      (Math.abs(a.score - b.score) > 1e-8 ? b.score - a.score : 0) ||
      a.r - b.r ||
      Number(a.p.cell[1]) - Number(b.p.cell[1]) ||
      a.p.cell.localeCompare(b.p.cell),
  )
  target = scores[0]?.p
  return { outside: false, blocked: false, target }
}
export function strike(g: Game, id: number) {
  if (!fighting(g) || g.mode !== 'drive' || g.processed.includes(id)) return
  g.processed.push(id)
  const { outside, blocked, target } = impact(g)
  if (outside) return tell(g, '범위 이탈 · 피해 없음')
  g.pulse = 1
  g.flash = 0.32
  if (blocked) {
    g.hp -= C.blocked
    g.blocks++
    tell(g, '방어 성공 · 12 흡수', 'block')
  } else {
    g.hp -= C.hit
    if (target) change(g, target, target.hp - C.moduleHit)
    tell(
      g,
      '코어 손상 −16' +
        (target
          ? ' · ' +
            target.cell +
            ' ' +
            parts[target.kind].name +
            (target.hp ? ' −20' : ' 파손')
          : ''),
      'hit',
    )
  }
  g.hp = Math.max(0, g.hp)
  g.deck.find((p) => p.kind === 'core')!.hp = g.hp
  if (!g.hp) {
    g.mode = 'lost'
    stopService(g)
    return
  }
  waveFired(g)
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
    const x = d ? (p.x - e.x) / d : 0,
      z = d ? (p.z - e.z) / d : 1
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
      strike(g, ++g.waveSeq)
    }
  }
}
