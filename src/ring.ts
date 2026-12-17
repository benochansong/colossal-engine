import { clamp, distance, type Point } from './config.ts'
import type { Game } from './state.ts'
export const pads = [
  { x: -55, z: 65, need: 4 },
  { x: -81, z: -8, need: 5 },
  { x: -48, z: -72, need: 6 },
]
export const columns = [
  ...pads.map((q) => ({ x: q.x - 25, z: q.z, w: 4, l: 14 })),
  { x: -98, z: 29, w: 4, l: 12 },
  { x: -96, z: -41, w: 4, l: 12 },
  { x: -47, z: 94, w: 4, l: 9 },
]
export const tower = { x: 0, z: -205 }
export const rim = {
  radius: 135,
  half: 4,
  gap: 0.29,
  sector: Math.PI / 3,
  clearance: 17,
  hold: 12,
  turn: 10,
}
export const inner = rim.radius - rim.half - rim.clearance,
  outer = rim.radius + rim.half + rim.clearance
export const passage =
  Math.floor((rim.radius - rim.half) * Math.sin(rim.gap)) - rim.clearance
export const phases = ['준비', '충격파', '휴식', '소금 폭풍', '재정렬']
export const duration = [5, 3, 5, 5, 6]
export function north() {
  return {
    active: false,
    angle: -rim.sector * 0.6,
    opening: false,
    gate: 6,
    inside: false,
    unseal: 0,
    open: false,
    passed: false,
    train: 0,
    phase: 0,
    left: 5,
    count: 0,
    progress: 0,
    outside: 0,
    seconds: [0, 0, 0],
    shelters: 0,
    denied: 0,
    charge: false,
    reboot: 0,
    relays: [
      { x: -22, z: 24, hp: 30 },
      { x: -33, z: 0, hp: 30 },
      { x: -20, z: -26, hp: 30 },
    ],
    target: -1,
    ending: 0,
    rewards: [] as string[],
    route: '',
    previous: '',
    broadcast: 0,
    drop: [0, 0, 0],
  }
}
export function gapAt(x: number, z: number, angle: number) {
  const a = Math.atan2(x, z) - angle
  return Math.abs(a - Math.round(a / rim.sector) * rim.sector) < rim.gap
}
export function sheltered(p: Point) {
  return columns.some(
    (c) =>
      Math.abs(p.z - c.z) <= c.l && p.x >= c.x + c.w && p.x <= c.x + c.w + 45,
  )
}
export function obstructs(g: Game, x: number, y: number, z: number, r: number) {
  const d = Math.hypot(x, z)
  if (
    y < 30 + r &&
    Math.abs(d - rim.radius) < rim.half + r &&
    (!gapAt(x, z, g.north.angle) ||
      (!g.north.open && z < 0 && Math.abs(x) < 40))
  )
    return true
  return (
    (d < 38 + r && y < 23 + r) ||
    columns.some(
      (c) =>
        y < 25 + r &&
        Math.abs(x - c.x) < c.w + r &&
        Math.abs(z - c.z) < c.l + r,
    )
  )
}
// Conservative swept disc includes the outriggers during pivot turns.
export function northHit(g: Game, p: Point) {
  const n = g.north,
    d = Math.hypot(p.x, p.z) || 0.001
  let x = p.x,
    z = p.z
  if (!n.inside) {
    const aligned = n.opening && gapAt(x, z, n.angle)
    x = clamp(x, -passage, passage)
    z = clamp(z, aligned ? 0 : outer, 212)
  } else {
    const k = clamp(d, 54, inner) / d
    x *= k
    z *= k
    if (n.open) {
      const u = clamp(p.x, -passage, passage),
        v = clamp(p.z, -225, -96)
      if (Math.hypot(u - p.x, v - p.z) < Math.hypot(x - p.x, z - p.z)) {
        x = u
        z = v
      }
    }
    for (const c of columns) {
      const a = clamp(x, c.x - c.w, c.x + c.w),
        b = clamp(z, c.z - c.l, c.z + c.l)
      const t = Math.hypot(x - a, z - b)
      if (t < 16 && t > 0) {
        x = a + (16 * (x - a)) / t
        z = b + (16 * (z - b)) / t
      }
    }
  }
  return Math.hypot(x - p.x, z - p.z) > 1e-7 ? { x: x - p.x, z: z - p.z } : null
}
export function rotate(g: Game, dt: number) {
  const n = g.north
  for (let j = 0; j < n.count; j++)
    n.drop[j] = Math.min(1, n.drop[j] + dt * 1.25)
  if (n.count === 3) {
    if (!n.open) {
      if (n.unseal <= 0) return
      const f = Math.min(1, dt / n.unseal)
      n.angle *= 1 - f
      n.train += (dt * 0.24 * n.unseal) / 3
      n.unseal = Math.max(0, n.unseal - dt)
      if (n.unseal < 1e-8) {
        n.unseal = n.angle = 0
        n.open = true
      }
    }

    return
  }
  n.train += 0.24 * dt
  g.enemy = { x: 18 * Math.sin(n.train), z: 18 * Math.cos(n.train) }
  if (n.opening && !n.inside && Math.hypot(g.p.x, g.p.z) <= inner) {
    n.inside = g.engaged = true
    n.opening = false
    n.gate = rim.turn
    n.angle = -rim.sector
    return
  }
  n.gate = Math.max(0, n.gate - dt)
  if (!n.opening) n.angle = (-rim.sector * n.gate) / rim.turn
  if (n.gate > 1e-8) return
  if (n.opening && g.p.z < outer) return
  n.opening = !n.inside && !n.opening
  n.gate = n.opening ? rim.hold : rim.turn
  n.angle = n.opening ? 0 : -rim.sector
}
export function northTarget(g: Game): [Point, string, number] {
  const n = g.north
  if (!n.inside)
    return [
      { x: 0, z: n.opening ? 99 : outer },
      n.opening ? '남문 통과' : '남문 대기선',
      1,
    ]
  if (n.count < 3)
    return [pads[n.count], '신호기 ' + (n.count + 1) + ' 점유', 16]
  return n.passed
    ? [tower, '북부 집수탑으로 이동', 25]
    : [{ x: 0, z: -160 }, n.open ? '북쪽 출구 통과' : '장벽 개방 중', 1]
}
export const arrived = (g: Game) =>
  g.north.count === 3 &&
  g.north.open &&
  g.north.passed &&
  distance(g.p, tower) <= 25 &&
  g.hp > 0
