import * as T from 'three'
import { part, group, ring, batch } from './models.ts'
import { rim, columns, pads, tower } from './ring.ts'
import type { Game } from './state.ts'

const black = 0x1a282f,
  steel = 0x39515b,
  brass = 0xc5843c,
  sand = 0xe1c79d,
  gold = -0xffae32,
  light = -0x95ffeb,
  red = -0xff5527
const cyl = new T.CylinderGeometry(0.5, 0.5, 1, 24)
function wheels(root: T.Group, r: number) {
  ring(root, brass, 0, r, 0.7)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    part(
      root,
      brass,
      r * Math.sin(a),
      0,
      r * Math.cos(a),
      1,
      1.4,
      2.4,
    ).rotation.y = a
    if (i % 2 === 0) part(root, steel, 0, 0, 0, 0.8, 0.7, 2 * r).rotation.y = a
  }
  batch(root)
}
function badge(root: T.Group, title: string, color: string) {
  const c = document.createElement('canvas')
  c.width = 256
  c.height = 128
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#152830'
  ctx.fillRect(0, 0, 256, 128)
  ctx.strokeStyle = ctx.fillStyle = color
  ctx.lineWidth = 9
  ctx.strokeRect(4, 4, 248, 120)
  ctx.font = 'bold 84px sans-serif'
  ctx.textAlign = 'center'
  ctx.fillText(title, 128, 94, 234)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  const s = new T.Sprite(new T.SpriteMaterial({ map }))
  s.scale.set(14, 7, 1)
  s.position.y = 26
  root.add(s)
  return s
}
export function citadel(root: T.Group) {
  const fixed = group(root),
    wall = group(root)
  const platform = group(root, 0, 0, 190)
  part(platform, steel, 0, -0.55, 0, 70, 1, 62)
  for (const s of [-1, 1])
    for (let j = 0; j < 12; j++)
      part(platform, brass, s * 30, 0.05, 5 * j - 28, 6, 0.1, 2).rotation.y =
        s * 0.55
  part(fixed, 0xc8af89, 0, -7, 0, 1400, 3.9, 1400)
  part(
    fixed,
    0xb9a586,
    0,
    -0.5,
    0,
    270,
    1,
    270,
    new T.CylinderGeometry(0.5, 0.5, 1, 96),
  )
  for (let i = 0; i < 64; i++) {
    const a = (Math.PI * i) / 32
    part(
      fixed,
      steel,
      111 * Math.sin(a),
      0.04,
      111 * Math.cos(a),
      8,
      0.07,
      0.65,
    ).rotation.y = a
    const x = 130 * Math.sin(a),
      z = 130 * Math.cos(a)
    if (Math.abs(x) > 38) part(fixed, black, x, 1, z, 13, 2.7, 1).rotation.y = a
    part(
      fixed,
      0x9e866e,
      340 * Math.sin(a),
      2,
      340 * Math.cos(a),
      35,
      20 + (i % 7) * 6,
      35,
    ).rotation.y = a
  }
  for (const r of [39, 41, 112, 128, 141]) ring(root, steel, 0.04, r, 0.15)
  part(fixed, 0xb9a586, 0, -0.56, -172, 78, 1, 120)
  part(fixed, 0xb9a586, 0, -0.56, 138, 70, 1, 42)
  for (const s of [-1, 1]) {
    for (let z = 100; z <= 216; z += 6)
      for (const dir of [-1, 1])
        part(
          fixed,
          dir === 1 ? brass : steel,
          s * 19,
          0.09,
          z * dir,
          0.65,
          0.15,
          4,
        )
    for (let z = 145; z < 216; z += 9)
      for (const dir of [-1, 1]) part(fixed, black, 36 * s, 1, z * dir, 2, 2, 9)
  }
  part(fixed, brass, 0, 0.1, 157, 39, 0.15, 0.65)
  for (let i = 0; i < 6; i++) {
    const step = (rim.sector - 2 * rim.gap) / 6
    for (let j = 0; j < 6; j++) {
      const a = i * rim.sector + rim.gap + step * (j + 0.5),
        w = 2 * rim.radius * Math.tan(step / 2)
      const slab = (
        c: number,
        y: number,
        h: number,
        width: number,
        d: number,
        r = rim.radius,
      ) => {
        part(
          wall,
          c,
          Math.sin(a) * r,
          y,
          Math.cos(a) * r,
          width,
          h,
          d,
        ).rotation.y = a
      }
      slab(j % 2 ? black : steel, 15, 30, w + 0.08, rim.half * 2)
      slab(brass, 28, 2, w, 8.4)
      slab(black, 31, 3, w * 0.78, 6)
      slab(0x776451, 14, 24, 1.6, 9)
      for (const side of [-1, 1]) {
        slab(black, 16, 13, w * 0.77, 0.5, 135 + side * 4)
        for (const y of [12, 15, 18, 21])
          slab(
            j === 0 || j === 5 ? gold : brass,
            y,
            0.62,
            w * 0.62,
            0.7,
            135 + side * 4.3,
          )
        slab(gold, 4, 0.55, w, 0.6, 135 + side * 4)
      }
    }
  }
  batch(wall)
  const gate = group(root, 0, 0, -130)
  part(gate, steel, 0, 1, 0, 74, 2, 1)
  const locks = [-1, 0, 1].map((s) => {
    const latch = group(gate, s * 24, 0, 0)
    part(latch, black, 0, 9, 0, 24, 18, 4)
    part(latch, brass, 0, 9, 2, 18, 13, 1)
    part(latch, red, 0, 9, 2.6, 16, 1, 1)
    return latch
  })
  const south = group(root, 0, 0, 130)
  for (const y of [1, 3]) part(south, red, 0, y, 0, 76, 0.45, 0.7)
  const beacon = group(root, 0, 0, tower.z)
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    part(beacon, 0xf6efcf, 10 * Math.sin(a), 47, 10 * Math.cos(a), 3, 94, 3)
  }
  for (const y of [32, 68, 86, 91]) ring(beacon, -0xfff7d2, y, 22, 1.25)
  part(beacon, light, 0, 57, 0, 3, 114, 3, cyl)
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6
    part(root, brass, 32 * Math.sin(a), 0.5, 32 * Math.cos(a), 5, 1, 5)
  }
  const train = group(root),
    motor = group(train, 0, 0, 18)
  ring(root, black, 0.3, 18, 1.2)
  for (const x of [-10, 0, 10]) {
    part(motor, black, x, 6, 0, 10, 11, 12)
    part(motor, brass, x, 10, 0, 10, 1, 12.5)
    part(motor, steel, x, 13, 0, 9, 5, 10)
    for (let j = -1; j <= 1; j++)
      part(motor, gold, x + 2.5 * j, 13, 5, 1.8, 1.5, 0.3)
  }
  for (const i of [-1, 0, 1]) {
    const f = group(motor, i * 6, 15, 0)
    f.rotation.z = -i * 0.22
    part(f, black, 0, 5, 0, 4, 11, 4, cyl)
    part(f, brass, 0, 10, 0, 5, 2, 5, cyl)
    part(f, red, 0, 11, 0, 4, 0.35, 4, cyl)
  }
  const gears = [-9, 0, 9].map((x) => {
    const a = group(motor, x, 5, 6.3)
    a.rotation.x = Math.PI / 2
    const gear = group(a)
    wheels(gear, 3.5)
    return gear
  })
  batch(motor)
  const dial = [3, 2, 1, 0].map((v) => {
    const s = badge(root, '× ' + v, '#ffbd52')
    s.position.y = 34
    s.scale.set(22, 11, 1)
    return s
  })
  const relays = [0, 1, 2].map(() => {
    const a = group(root)
    part(a, black, 0, 5, 0, 4, 10, 4, cyl)
    const bulb = group(a, 0, 12, 0)
    part(bulb, red, 0, 0, 0, 5, 5, 5, new T.OctahedronGeometry(0.7))
    ring(bulb, gold, 0, 4, 0.23)
    return { a, bulb }
  })
  const storm = group(root)
  for (let z = -100; z <= 100; z += 6) {
    const w = Math.sqrt(112 ** 2 - z * z)
    part(storm, -0xff9b46, 0, 0.12, z, w * 2, 0.1, 0.65).rotation.y = 0.36
  }
  batch(storm, true)
  const wind = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ color: 0xffe09a }),
    76,
  )
  const stripe = new T.Matrix4()
  wind.frustumCulled = false
  storm.add(wind)
  const safe = columns.map((c) => {
    part(fixed, 0x817969, c.x, 10, c.z, c.w * 2, 20, c.l * 2)
    for (const y of [1, 15, 19])
      part(fixed, black, c.x, y, c.z, c.w * 2 + 0.4, 1, c.l * 2 + 0.4)
    for (const z of [-1, 1])
      part(fixed, brass, c.x + c.w, 10, c.z + z * (c.l - 2), 1, 17, 1)
    const a = group(root, c.x + c.w, 0.2, c.z)
    const floor = part(a, light, 22.5, 0, 0, 45, 0.04, c.l * 2)
    floor.renderOrder = 9
    floor.material = new T.MeshBasicMaterial({
      color: 0x39ffd2,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
    })
    for (const s of [-1, 1]) part(a, light, 22.5, 0, s * c.l, 45, 0.06, 0.33)
    return a
  })
  const targets = pads.map((p, i) => {
    const a = group(root, p.x, 0, p.z)
    const mast = group(a, -25, 0, 0)
    part(mast, black, 0, 20, 0, 7, 4, 10)
    part(mast, brass, 0, 22, 0, 8, 0.5, 11)
    const bulbs = [steel, gold, light].map((c) =>
      part(mast, c, 0, 23, 0, 4, 2, 4, cyl),
    )
    const padGlow = part(
      a,
      gold,
      0,
      0.25,
      0,
      1,
      0.06,
      1,
      new T.CylinderGeometry(16, 16, 1, 48),
    )
    padGlow.material = new T.MeshBasicMaterial({
      color: 0xffb618,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    })
    const signs = ['🔒 ', '◆ ', '✓ '].map((t, j) =>
      badge(a, t + (i + 1), ['#f0ddc6', '#ffca42', '#78ffea'][j]),
    )
    const outlines = [steel, gold, light].map((c) => ring(a, c, 0.32, 16, 0.38))
    for (const s of signs) s.position.x = -25
    const beam = part(a, gold, 0, 8, 0, 0.22, 16, 0.22, cyl)
    const lamps = group(root),
      q = i === 0 ? { x: 0, z: 110 } : pads[i - 1]
    for (let k = 1; k < 12; k++)
      part(
        lamps,
        gold,
        q.x + ((p.x - q.x) * k) / 12,
        0.17,
        q.z + ((p.z - q.z) * k) / 12,
        1,
        0.18,
        1,
      )
    batch(lamps, true)
    return { signs, outlines, beam, lamps, bulbs, padGlow }
  })
  const guide = group(root)
  for (const s of [-1, 1])
    for (let i = 0; i < 9; i++)
      part(guide, light, s * 10, 0.25, 110 + i * 6, 1, 0.25, 3)
  const inspectors = group(wall)
  for (let i = 0; i < 48; i++) {
    const a = (i * Math.PI) / 24
    if (Math.abs(Math.sin(a)) > 0.3)
      part(
        inspectors,
        gold,
        140 * Math.sin(a),
        13,
        140 * Math.cos(a),
        1,
        1.4,
        1,
      )
  }
  batch(inspectors, true)
  batch(guide, true)
  const shaft = part(
    root,
    light,
    0,
    55,
    tower.z,
    1,
    1,
    1,
    new T.CylinderGeometry(6, 21, 110, 32, 1, true),
  )
  shaft.material = new T.MeshBasicMaterial({
    transparent: true,
    opacity: 0.13,
    color: 0xffeed3,
    depthWrite: false,
  })
  shaft.castShadow = false
  batch(fixed)
  return (g: Game) => {
    const n = g.north,
      t = g.time
    platform.position.y = -Math.max(0, 1 - t / 2) * 4
    guide.visible = n.opening && !n.inside
    wall.rotation.y = n.angle
    train.rotation.y = n.train
    gears.forEach((a, i) => {
      a.rotation.y =
        n.train * 6 +
        (n.count === 3 ? Math.min(3 - n.unseal, (i + 1) * 0.45) * 0.28 : 0)
    })
    south.visible = n.inside
    locks.forEach((a, i) => (a.position.y = -21 * n.drop[i]))
    gate.position.y = n.open ? -25 : 0
    dial.forEach((a, i) => (a.visible = i === n.count))
    relays.forEach(({ a, bulb }, i) => {
      const p = n.relays[i]
      a.position.set(p.x, 0, p.z)
      bulb.visible = n.inside && n.count < 3 && !n.charge && !n.reboot
      bulb.rotation.y = t * 3
    })
    storm.visible = n.inside && n.count < 3 && n.phase === 3
    if (storm.visible) {
      for (let i = 0; i < wind.count; i++) {
        stripe
          .makeScale(7 + (i % 12), 0.15, 0.24)
          .setPosition(
            ((t * 39 + i * 19) % 194) - 97,
            1 + (i % 8),
            ((i * 31) % 184) - 92,
          )
        wind.setMatrixAt(i, stripe)
      }
      wind.instanceMatrix.needsUpdate = true
    }
    safe.forEach((a) => (a.visible = n.inside && n.count < 3))
    targets.forEach(({ signs, outlines, beam, lamps, bulbs, padGlow }, i) => {
      const status = !n.inside || i > n.count ? 0 : i === n.count ? 1 : 2
      signs.forEach(
        (a, j) =>
          (a.visible = bulbs[j].visible = outlines[j].visible = j === status),
      )
      padGlow.visible = status === 1
      lamps.visible = beam.visible = status === 1
      beam.scale.y = 14 + Math.sin(t * 3) * 2
    })
  }
}
