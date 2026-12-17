import { obstructs } from './ring.ts'
import * as T from 'three'
import { C, piers, obstacles } from './config.ts'
import { height } from './motion.ts'
import type { input } from './input.ts'
import type { Game } from './state.ts'

const solids = obstacles.filter((o) => o.kind !== 'sign')
const anchor = new T.Vector3(),
  dir = new T.Vector3()
export function follow(
  camera: T.PerspectiveCamera,
  g: Game,
  p: T.Vector3,
  v: ReturnType<typeof input>['view'],
  dt: number,
) {
  const blend = (k: number) => 1 - Math.exp(-k * dt)
  if (g.mode !== 'drive' && g.mode !== 'preview') dt = 0
  if (!v.drag) {
    v.delay = Math.max(0, v.delay - dt)
    if (!v.delay) {
      const diff = g.yaw - v.follow - v.angle
      const shortest = Math.atan2(Math.sin(diff), Math.cos(diff))
      const next =
        v.follow + v.angle + shortest * blend(Math.abs(v.angle) > 0.01 ? 4 : 8)
      v.angle *= 1 - blend(4)
      v.pitch *= 1 - blend(4)
      v.follow = next - v.angle
    }
  }
  v.focus += (g.actual * 0.32 - v.focus) * blend(4)
  const angle = v.follow + v.angle
  const f = Math.sin(angle),
    c = Math.cos(angle)
  anchor.set(p.x + f * v.focus, 6.5 + p.y, p.z - c * v.focus)
  // Enclose all four near-plane corners and half of the marching interval.
  const radius =
    0.55 +
    camera.near *
      Math.tan((camera.fov * Math.PI) / 360) *
      Math.hypot(1, camera.aspect)
  const nearby = solids.filter(
    (o) => Math.abs(o.x - p.x) < o.r + 72 && Math.abs(o.z - p.z) < o.r + 72,
  )
  function sweep(pitch: number) {
    dir.set(-f * Math.cos(pitch), Math.sin(pitch), c * Math.cos(pitch))
    for (let d = 1; d <= v.zoom + 1; d += 0.5) {
      const x = anchor.x + d * dir.x,
        y = anchor.y + d * dir.y,
        z = anchor.z + d * dir.z
      if (
        y <
        height(
          x,
          z,
          g.north.active ? 'north' : g.port.active ? 'port' : g.training,
        ) +
          radius
      )
        return d - 1
      if (g.north.active) {
        // Keep the sides of the hull visible when a pillar grazes the view axis.
        if (obstructs(g, x, y, z, radius + Math.min(8, d * 0.3))) return d - 1
        continue
      }
      if (g.port.active) continue
      for (const o of piers)
        if (
          y <= o.h + radius &&
          Math.abs(x - o.x) < o.w + radius &&
          Math.abs(z - o.z) < o.l + radius
        )
          return d - 1
      for (const o of nearby) {
        const h = o.kind === 'tower' ? 82 : o.kind === 'bus' ? 6 : o.r * 1.15
        if (y < h + radius && Math.hypot(x - o.x, z - o.z) < o.r + radius)
          return d - 1
      }
    }
    return v.zoom
  }
  const intro = g.port.active ? Math.max(0, Math.min(1, (g.p.z - 135) / 45)) : 0
  const approach =
    g.north.active && !g.north.inside
      ? Math.max(0, Math.min(1, (g.p.z - 145) / 40))
      : 0
  const base = C.pitch + v.pitch - intro * 0.215 - approach * 0.17
  let pitch = base
  while (
    sweep(pitch) < (g.north.active ? Math.min(42, v.zoom) : 23) &&
    pitch < 1.42
  )
    pitch += 0.09
  v.lift = Math.max(pitch - base, v.lift * (1 - blend(2.6)))
  const limit = Math.min(v.zoom, sweep(Math.min(1.49, base + v.lift)))
  v.distance = Math.min(limit, v.distance + (limit - v.distance) * blend(3.5))
  camera.position.copy(anchor).addScaledVector(dir, v.distance)
  camera.lookAt(anchor)
}
