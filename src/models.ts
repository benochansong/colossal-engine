import { C } from './config.ts'
import * as T from 'three'
const steel = 0x293e46,
  dark = 0x152932,
  ivory = 0xffe8b8,
  orange = 0xf46121,
  teal = 0x177b80,
  brass = 0xd69b53
const cube = new T.BoxGeometry(),
  round = new T.CylinderGeometry(0.5, 0.5, 1, 12),
  stone = new T.DodecahedronGeometry(0.5)
const mats = new Map<number, T.Material>()
export function group(parent: T.Object3D, x = 0, y = 0, z = 0) {
  const g = new T.Group()
  parent.add(g)
  g.position.set(x, y, z)
  return g
}
export function part(
  g: T.Object3D,
  c: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  geo: T.BufferGeometry = cube,
) {
  if (!mats.has(c))
    mats.set(
      c,
      c < 0
        ? new T.MeshBasicMaterial({ color: -c })
        : new T.MeshStandardMaterial({
            color: c,
            roughness: c === steel ? 0.63 : c === brass ? 0.35 : 0.86,
            metalness: c === steel ? 0.38 : c === brass ? 0.6 : 0.09,
          }),
    )
  const m = new T.Mesh(geo, mats.get(c))
  m.position.set(x, y, z)
  m.scale.set(w, h, d)
  m.castShadow = true
  m.receiveShadow = true
  g.add(m)
  return m
}
export function ring(
  g: T.Object3D,
  c: number,
  y: number,
  r: number,
  t: number,
) {
  const m = part(g, c, 0, y, 0, 1, 1, 1, new T.TorusGeometry(r, t, 8, 64))
  m.rotation.x = Math.PI / 2
  return m
}
// Batch repeated shapes, including differently painted panels.
export function batch(g: T.Group, unlit = false) {
  const sets = new Map<T.BufferGeometry, T.Mesh[]>()
  for (const m of g.children)
    if (m instanceof T.Mesh) {
      if (!sets.has(m.geometry)) sets.set(m.geometry, [])
      sets.get(m.geometry)!.push(m)
    }
  for (const [geo, list] of sets) {
    if (list.length < 3) continue
    const inst = new T.InstancedMesh(
      geo,
      unlit ? new T.MeshBasicMaterial() : new T.MeshStandardMaterial(),
      list.length,
    )
    list.forEach((m, i) => {
      m.updateMatrix()
      inst.setMatrixAt(i, m.matrix)
      inst.setColorAt(i, (m.material as T.MeshStandardMaterial).color)
      g.remove(m)
    })
    inst.castShadow = inst.receiveShadow = !unlit
    g.add(inst)
  }
}
export function fortress(scene: T.Scene, foe = false) {
  const root = group(scene),
    deck = group(root),
    base = group(deck),
    crawler = group(root),
    wheels: T.Group[] = []
  const belt = new T.InstancedMesh(
    cube,
    new T.MeshStandardMaterial({ color: steel }),
    132,
  )
  if (!foe) {
    crawler.add(belt)
    belt.castShadow = true
    belt.frustumCulled = false
  }
  const a = foe ? 10 : C.gauge / 2,
    b = foe ? 8 : 11
  part(crawler, dark, 0, 2, 0, a * 2, 3, b * 1.82)
  for (const s of [-1, 1]) {
    part(crawler, dark, s * a, 2, 0, 3.6, 3.6, 2 * b)
    if (foe) {
      for (let j = -b; j <= b; j += 0.85) {
        for (const y of [0.24, 3.8])
          part(base, steel, s * a, y, j, 4, 0.46, 0.72)
      }
      for (const z of [-b, b])
        for (let i = -2; i <= 2; i++) {
          const angle = i * 0.6
          part(
            base,
            steel,
            s * a,
            2 + Math.sin(angle) * 1.8,
            z + Math.sign(z) * 1.5 * Math.cos(angle),
            4,
            0.86,
            0.4,
          ).rotation.x = -Math.sign(z) * angle
        }
    }
    for (let j = -b + 1; j <= b; j += 3.25) {
      const wheel = group(crawler, s * (a + 1.88), 1.9, j)
      wheels.push(wheel)
      for (const [r, c, x] of [
        [3.35, dark, 0],
        [2.85, steel, 0.12],
        [2, foe ? orange : brass, 0.21],
        [1.5, dark, 0.26],
        [0.8, ivory, 0.32],
      ]) {
        part(
          crawler,
          c,
          s * (a + 1.88 + x),
          1.9,
          j,
          r,
          0.25,
          r,
          round,
        ).rotation.z = Math.PI / 2
      }
      part(wheel, steel, s * 0.48, 0, 0, 0.13, 1.4, 0.27)
    }
    for (let z = -b + 1; z < b; z += 3) {
      part(base, foe ? steel : ivory, s * a, 4.35, z, 4.35, 0.74, 2.86)
      part(base, foe ? orange : teal, s * (a + 2.16), 4.33, z, 0.15, 0.48, 2.35)
    }
    for (const z of [-b + 1, b - 1]) {
      part(base, orange, s * a, 4.82, z, 3.9, 0.25, 1.5)
      part(
        base,
        z > 0 ? -0xff431d : -0xfff9c4,
        s * a,
        4.4,
        Math.sign(z) * (b + 0.53),
        2.3,
        0.34,
        0.15,
      )
    }
    // Deck railings and riveted side armor
    for (let i = -b + 1; i < b; i += 2)
      part(base, steel, s * (a + 1.6), 5.35, i, 0.13, 1.25, 0.13)
    for (const y of [5.25, 5.95])
      part(
        base,
        foe ? orange : brass,
        s * (a + 1.6),
        y,
        0,
        0.14,
        0.14,
        2 * b - 1,
      )
    for (const z of [-6, 6]) {
      part(base, foe ? dark : teal, s * a, 5.22, z, 2.5, 1.25, 3.6)
      for (let j = -1; j <= 1; j++)
        part(base, ivory, s * a, 5.88, z + j, 2, 0.13, 0.22)
    }
  }
  part(base, steel, 0, 4, 0, a * 2, 0.9, b * 2)
  for (let i = -b; i < b; i += 1.5)
    part(base, foe ? dark : 0x65777a, 0, 4.51, i, 2 * a - 3, 0.2, 1.4)
  const rotor = group(deck, 0, 6, 0),
    generator = group(deck),
    turret = group(deck, 0, 5, -8),
    drive = group(deck, 0, 4, 11),
    shield = group(deck, 0, 5, 0)
  if (foe) {
    for (const x of [-7, 7])
      for (const z of [4]) {
        part(base, dark, x, 7, z, 3, 8, 3, round)
        part(base, orange, x, 10, z, 3.15, 0.6, 3.15, round)
      }
    part(base, steel, 0, 5.5, 0, 14, 3, 14, round)
    ring(rotor, -0xff660d, 2, 7, 0.42)
    for (let i = 0; i < 12; i++) {
      const tooth = group(rotor)
      tooth.rotation.y = (i * Math.PI) / 6
      part(tooth, orange, 0, 2, 7.8, 1.8, 1.4, 1.6)
    }
  } else {
    const detailing = group(deck),
      worn = group(deck),
      rust = group(deck)
    for (const s of [-1, 1]) {
      for (let j = -10; j <= 10; j += 2) {
        part(detailing, brass, s * 7.98, 4.45, j, 0.25, 0.25, 0.25)
        part(worn, steel, s * 7.95, 4.85, j, 0.18, 0.12, 1.55)
        part(rust, 0x9a4325, s * 7.98, 4.5, j + 0.84, 0.11, 0.85, 0.13)
      }
      for (let j = 0; j < 6; j++) {
        part(
          detailing,
          dark,
          s * 5.5,
          4.7,
          11.92,
          0.94,
          0.12,
          0.18,
        ).position.y -= j * 0.17
        part(detailing, steel, s * 7.1, 4.85, 5 + j, 1.7, 0.12, 0.91)
        part(detailing, ivory, s * 7.85, 5.39, 5 + j, 0.09, 1.15, 0.09)
      }
      part(detailing, ivory, s * 7.85, 6, 7.5, 0.14, 0.14, 5.4)
      part(detailing, -0xffc562, s * 7.85, 6.13, 10, 0.23, 0.27, 0.23)
      part(detailing, brass, s * 2.65, 7.35, 0, 0.24, 3.4, 0.24)
      part(detailing, 0x884022, s * 1.34, 6.54, 0, 2.25, 0.88, 4.1)
      for (let j = -2; j <= 2; j++)
        for (const d of [-1, 1]) {
          part(
            detailing,
            j % 2 ? 0x98ce46 : 0x458b36,
            s * 1.34 + d * 0.4,
            7.53,
            j * 0.77,
            0.94,
            0.38,
            0.64,
          ).rotation.z = d * 0.56
          part(detailing, 0x66962b, s * 1.34, 7.74, j * 0.77, 0.13, 1.94, 0.13)
        }
    }
    for (const a of [detailing, worn, rust]) batch(a)
    for (const m of worn.children)
      if (m instanceof T.Mesh) {
        m.material.metalness = 0.78
        m.material.roughness = 0.31
      }
    // Glasshouse with faceted copper ribs
    for (const [y, r, h, c] of [
      [5, 8.9, 1, steel],
      [5.6, 8.4, 0.45, brass],
      [7.3, 7.9, 3.2, 0x24bbbc],
      [8.85, 8.3, 0.32, ivory],
    ]) {
      if (y === 7.3) {
        const pane = part(deck, c, 0, y, 0, r, h, r, round)
        pane.material = new T.MeshStandardMaterial({
          color: 0x58e5d6,
          roughness: 0.25,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        })
        pane.renderOrder = 2
        pane.castShadow = false
      } else part(base, c, 0, y, 0, r, h, r, round)
    }
    const dome = part(
      deck,
      0x66e1d2,
      0,
      8.9,
      0,
      4,
      3.25,
      4,
      new T.SphereGeometry(1, 12, 5, 0, Math.PI * 2, 0, Math.PI / 2),
    )
    dome.renderOrder = 2
    dome.castShadow = false
    dome.material = new T.MeshPhysicalMaterial({
      color: 0x57e6d8,
      transparent: true,
      opacity: 0.47,
      depthWrite: false,
      roughness: 0.17,
      flatShading: true,
      emissive: 0x12676c,
    })
    for (let i = 0; i < 12; i++) {
      const t = (i * Math.PI) / 6
      part(base, ivory, 4 * Math.sin(t), 7.25, 4 * Math.cos(t), 0.22, 3.4, 0.22)
      const rib = part(
        base,
        brass,
        0,
        8.9,
        0,
        1,
        1,
        1,
        new T.TorusGeometry(4.03, 0.095, 5, 14, Math.PI / 2),
      )
      rib.rotation.y = t
      rib.scale.y = 0.82
    }
    part(base, ivory, 0, 12.2, 0, 2.1, 0.45, 2.1, round)
    const engine = group(generator, 0, 0, -8)
    for (const x of [-4.9, 4.9]) {
      for (const [y, h, w, c] of [
        [7, 5, 1.65, steel],
        [9.8, 2.8, 1.4, dark],
        [10.2, 1.1, 1.55, orange],
        [11.3, 0.42, 1.85, steel],
        [11.55, 0.1, 1.28, 0x091820],
      ]) {
        part(engine, c, x, y, 7, w, h, w, round)
      }
      part(engine, brass, x, 7, 8, 0.24, 4, 0.24)
    }
    part(engine, teal, 0, 6.25, 7.7, 7.7, 3.5, 5.4)
    part(engine, ivory, 0, 8, 7.7, 7.9, 0.44, 5.6)
    for (let i = -3; i <= 3; i++) {
      part(engine, dark, i, 8.25, 7.7, 0.67, 0.15, 4)
      part(engine, steel, i, 6.25, 10.5, 0.72, 2.5, 0.25)
      part(generator, -0x77ffcf, i, 6.25, 2.66, 0.27, 1.8, 0.08).name = 'output'
      part(generator, -0x77ffcf, i, 8.36, -0.3, 0.28, 0.12, 2.7).name = 'output'
    }
    for (const x of [-3.5, 3.5])
      part(engine, orange, x, 6, 10.7, 0.45, 3.5, 0.65)
    batch(engine)
    part(base, steel, -4, 10, -4, 0.16, 11, 0.16)
    part(base, orange, -5.45, 14.35, -4, 3, 1.45, 0.12)
    part(base, ivory, -4.65, 14.35, -4, 0.32, 1.46, 0.14)
    part(turret, steel, 0, 0.3, 0, 5, 1.5, 5, round)
    part(turret, ivory, 0, 1.6, 0, 4, 1.7, 4)
    part(turret, teal, 0, 1.7, -3, 1.5, 1.4, 4)
    part(turret, -0x75ffff, 0, 1.7, -5, 1, 1, 0.2)
    part(drive, orange, 0, 0, 0.8, 6, 3, 2)
    for (const x of [-1.65, 1.65]) {
      part(drive, dark, x, 0, 2, 2.5, 1, 2.5, round).rotation.x = Math.PI / 2
      part(drive, -0xff9524, x, 0, 2.55, 1.9, 0.25, 1.9, round).rotation.x =
        Math.PI / 2
    }
    part(shield, teal, 0, 1, 0, 3, 2, 5)
    for (let i = -1; i <= 1; i++)
      part(shield, -0x55ffff, 0, 2, i * 1.5, 3.2, 0.55, 0.45)
  }
  batch(base)
  batch(crawler)
  return {
    root,
    crawler,
    deck,
    generator,
    rotor,
    turret,
    wheels,
    belt,
    drive,
    shield,
  }
}
export function prop(g: T.Group, kind: string, r: number) {
  if (kind === 'bus') {
    part(g, 0xb34e27, 0, 1.7, 0, 5, 3, 14)
    part(g, steel, 0, 3.4, 0, 4.9, 2, 13.8)
    for (let i = -6; i <= 6; i += 2) part(g, brass, 0, 3.5, i, 5, 2, 0.26)
    part(g, ivory, 0, 4.6, 0, 5.1, 0.44, 14)
    for (const z of [-5, 5])
      part(g, dark, 0, 0.8, z, 2.6, 5.5, 2.6, round).rotation.z = Math.PI / 2
  } else if (kind === 'sign') {
    part(g, steel, 0, 5, 0, 0.55, 10, 0.55)
    part(g, orange, 0, 9, 0, 4, 3, 0.5)
    for (const z of [-0.28, 0.28])
      for (const s of [-1, 1])
        part(g, ivory, s * 0.68, 9, z, 1.95, 0.55, 0.1).rotation.z = -s * 0.56
  } else if (kind === 'rock') {
    part(g, 0xad7961, 0, r * 0.27, 0, r * 2, r * 1.5, r * 1.8, stone)
    part(g, 0xd5976d, r * 0.52, r * 0.28, r * 0.4, r, r, r, stone)
  } else {
    part(g, ivory, 0, 37, 0, 12, 74, 12, round)
    for (let i = 0; i < 6; i++) {
      const t = (i * Math.PI) / 3
      part(g, -0xffffff, 7 * Math.sin(t), 40, 7 * Math.cos(t), 2.6, 80, 2.6)
    }
    for (const y of [48, 67, 81]) {
      ring(g, -0xffffff, y, 23, 2.3)
      part(g, teal, 0, y, 0, 20, 4, 20, round)
    }
  }
}
