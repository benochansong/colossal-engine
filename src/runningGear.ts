import { portHit, surface as pavement } from './port.ts'
import {
  C,
  chassis as k,
  clamp,
  drives,
  piers,
  obstacles,
  distance,
  type Point,
} from './config.ts'
import type { Game } from './state.ts'
import { height } from './motion.ts'
import { road } from './course.ts'

export function worldPoint(p: Point, yaw: number, x: number, z: number) {
  const s = Math.sin(yaw),
    c = Math.cos(yaw)
  return { x: p.x + x * c - z * s, z: p.z + x * s + z * c }
}
export function gear() {
  return {
    factor: 1,
    steer: 0,
    slide: 0,
    spin: Array(8).fill(0) as number[],
    body: 0,
    pitch: 0,
    roll: 0,
    group: 0,
    phase: 0,
    period: 0,
    steps: 0,
    slow: 1,
    feet: [] as Foot[],
  }
}
type Pad = Point & { y: number }
type Foot = Pad & {
  side: number
  row: number
  team: number
  from: Pad
  to: Pad
  lift: number
  up: boolean
  stamp: number
}
function pad(g: Game, p: Point): Pad {
  return {
    x: p.x,
    z: p.z,
    y: height(
      p.x,
      p.z,
      g.north.active ? 'north' : g.port.active ? 'port' : g.training,
    ),
  }
}
function safe(p: Point, g: Game) {
  if (g.north.active) return true
  if (g.port.active) {
    const edge = portHit(g, p)
    return !edge || Math.hypot(edge.x, edge.z) <= 14
  }
  return (
    Math.max(Math.abs(p.x), Math.abs(p.z)) < C.edge - 1.25 &&
    distance(g.enemy, p) > C.enemyRadius + 1.25 &&
    !piers.some(
      (o) =>
        Math.abs(p.x - o.x) < o.w + 1.25 && Math.abs(p.z - o.z) < o.l + 1.25,
    ) &&
    !obstacles.some(
      (o) => Math.abs(p.x - o.x) < o.r + 1.25 && distance(o, p) < o.r + 1.25,
    )
  )
}
function narrow(p: Point) {
  return Math.abs(p.x - 43) < 17 && Math.abs(p.z - 165) < 36
}
function rest(g: Game, p: Point, yaw: number, s: number, row: number) {
  return pad(
    g,
    worldPoint(p, yaw, s * (!g.port.active && narrow(p) ? 8.65 : 10), row * 8),
  )
}
export function settle(g: Game) {
  const a = g.gear
  a.body = height(
    g.p.x,
    g.p.z,
    g.north.active ? 'north' : g.port.active ? 'port' : g.training,
  )
  a.feet = []
  for (const side of [-1, 1])
    for (const row of [-1, 0, 1]) {
      const point = rest(g, g.p, g.yaw, side, row)
      a.feet.push({
        ...point,
        side,
        row,
        team: Number((row === 0) === side < 0),
        up: false,
        from: point,
        to: point,
        lift: 0,
        stamp: 0,
      })
    }
}
export function resistance(g: Game, dt: number, rough: number, water = 1) {
  const a = g.gear,
    grip = drives[g.kind].grip
  let sum = 0,
    n = 0
  const sample = (p: Point) => {
    const surface = g.north.active
      ? 0
      : g.port.active
        ? pavement(p.x, p.z)
        : g.training
          ? 0
          : road(p.x, p.z)
    sum += surface === 3 ? water : surface === 2 ? rough : grip[surface]
    n++
  }
  if (g.kind === 'leg') {
    if (!a.feet.length) settle(g)
    for (const f of a.feet) if (!f.up) sample(f)
  } else
    for (const s of [-1, 1])
      for (const z of g.kind === 'wheel' ? k.axles : [-10, 0, 10])
        sample(worldPoint(g.p, g.yaw, 6.5 * s, z))
  const diff = sum / n - a.factor
  a.factor +=
    Math.abs(diff) < 0.0001 ? diff : diff * (1 - Math.exp((-dt * 7) / k.blend))
  return a.factor * a.slow
}
export function wheelStep(g: Game, dt: number) {
  let i = 0
  for (const s of [-1, 1])
    for (const z of k.axles) {
      const forward = g.actual - g.turnRate * s * 7
      g.gear.spin[i++] -=
        (Math.sign(g.actual) * Math.hypot(forward, g.turnRate * z) * dt) /
        k.tire
    }
}
function launch(g: Game) {
  const a = g.gear,
    compact = narrow(g.p)
  a.period = clamp(
    2.65 / (Math.abs(g.actual) + 13 * Math.abs(g.turnRate) + 0.01),
    0.12,
    compact ? 0.21 : 0.3,
  )
  const lead = a.period * 1.38
  const next = worldPoint(g.p, g.yaw, 0, -g.actual * lead)
  a.slow = 1
  for (const f of a.feet) {
    if (f.team !== a.group) continue
    const goal = rest(g, next, g.yaw + g.turnRate * lead, f.side, f.row)
    const base = rest(g, g.p, g.yaw, f.side, f.row)
    f.from = pad(g, f)
    f.to = f.from
    for (const fraction of [1, 0.65, 0.3, 0]) {
      const q = pad(g, {
        x: base.x + (goal.x - base.x) * fraction,
        z: base.z + (goal.z - base.z) * fraction,
      })
      const hip = worldPoint(
        next,
        g.yaw + g.turnRate * lead,
        5.9 * f.side,
        8 * f.row,
      )
      const reach = Math.hypot(distance(hip, q), a.body + 4.72 - q.y)
      if (
        !safe(q, g) ||
        reach > 2 * k.link - 0.15 ||
        Math.abs(q.y - f.y) > 1.7
      ) {
        a.slow = 0.55
        continue
      }
      f.to = q
      break
    }
    let peak = Math.max(f.y, f.to.y)
    for (let j = 1; j < 10; j++)
      peak = Math.max(
        peak,
        height(
          f.x + ((f.to.x - f.x) * j) / 10,
          f.z + ((f.to.z - f.z) * j) / 10,
          g.north.active ? 'north' : g.port.active ? 'port' : g.training,
        ),
      )
    f.lift = peak - Math.min(f.y, f.to.y) + 1.15
    f.up = true
  }
}
export function gait(g: Game, dt: number) {
  const a = g.gear
  if (
    !a.period &&
    !g.braking &&
    Math.abs(g.actual) + Math.abs(g.turnRate) > 0.001
  )
    launch(g)
  if (a.period) {
    if (g.braking && a.phase < 0.8) {
      for (const f of a.feet)
        if (f.up) {
          const q = rest(g, g.p, g.yaw, f.side, f.row)
          if (safe(q, g)) f.to = q
        }
    }
    const strideRate = (Math.abs(g.actual) + 13 * Math.abs(g.turnRate)) / 2.65
    const urgency = a.feet.some(
      (f) =>
        !f.up &&
        distance(f, worldPoint(g.p, g.yaw, 5.9 * f.side, 8 * f.row)) > 5.55,
    )
    a.phase = Math.min(
      1,
      a.phase +
        dt *
          Math.max(1 / a.period, strideRate) *
          (g.braking || urgency ? 2 : 1),
    )
    const t = a.phase,
      u = t * t * (3 - 2 * t)
    for (const f of a.feet)
      if (f.up) {
        f.x = f.from.x + (f.to.x - f.from.x) * u
        f.z = f.from.z + (f.to.z - f.from.z) * u
        f.y = Math.max(
          height(
            f.x,
            f.z,
            g.north.active ? 'north' : g.port.active ? 'port' : g.training,
          ),
          f.from.y + (f.to.y - f.from.y) * u + Math.sin(Math.PI * t) * f.lift,
        )
        if (t === 1) {
          f.up = false
          f.y = f.to.y
          f.stamp = a.steps + 1
        }
      }
    if (t === 1) {
      a.phase = a.period = 0
      a.group = 1 - a.group
      a.steps++
      g.landed = true
    }
  }
  const planted = a.feet.filter((f) => !f.up)
  const mean = planted.reduce((n, f) => n + f.y, 0) / planted.length
  const slope = (row: boolean) =>
    planted.reduce((n, f) => n + (f.y - mean) * (row ? -f.row : f.side), 0) /
    planted.length
  const ease = 1 - Math.exp(-dt * 5)
  a.body += (mean - a.body) * ease
  a.pitch += (slope(true) * 0.045 - a.pitch) * ease
  a.roll += (slope(false) * 0.035 - a.roll) * ease
}
