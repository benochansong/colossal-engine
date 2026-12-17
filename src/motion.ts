import { northHit, outer } from './ring.ts'
import { elevation, portHit, progress } from './port.ts'
import { C, clamp, piers, obstacles, type Point } from './config.ts'
import { drives, chassis } from './config.ts'
import { performanceOf, slot } from './inventory.ts'
import { measure, slab } from './course.ts'
import { resistance, gait, wheelStep } from './runningGear.ts'
import type { Game } from './state.ts'

export function height(
  x: number,
  z: number,
  training: boolean | 'port' | 'north' = false,
) {
  if (training === 'north') return 0
  if (training === 'port') return elevation(x, z)
  const curve = (v: number) =>
    Math.abs(v) < 1 ? 0.5 + 0.5 * Math.cos(v * Math.PI) : 0
  return (
    (training ? 0 : slab(x, z)) +
    3 * curve((z - 178) / 32) * curve(Math.max(0, Math.abs(x + 40) - 10) / 23)
  )
}
export function contact(
  p: Point,
  yaw: number,
  training: boolean | 'port' | 'north' = false,
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    a = C.gauge / 2,
    b = 10
  const sample = (x: number, z: number) =>
    height(p.x + x * c - z * s, p.z + x * s + z * c, training)
  const lf = sample(-a, -b),
    lm = sample(-a, 0),
    lr = sample(-a, b)
  const rf = sample(a, -b),
    rm = sample(a, 0),
    rr = sample(a, b)
  const pitch = (lf + rf - lr - rr) / (4 * b),
    roll = (rf + rm + rr - lf - lm - lr) / (6 * a)
  const y = Math.max(
    sample(0, 0),
    lm + a * roll,
    rm - a * roll,
    lf + a * roll - b * pitch,
    rf - a * roll - b * pitch,
    lr + a * roll + b * pitch,
    rr - a * roll + b * pitch,
  )
  return { y, pitch: Math.atan(pitch), roll: Math.atan(roll) }
}
// Minimum translation for box/box (four separating axes) and box/disc.
export function penetration(
  p: Point,
  yaw: number,
  enemy: Point,
  width = C.halfWidth,
) {
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    a = width,
    b = C.halfLength
  const w = Math.abs(c) * a + Math.abs(s) * b,
    l = Math.abs(c) * b + Math.abs(s) * a
  let depth = 1e-8,
    x = 0,
    z = 0
  function record(d: number, nx: number, nz: number) {
    if (d > depth) {
      depth = d
      x = d * nx
      z = d * nz
    }
  }
  record(Math.abs(p.x) + w - C.edge, -Math.sign(p.x), 0)
  record(Math.abs(p.z) + l - C.edge, 0, -Math.sign(p.z))
  for (const o of piers) {
    const dx = p.x - o.x,
      dz = p.z - o.z
    if (Math.abs(dx) >= w + o.w || Math.abs(dz) >= l + o.l) continue
    let min = Infinity,
      nx = 0,
      nz = 0
    for (const [u, v] of [
      [1, 0],
      [0, 1],
      [c, s],
      [-s, c],
    ]) {
      const proj = u * dx + v * dz
      const d =
        o.w * Math.abs(u) +
        o.l * Math.abs(v) +
        a * Math.abs(c * u + s * v) +
        b * Math.abs(c * v - s * u) -
        Math.abs(proj)
      if (d < min) {
        min = d
        nx = u * (Math.sign(proj) || 1)
        nz = v * (Math.sign(proj) || 1)
      }
    }
    record(min, nx, nz)
  }
  function disc(o: Point, r: number) {
    const dx = o.x - p.x,
      dz = o.z - p.z
    if (Math.abs(dx) > w + r || Math.abs(dz) > l + r) return
    const u = c * dx + s * dz,
      v = c * dz - s * dx
    const h = clamp(u, -a, a) - u,
      k = clamp(v, -b, b) - v,
      d = Math.hypot(h, k)
    if (d > 0) record(r - d, (c * h - s * k) / d, (s * h + c * k) / d)
    else
      record(
        r + a - Math.abs(u),
        -c * (Math.sign(u) || 1),
        -s * (Math.sign(u) || 1),
      )
  }
  for (const o of obstacles) disc(o, o.r)
  disc(enemy, C.enemyRadius)
  return depth > 1e-8 ? { x, z } : null
}
export function moveEnemy(
  p: Point,
  x: number,
  z: number,
  r: number,
  other: Point,
) {
  p.x += x
  p.z += z
  function push(q: Point, min: number) {
    const dx = p.x - q.x,
      dz = p.z - q.z,
      d = Math.hypot(dx, dz)
    if (d < min && d) {
      p.x += dx * (min / d - 1)
      p.z += dz * (min / d - 1)
    }
  }
  for (let i = 0; i < 3; i++) {
    for (const o of obstacles)
      if (Math.abs(o.x - p.x) < o.r + r) push(o, o.r + r)
    for (const o of piers)
      push(
        {
          x: clamp(p.x, o.x - o.w, o.x + o.w),
          z: clamp(p.z, o.z - o.l, o.z + o.l),
        },
        r,
      )
    push(other, Math.hypot(C.halfWidth, C.halfLength) + r)
    p.x = clamp(p.x, r - C.edge, C.edge - r)
    p.z = clamp(p.z, r - C.edge, C.edge - r)
  }
}
const toward = (v: number, t: number, d: number) => v + clamp(t - v, -d, d)
export function drive(g: Game, keys: Set<string>, dt: number) {
  const k = (key: string) => Number(keys.has(key)),
    brake = keys.has('Space')
  const throttle = brake ? 0 : k('KeyW') - k('KeyS'),
    turn = brake ? 0 : k('KeyD') - k('KeyA')
  const spec = drives[g.kind],
    a = g.gear,
    wheel = g.kind === 'wheel',
    leg = g.kind === 'leg'
  const perf = performanceOf(g.kind, slot(g)?.kind)
  const scale =
      resistance(g, dt, perf.rough, perf.water) * (g.repair > 0 ? 0.5 : 1),
    max = perf.speed * scale,
    min = -spec.reverse * scale
  const hitAt = (yaw: number) =>
    g.north.active
      ? northHit(g, g.p)
      : g.port.active
        ? portHit(g, g.p)
        : penetration(g.p, yaw, g.enemy, spec.width)
  const opposite = g.speed * throttle < 0
  const rate = brake
    ? perf.brake
    : opposite
      ? C.counter
      : !throttle
        ? C.drag
        : throttle > 0
          ? spec.accel
          : C.reverseAccel
  const prev = g.actual
  g.braking = brake
  g.speed = clamp(
    toward(
      g.speed,
      opposite || !throttle ? 0 : throttle > 0 ? max : min,
      rate * dt,
    ),
    min,
    max,
  )
  if (Math.abs(g.speed) < 1e-8) g.speed = 0
  const speed = Math.abs(g.speed)
  a.steer = toward(a.steer, turn, dt / (turn ? C.spinUp : C.spinDown))
  const limit = wheel ? Math.min(spec.turn, speed / chassis.radius) : spec.turn
  g.omega = brake
    ? 0
    : wheel
      ? a.steer * limit
      : toward(
          g.omega,
          turn * limit,
          (limit * dt) / (turn ? C.spinUp : C.spinDown),
        )
  const slip =
    wheel && !brake ? clamp((speed - 7) / 9, 0, 1) * g.omega * 0.115 : 0
  a.slide += (slip - a.slide) * Math.min(1, dt * 7)
  const old = g.yaw,
    x = g.p.x,
    z = g.p.z
  // Sweep rotation before resolving the translated footprint.
  if (g.omega) {
    const delta = g.omega * dt
    if (!hitAt(old + delta)) g.yaw += delta
    else {
      let lo = 0,
        hi = 1
      for (let i = 0; i < 10; i++) {
        const mid = (lo + hi) / 2
        if (hitAt(old + delta * mid)) hi = mid
        else lo = mid
      }
      g.yaw += lo * delta
      g.omega = 0
    }
  }
  g.p.x += Math.sin(g.yaw - a.slide) * g.speed * dt
  g.p.z -= Math.cos(g.yaw - a.slide) * g.speed * dt
  for (let i = 0; i < 5; i++) {
    const hit = hitAt(g.yaw)
    if (!hit) break
    g.p.x += hit.x
    g.p.z += hit.z
  }
  if (hitAt(g.yaw)) {
    g.p.x = x
    g.p.z = z
  }
  g.actual = (Math.sign(g.speed) * Math.hypot(g.p.x - x, g.p.z - z)) / dt
  if (Math.abs(g.actual) < 1e-6) g.actual = g.speed = 0
  g.turnRate = (g.yaw - old) / dt
  if (wheel) wheelStep(g, dt)
  if (leg) gait(g, dt)
  if (g.north.active && g.north.open && z > -outer && g.p.z <= -outer)
    g.north.passed = true
  if (g.port.active) progress(g, { x, z }, dt)
  else if (!g.north.active && !g.training) measure(g, { x, z }, dt)
  g.left += (g.actual + (g.turnRate * C.gauge) / 2) * dt
  g.right += (g.actual - (g.turnRate * C.gauge) / 2) * dt
  const pitch = C.tilt * clamp((g.actual - prev) / dt / C.brake, -1, 1)
  const roll =
    ((C.tilt * g.turnRate) / C.turn) * Math.min(1, Math.abs(g.actual) / C.speed)
  g.nodRate += ((pitch - g.nod) * 144 - 24 * g.nodRate) * dt
  g.leanRate += ((roll - g.lean) * 144 - 24 * g.leanRate) * dt
  g.nod += g.nodRate * dt
  g.lean += g.leanRate * dt
  if (Math.abs(g.nod) + Math.abs(g.nodRate) < 1e-7) g.nod = g.nodRate = 0
  if (Math.abs(g.lean) + Math.abs(g.leanRate) < 1e-7) g.lean = g.leanRate = 0
}
export function fixedClock(step: () => void) {
  let acc = 0
  return {
    reset() {
      acc = 0
    },
    advance(dt: number) {
      acc += Math.min(dt, 0.1)
      while (acc + 1e-10 >= C.step) {
        step()
        acc -= C.step
      }
    },
  }
}
