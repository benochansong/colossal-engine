import * as T from 'three'
import type { Game } from './state.ts'
import { surface } from './port.ts'
import { worldPoint } from './runningGear.ts'
import { local } from './deck.ts'
import { height } from './motion.ts'
import { ring } from './models.ts'
import type { Events } from './signals.ts'
import type { Options } from './options.ts'

export function effects(scene: T.Scene, arc: T.Group) {
  const node = new T.Object3D(),
    color = new T.Color()
  const mesh = new T.InstancedMesh(
    new T.IcosahedronGeometry(1),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    }),
    192,
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 3
  scene.add(mesh)
  const pool = Array.from({ length: 192 }, () => ({
    x: 0,
    y: 0,
    z: 0,
    start: -100,
    type: 0,
    a: 0,
  }))
  const rings = Array.from({ length: 12 }, () => ({
    m: ring(scene, -0xb2ffff, 0, 1, 0.022),
    start: -100,
  }))
  const pulse = ring(arc, -0xbaffff, 4, 1, 0.045)
  pulse.position.z = 15.1
  pulse.rotation.x = 0
  const waves = [0, 1, 2].map(() => ring(scene, -0xffbb49, 0.56, 1, 0.007))
  let cursor = 0,
    water = 0,
    block = -100,
    last = -100
  function clear() {
    pool.forEach((p) => (p.start = -100))
    rings.forEach((p) => (p.start = -100))
    block = last = -100
  }
  document.addEventListener('visibilitychange', clear)
  function draw(g: Game, e: Events, p: Options) {
    const time = g.time,
      cap = [48, 108, 192][p.quality]
    if (e.reset || g.mode !== 'drive' || document.hidden) clear()
    const burst = (
      x: number,
      y: number,
      z: number,
      type: number,
      count: number,
    ) => {
      for (let i = 0; i < count; i++)
        Object.assign(pool[cursor++ % cap], {
          x,
          y,
          z,
          type,
          start: time,
          a: i * 2.4 + time,
        })
    }
    if (g.mode === 'drive' && !document.hidden) {
      for (const f of g.gear.feet)
        if (f.stamp > e.steps) {
          const wet = g.port.active && surface(f.x, f.z) === 3
          if (wet) {
            const r = rings[water++ % rings.length]
            r.start = time
            r.m.position.set(f.x, 0.8, f.z)
          } else if (!g.port.active && !g.north.active)
            burst(f.x, height(f.x, f.z, g.training) + 0.15, f.z, 0, 12)
        }
      if (
        g.kind === 'wheel' &&
        Math.abs(g.actual) > 0.5 &&
        Math.abs(g.gear.slide) > 0.02 &&
        !g.port.active &&
        !g.north.active &&
        time - last > 0.09
      ) {
        last = time
        for (const side of [-7, 7]) {
          const q = worldPoint(g.p, g.yaw, side, 9)
          burst(q.x, height(q.x, q.z, g.training), q.z, 0, 5)
        }
      }
      if (e.hit && g.cue === 'block' && g.pulse) block = time
      if (e.hit && g.cue === 'hit') {
        const part = g.deck.find((d) => d.id === g.blink && g.blinkUntil > time)
        const { x, z } = local(part?.cell ?? 'B2'),
          q = worldPoint(g.p, g.yaw, x, z)
        burst(q.x, 8, q.z, 1, p.reduce ? 4 : 14)
        if (part && !part.hp) burst(q.x, 8, q.z, 2, 10)
      }
      if (e.death) {
        burst(g.enemy.x, 6, g.enemy.z, 1, p.reduce ? 5 : 30)
        burst(g.enemy.x, 6, g.enemy.z, 3, 19)
      }
    }
    if (p.reduce && time - block > 0.28) block = -100
    const b = time - block
    pulse.visible = b >= 0 && b < 0.55
    pulse.scale.setScalar(0.4 + Math.max(0, b) * 5)
    for (const r of rings) {
      const u = time - r.start
      r.m.visible = u >= 0 && u < 1
      r.m.scale.setScalar(1 + u * 4)
    }
    waves.forEach((m, i) => {
      const s = 1 - g.pulse - i * 0.09
      m.visible = g.north.active && g.pulse > 0 && s > 0
      m.position.set(g.enemy.x, 0.56, g.enemy.z)
      m.scale.setScalar(Math.max(1, s * 155))
    })
    mesh.count = 0
    for (let i = 0; i < cap; i++) {
      const q = pool[i],
        steam = q.type === 3,
        dust = !q.type,
        u =
          (time - q.start - (steam ? 0.15 : 0)) /
          (steam ? 1.65 : dust ? 0.77 : 0.52)
      if (u < 0 || u >= 1) continue
      const r = (dust ? 4 : steam ? 6 : 8) * u,
        a = q.a
      node.position.set(
        q.x + r * Math.cos(a),
        q.y +
          (steam
            ? 14 * u
            : dust
              ? u
              : Math.sin(u * Math.PI) * (3 + Math.cos(a) * 2)),
        q.z + r * Math.sin(a),
      )
      const size = (1 - u) * (dust ? 0.72 : steam ? 3 : 0.22)
      node.scale.set(
        size,
        dust ? size * 0.4 : size,
        q.type === 1 ? size * 4 : size,
      )
      node.rotation.set(u * 3, -a, u * 4)
      node.updateMatrix()
      mesh.setMatrixAt(mesh.count, node.matrix)
      mesh.setColorAt(
        mesh.count++,
        color.setHex(
          [0xffebcd, p.reduce ? 0xbc6637 : 0xffb23c, 0x392c25, 0x99a3a2][
            q.type
          ],
        ),
      )
    }
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    return mesh.count + rings.filter((r) => r.m.visible).length
  }
  return draw
}
