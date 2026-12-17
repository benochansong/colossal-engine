import {
  C,
  clamp,
  distance,
  drives,
  obstacles,
  piers,
  type Point,
} from './config.ts'
import type { Game } from './state.ts'
import { foes, bell } from './opponents.ts'
import { penetration, moveEnemy } from './motion.ts'
import { worldPoint } from './runningGear.ts'

function free(p: Point) {
  const r = C.enemyRadius
  return (
    Math.max(Math.abs(p.x), Math.abs(p.z)) <= C.edge - r &&
    !obstacles.some(
      (o) => Math.abs(o.x - p.x) < r + o.r && distance(p, o) < r + o.r,
    ) &&
    !piers.some(
      (o) =>
        Math.hypot(
          Math.max(0, Math.abs(p.x - o.x) - o.w),
          Math.max(0, Math.abs(p.z - o.z) - o.l),
        ) < r,
    )
  )
}
// Local steering normally suffices. If closing distance stalls, search for a
// navigable firing position on a coarse grid, checking the edges as well.
function clearLine(p: Point, q: Point) {
  const n = Math.ceil(distance(p, q) / 2)
  for (let i = 1; i <= n; i++)
    if (
      !free({ x: p.x + ((q.x - p.x) * i) / n, z: p.z + ((q.z - p.z) * i) / n })
    )
      return false
  return true
}
function detour(start: Point, goal: Point) {
  const nodes = [start],
    parents = [-1],
    seen = new Set([0])
  for (let i = 0; i < nodes.length; i++) {
    const p = nodes[i]
    if (distance(p, goal) < 64) {
      const path: Point[] = []
      for (let j = i; j > 0; j = parents[j]) path.push(nodes[j])
      return path.reverse()
    }
    for (const x of [-6, 0, 6])
      for (const z of [-6, 0, 6]) {
        const q = { x: p.x + x, z: p.z + z }
        const id = Math.round(q.x - start.x) * 1000 + Math.round(q.z - start.z)
        if (seen.has(id) || !free(q) || !clearLine(p, q)) continue
        seen.add(id)
        nodes.push(q)
        parents.push(i)
      }
  }
  return []
}
function pursuit(g: Game, d: number, dt: number) {
  const a = g.ai
  if (d <= 76 || (a.goal && distance(g.p, a.goal) > 24)) {
    a.route = []
    a.best = Infinity
    a.delay = 0
    a.goal = null
  }
  if (d <= 76) return
  if (d < a.best - 1) {
    a.best = d
    a.delay = 0
  } else a.delay += dt
  if (a.delay >= 2 && !a.route.length) {
    a.delay = 0
    a.best = d
    a.goal = { ...g.p }
    a.route = detour(g.enemy, g.p)
  }
  while (a.route.length && distance(a.route[0], g.enemy) < 2) a.route.shift()
  if (a.route.length) {
    for (let i = a.route.length - 1; i > 0; i--)
      if (clearLine(g.enemy, a.route[i])) {
        a.route.splice(0, i)
        break
      }
    if (a.delay > 6) {
      a.route = []
      a.delay = 2
    }
    return a.route[0]
  }
}
function escapeLane(g: Game) {
  const width = drives[g.kind].width
  if (penetration(g.p, g.yaw, g.enemy, width)) return false
  return [-1, 1].some((sign) => {
    for (let i = 1; i <= 10; i++)
      if (
        penetration(worldPoint(g.p, g.yaw, 0, i * sign), g.yaw, g.enemy, width)
      )
        return false
    return true
  })
}
function steer(g: Game, dt: number) {
  const a = g.ai,
    f = foes[g.foe],
    e = g.enemy,
    d = distance(g.p, e)
  if (a.phase === 'warn' && g.foe !== 'saw') return
  const dx = (g.p.x - e.x) / (d || 1),
    dz = (g.p.z - e.z) / (d || 1)
  const diff = Math.atan2(dx, -dz) - a.heading
  a.heading += clamp(
    Math.atan2(Math.sin(diff), Math.cos(diff)),
    -f.turn * dt,
    f.turn * dt,
  )
  if (d > f.far) a.radial = 1
  else if (d < f.near) a.radial = -1
  else if (a.radial > 0 ? d <= f.far - 2 : d >= f.near + 2) a.radial = 0
  const retreat = g.foe === 'bell' && a.phase === 'recover' && d < 63
  const v = retreat ? -f.speed : f.speed * a.radial
  const orbit = f.orbit * (g.foe === 'echo' ? a.turnSide : 1)
  let x = dx * v - dz * orbit,
    z = dz * v + dx * orbit
  const waypoint = pursuit(g, d, dt)
  if (waypoint) {
    const k = f.speed / distance(waypoint, e)
    x = (waypoint.x - e.x) * k
    z = (waypoint.z - e.z) * k
  }
  const speed = Math.hypot(x, z)
  if (speed > 0 && !waypoint) {
    const probe = (theta: number) => {
      const c = Math.cos(theta),
        s = Math.sin(theta)
      const u = (x * c - z * s) / speed,
        w = (x * s + z * c) / speed
      for (const h of [2, 5, 9])
        if (!free({ x: e.x + h * u, z: e.z + h * w })) return false
      return true
    }
    a.lock -= dt
    if (a.reverse > 0) {
      a.reverse -= dt
      x = -dx * f.speed * 0.5 - dz * a.turnSide * f.speed * 0.7
      z = -dz * f.speed * 0.5 + dx * a.turnSide * f.speed * 0.7
    } else if (a.lock <= 0 || !probe(a.avoid)) {
      a.avoid = 0
      if (!probe(0)) {
        const side = a.turnSide
        a.avoid =
          [
            0.65 * side,
            -0.65 * side,
            1.25 * side,
            -1.25 * side,
            1.75 * side,
            -1.75 * side,
          ].find(probe) ?? Math.PI
        a.lock = 0.75
      }
    }
    if (a.reverse <= 0) {
      const c = Math.cos(a.avoid),
        s = Math.sin(a.avoid)
      ;[x, z] = [x * c - z * s, x * s + z * c]
    }
  }
  const cap =
    g.foe !== 'saw' && d <= f.trigger && g.wave < 0.8
      ? Math.max(0, g.wave - dt) * f.accel
      : Math.hypot(f.speed, f.orbit)
  const scale = Math.min(1, cap / (Math.hypot(x, z) || 1))
  const ux = x * scale - a.vx,
    uz = z * scale - a.vz,
    k = Math.min(1, (f.accel * dt) / (Math.hypot(ux, uz) || 1e-8))
  a.vx += ux * k
  a.vz += uz * k
  const prev = { ...e }
  moveEnemy(e, a.vx * dt, a.vz * dt, C.enemyRadius, g.p)
  a.stuck = speed && cap > 1 && distance(prev, e) < dt * 0.25 ? a.stuck + dt : 0
  if (a.stuck >= 2) {
    a.stuck = 0
    a.reverse = 1.2
    a.turnSide *= -1
    a.lock = 0
  }
}
export function progress(g: Game) {
  return g.ai.phase === 'warn' ? clamp(1 - g.wave / foes[g.foe].wind, 0, 1) : 0
}
export function releaseVeil(g: Game) {
  if (g.ai.veil && distance(g.p, g.ai.veil) >= bell.release) g.ai.veil = null
}
// One fixed-step countdown. Saw recovery runs inside its four-second period.
export function advanceEnemy(g: Game, dt: number) {
  const a = g.ai,
    f = foes[g.foe],
    saw = g.foe === 'saw'
  a.elapsed += dt
  releaseVeil(g)
  if (a.phase === 'warn' && g.foe === 'bell' && g.wave <= bell.hold + 1e-8)
    a.still &&=
      Math.abs(g.actual) <= bell.speed + 1e-8 &&
      Math.abs(g.turnRate) <= bell.turn + 1e-8
  steer(g, dt)
  a.rotor += dt * (1.5 + progress(g) * 10)
  g.wave = Math.max(0, g.wave - dt)
  a.rest = Math.max(0, a.rest - dt)
  const d = distance(g.enemy, g.p)
  if (a.phase !== 'warn') {
    a.phase = a.rest > 1e-8 ? 'recover' : d > f.far ? 'approach' : 'move'
    if (g.wave <= (saw ? f.wind : 0) + 1e-8 && d <= f.trigger) {
      if (!saw && Math.hypot(a.vx, a.vz) > 0.001) return false
      if (g.foe === 'echo' && !escapeLane(g)) {
        g.wave = f.delay
        a.phase = 'move'
        return false
      }
      a.phase = 'warn'
      a.still = true
      g.cue = 'warn'
      g.notice = 0
      if (!saw) g.wave = f.wind
      if (g.foe === 'echo') a.marked = { ...g.p }
    }
  }
  if (a.phase !== 'warn' || g.wave > 1e-8) return false
  a.phase = 'resolve'
  return true
}
export function recover(g: Game) {
  const a = g.ai,
    f = foes[g.foe]
  a.rest = f.recovery
  a.phase = 'recover'
  a.marked = null
  if (g.foe === 'echo') a.turnSide *= -1
  if (g.foe === 'bell') a.veil = { ...g.p }
  g.wave = g.foe === 'saw' ? C.period : f.recovery
}
export function disarm(g: Game) {
  const a = g.ai
  a.route = []
  a.phase = 'dead'
  a.marked = a.veil = null
  a.rest = a.vx = a.vz = 0
  g.shots = []
  g.pulse = 0
  g.wave = C.period
  g.cue = ''
}
