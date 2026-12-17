import { returning } from './inventory.ts'
import { clamp, distance, type Point } from './config.ts'
import type { Game } from './state.ts'
export type Route = 'bridge' | 'canal'
export const base = { x: 0, z: 190 },
  lift = { x: 0, z: -445 }
const radius = 40,
  arc = (radius * Math.PI) / 2,
  leg = (360 - 150 - 2 * arc) / 2,
  bend = -50 - leg
export const west = bend - radius
export const paths = {
  bridge: {
    name: '녹슨 고가도로',
    length: 2 * (leg + arc) + 150,
    slow: 60,
    x: west - 14,
    z: 10,
    id: 'port:bridge',
    scrap: 20,
    circuits: 0,
  },
  canal: {
    name: '침수 지름길',
    length: 180,
    slow: 100,
    x: 55,
    z: 10,
    id: 'port:canal',
    scrap: 5,
    circuits: 1,
  },
}
export function port() {
  return {
    active: false,
    route: '' as Route | '',
    closed: false,
    merged: false,
    cleared: false,
    elapsed: 0,
    meters: 0,
    demo: 0,
    band: 0,
    lane: 0,
    evaded: 0,
    first: '',
  }
}
// Analytic centreline, with mirrored quarter turns around the straight span.
export function bridge(s: number) {
  if (s > 180) {
    const q: Point = bridge(360 - s)
    return { x: q.x, z: 20 - q.z }
  }
  if (s < leg) return { x: -50 - s, z: 125 }
  const a = Math.min(arc, s - leg) / radius
  return {
    x: bend - radius * Math.sin(a),
    z: 85 + radius * Math.cos(a) - Math.max(0, s - leg - arc),
  }
}
function project(p: Point) {
  const d = Math.abs(p.z - 10)
  const s =
    p.x > bend
      ? clamp(-50 - p.x, 0, leg)
      : d > 75
        ? leg + radius * Math.atan2(bend - p.x, d - 75)
        : 180 - d
  return p.z >= 10 ? s : 360 - s
}
export const elevation = (x: number, z = 10) =>
  z < -133 || z > 153 ? 0 : 6 * clamp((-50 - x) / 55, 0, 1)
export function surface(x: number, z: number) {
  if (x < -70 && Math.abs(z - 10) <= paths.bridge.slow / 2) return 2
  return (x > 10 && Math.abs(z - 10) <= paths.canal.slow / 2) ||
    Math.abs(z + 365) <= 36
    ? 3
    : 0
}
export const wet = (g: Game) => g.port.active && surface(g.p.x, g.p.z) === 3
// Project the hull centre onto the union of roads inset by its swept radius.
export function portHit(g: Game, p: Point) {
  const h = g.port
  let best = Infinity,
    x = 0,
    z = 0
  function test(a: number, b: number) {
    const d = (a - p.x) ** 2 + (b - p.z) ** 2
    if (d < best) {
      best = d
      x = a - p.x
      z = b - p.z
    }
  }
  function rect(l: number, r: number, n: number, s: number) {
    test(clamp(p.x, l, r), clamp(p.z, n, s))
  }
  if (!h.closed) rect(-50, 54, 100, 206)
  if (!h.merged && h.route !== 'canal') {
    const s = clamp(project(p), 0, 360),
      q = bridge(s)
    const r = 10 + clamp(30 - Math.abs(s - 180), 0, 6)
    const d = Math.max(1, distance(q, p))
    const f = Math.min(1, r / d)
    const bx = q.x + (p.x - q.x) * f
    test(h.closed && s < leg ? Math.min(-67, bx) : bx, q.z + (p.z - q.z) * f)
  }
  if (!h.merged && h.route !== 'bridge') rect(29, 51, -80, h.closed ? 83 : 100)
  if (!g.engaged) rect(-50, 54, -154, -80)
  rect(-72, 72, -278, g.engaged ? -160 : -134)
  if (h.merged && !g.armor && returning(g)) {
    rect(-13, 13, -445, -260)
    rect(-38, 38, -465, -422)
  }
  return best > 1e-12 ? { x, z } : null
}
export function progress(g: Game, prev: Point, dt: number) {
  const h = g.port,
    p = g.p
  if (h.merged) {
    if (h.route === 'bridge' ? p.x > -33 || p.z < -146 : p.z < -97)
      h.cleared = true
    h.demo = Math.max(0, h.demo - dt)
    return
  }
  if (!h.route) {
    if (p.x < -50) h.route = 'bridge'
    else if (p.z < 100) h.route = 'canal'
    return
  }
  h.elapsed += dt
  h.meters += distance(p, prev)
  const a = h.route === 'bridge'
  if (a ? p.x < -68 : p.z < 82) h.closed = true
  if (h.closed && (a ? p.z < -80 && p.x >= -50 : p.z <= -80)) {
    h.merged = true
    h.demo = 5
  }
}
export function destination(g: Game): [Point, string, number] {
  const h = g.port
  if (!h.route) return [{ x: 0, z: 125 }, '← 고가도로 · 침수로 ↗', 10]
  if (!h.merged) {
    const q =
      h.route === 'bridge'
        ? bridge(Math.min(360, project(g.p) + 28))
        : { x: 40, z: -80 }
    return [
      q,
      paths[h.route].name +
        (h.route === 'bridge' ? ' · 도로 따라 이동' : ' · 합류선까지'),
      1,
    ]
  }
  if (!g.armor)
    return returning(g)
      ? [lift, '북부 승강장으로', 25]
      : [g.enemy, '부력판 회수 · E', 30]
  return [g.enemy, g.engaged ? '수문장 무력화' : '수문 광장으로', 75]
}
