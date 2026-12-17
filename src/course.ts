import {
  course as c,
  rubble as r,
  clamp,
  drives,
  type Drive,
  type Point,
} from './config.ts'
import { tell, type Game } from './state.ts'
export function road(x: number, z: number) {
  if (Math.abs(x - r.x) <= r.w && Math.abs(z - r.z) <= r.l) return 2
  if (Math.abs(z - c.z) > c.half || x < 90 || x >= 246) return 0
  return x < 160 ? 1 : 2
}
export function slab(x: number, z: number) {
  if (x >= 244 || road(x, z) !== 2) return 0
  if (x < 0) {
    const u = (z - r.z + r.l) % 12
    return (
      0.5 *
      Math.min(
        clamp(u / 2, 0, 1),
        clamp((10 - u) / 2, 0, 1),
        clamp((r.w - Math.abs(x - r.x)) / 2, 0, 1),
      )
    )
  }
  const u = (x - 160) % 12
  return (
    Math.min(
      clamp(u / 2, 0, 1),
      clamp((10 - u) / 2, 0, 1),
      clamp((16 - Math.abs(z - c.z)) / 2, 0, 1),
    ) *
    (0.4 + 0.2 * (Math.floor((x - 160) / 12) % 3))
  )
}
export function trial() {
  return {
    next: 0,
    start: 0,
    split: 0,
    times: [] as number[],
    last: [] as number[],
    best: {} as Partial<Record<Drive, number[]>>,
    until: 0,
  }
}
export const recordText = (a: number[]) =>
  a.map((v) => v.toFixed(2)).join('  /  ') + '초'
export function measure(g: Game, prev: Point, dt: number) {
  const t = g.trial,
    dx = g.p.x - prev.x
  if (
    t.next &&
    (Math.abs(g.p.z - c.z) > c.half || dx < -1e-7 || Math.sin(g.yaw) <= 0)
  ) {
    t.next = 0
    t.times = []
    tell(g, '측정 취소 · 동쪽으로 다시 진입하세요')
    return
  }
  const gate = c.gates[t.next]
  if (
    prev.x >= gate ||
    g.p.x < gate ||
    Math.abs(g.p.z - c.z) > c.half ||
    Math.sin(g.yaw) <= 0
  )
    return
  const stamp = g.time - (dt * (g.p.x - gate)) / dx
  if (t.next === 0) {
    t.start = stamp
    t.times = []
    t.until = 0
  }
  if (t.next % 2) t.times.push(stamp - t.split)
  else t.split = stamp
  if (++t.next === c.gates.length) {
    t.next = 0
    t.last = [...t.times, stamp - t.start]
    t.until = g.time + 16
    const best = t.best[g.kind]
    if (!best || t.last[3] < best[3]) t.best[g.kind] = t.last
    tell(g, drives[g.kind].name + ' 완주 · 남쪽 복귀로로 우회전', 'collect')
  }
}
