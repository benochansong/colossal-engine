import * as T from 'three'
import { batch, group, part, ring, type fortress } from './models.ts'
import { rubble, wrecks } from './config.ts'
import { slab } from './course.ts'
import { available, owned, slot, type Special } from './inventory.ts'
import type { Game } from './state.ts'

const metal = 0x253842,
  gold = 0xb77535,
  white = 0xfff3d7,
  violet = 0x814ab5
export function fittings(ship: ReturnType<typeof fortress>) {
  const boost = ship.drive,
    damper = group(ship.deck),
    brake = group(ship.deck)
  for (const f of [damper, brake]) {
    f.position.copy(boost.position)
    part(f, metal, 0, 0, 1, 6.4, 2.4, 1.6)
    for (const s of [-1, 1]) part(f, gold, 3.08 * s, 0, 1.55, 0.32, 2.7, 1.1)
  }
  for (const y of [-1, 0, 1]) {
    part(damper, violet, 0, y, 2, 5.8, 0.64, 1.8)
    part(damper, -0xe8a2ff, 0, y, 2.94, 4.9, 0.21, 0.14)
  }
  for (let i = -2; i <= 2; i++) {
    part(brake, white, 1.13 * i, 0.2, 2.1, 0.57, 3.4, 1.48).rotation.x = 0.32
    part(brake, -0xff7346, 1.13 * i, -0.68, 2.62, 0.59, 0.48, 0.26)
  }
  const float = group(ship.deck)
  float.position.copy(boost.position)
  part(float, metal, 0, 0, 1, 6, 2, 2)
  const wings = [-1, 1].map((s) => {
    const hinge = group(float, 2 * s, 0, 1)
    part(hinge, 0x1cb8ad, 2.35 * s, 0, 1, 5, 1.35, 3)
    for (const x of [1, 3.6]) part(hinge, white, x * s, 0, 1, 0.55, 1.52, 3.14)
    return { hinge, s }
  })
  const models = { boost, damper, brake, float }
  let deployed = 0,
    last: Game['gear'] | undefined
  const keys = Object.keys(models) as Special[]
  return {
    models,
    show: (g: Game) => {
      const active = slot(g)?.kind
      if (last !== g.gear || active !== 'float') deployed = g.time
      last = g.gear
      for (const { hinge, s } of wings)
        hinge.rotation.z = s * Math.max(0, 1 - (g.time - deployed) * 1.6)
      for (const k of keys) models[k].visible = k === active
    },
  }
}
function roadPatch(parent: T.Group) {
  const r = rubble,
    geo = new T.PlaneGeometry(r.w * 2, r.l * 2, r.w * 2, r.l * 2)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = r.x + pos.getX(i),
      z = r.z - pos.getY(i)
    pos.setXYZ(i, x, slab(x, z) + 0.024, z)
  }
  geo.computeVertexNormals()
  const m = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({ color: 0x998d80, side: T.DoubleSide }),
  )
  m.receiveShadow = true
  parent.add(m)
  for (let j = 0; j < 4; j++) {
    const z = r.z - r.l + j * 12
    for (const s of [-1, 1]) {
      part(
        parent,
        metal,
        r.x + 6 * s,
        0.07,
        z + 10.7,
        12,
        0.06,
        0.2,
      ).rotation.y = 0.09 * s
      part(
        parent,
        metal,
        r.x + 4 * s,
        0.56,
        z + 5,
        0.23,
        0.045,
        5.8,
      ).rotation.y = 0.44 * s
      part(parent, 0xdd8832, r.x + r.w * s, 0.065, z + 5, 0.3, 0.06, 7)
    }
  }
}
export function cargoView(
  scene: T.Scene,
  ship: ReturnType<typeof fortress>,
  gl: T.WebGLRenderer,
) {
  const { models, show } = fittings(ship)
  const path = group(scene)
  roadPatch(path)
  batch(path)
  const beacons = wrecks.map((w) => {
    const body = group(scene, w.x, 0, w.z)
    const echo = w.reward === 'damper',
      color = echo ? 0xba65ff : 0xfff5cf
    body.rotation.y = echo ? -0.52 : 0.48
    part(body, metal, 0, 0.55, 0, 10, 2, 11)
    for (const s of [-1, 1]) {
      part(body, 0x543e35, s * 4.6, 1.3, 0, 1.8, 2.7, 11.6)
      for (let j = -5; j <= 5; j++)
        part(body, 0x352f2e, s * 4.6, 1.1, j, 2, 3, 0.66)
    }
    if (echo) {
      for (let i = 0; i < 3; i++) {
        const frame = group(body, 0, 2.25 + i * 0.64, (i - 1) * 3.3)
        frame.rotation.x = 0.62 + i * 0.23
        part(
          frame,
          0x463656,
          0,
          0,
          0,
          5 + i,
          1,
          5 + i,
          new T.CylinderGeometry(0.5, 0.5, 1, 16),
        )
        ring(frame, color, 0.62, 2 + i * 0.45, 0.22)
      }
    } else {
      for (const s of [-1, 1]) {
        part(body, white, s * 2.4, 3, 1, 2, 7, 2).rotation.z = -s * 0.28
        part(body, gold, s * 2.4, 2.4, -2, 4.8, 1.3, 6).rotation.z = -s * 0.16
        part(body, white, s * 2.4, 3.1, -2, 4, 1, 5.5).rotation.z = -s * 0.16
      }
    }
    batch(body)
    const marker = group(scene, w.x, 0, w.z)
    ring(marker, -color, 0.15, 9.1, 0.18)
    const token = group(marker)
    for (const s of [-1, 1])
      part(token, -color, 0.72 * s, 0, 0, 2, 0.58, 0.62).rotation.z = s * 0.67
    return { id: w.id, marker, token }
  })
  const studio = new T.Scene(),
    cam = new T.OrthographicCamera(-5, 5, 2.5, -2.5, 0.1, 60)
  studio.background = new T.Color(0x1a3942)
  cam.position.set(0, 3, 13)
  cam.lookAt(0, 0, 0)
  const light = new T.DirectionalLight(0xffebce, 2.4)
  light.position.set(5, 9, 6)
  studio.add(light, new T.HemisphereLight(0xfffaff, 0xffdbbc, 1.9))
  const preview = group(studio)
  const copies = Object.entries(models).map(([key, obj]) => {
    const clone = obj.clone()
    clone.position.set(0, 0, -1.5)
    preview.add(clone)
    return { key, clone }
  })
  const canvas = document.getElementById('partModel') as HTMLCanvasElement
  const ctx = canvas.getContext('2d')!
  return (g: Game) => {
    show(g)
    path.visible = !g.training
    const choices = available(g)
    for (const m of beacons) {
      m.marker.visible = choices.some((w) => w.id === m.id)
      m.token.position.y = 9 + Math.sin(g.time * 3) * 0.55
      m.token.rotation.y = -g.yaw
    }
    const selected = owned(g, g.cargo.selected)
    if (g.cargo.panel === 'closed' || !selected) return
    for (const { key, clone } of copies) clone.visible = key === selected.kind
    preview.scale.setScalar(selected.kind === 'float' ? 0.6 : 1)
    preview.rotation.y = 0.68 * Math.sin(performance.now() * 0.001)
    const size = Math.min(576, gl.domElement.width, 2 * gl.domElement.height)
    const px = size / gl.getPixelRatio()
    gl.setViewport(0, 0, px, px / 2)
    gl.render(studio, cam)
    ctx.drawImage(
      gl.domElement,
      0,
      gl.domElement.height - size / 2,
      size,
      size / 2,
      0,
      0,
      576,
      288,
    )
    gl.setViewport(0, 0, innerWidth, innerHeight)
  }
}
