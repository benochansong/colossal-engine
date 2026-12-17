import { signText } from './i18n.ts'
import { returning } from './inventory.ts'
import * as T from 'three'
import { bridge, elevation, paths, wet, lift } from './port.ts'
import { group, part, ring, batch } from './models.ts'
import { safeSide, halfBand } from './combat.ts'
import type { Game } from './state.ts'
const steel = 0x304654,
  rust = 0xad5432,
  amber = 0xffb531,
  teal = 0x188080,
  foam = -0xc7ffff
function sign(parent: T.Group, x: number, z: number, title: string, y = 7) {
  const canvas = document.createElement('canvas')
  canvas.width = 768
  canvas.height = 144
  const c = canvas.getContext('2d')!
  c.fillStyle = '#102e39'
  c.fillRect(0, 0, 768, 144)
  c.strokeStyle = c.fillStyle = '#ffd072'
  c.lineWidth = 8
  c.strokeRect(5, 5, 758, 134)
  c.font = 'bold 66px sans-serif'
  c.textAlign = 'center'
  const map = new T.CanvasTexture(canvas)
  signText(map, c, title, 384, 96, 722)
  map.colorSpace = T.SRGBColorSpace
  const board = new T.Mesh(
    new T.PlaneGeometry(26, 5),
    new T.MeshBasicMaterial({ map, side: T.DoubleSide }),
  )
  board.position.set(x, y, z)
  parent.add(board)
  const span = z === 90 ? 26 : 14
  part(parent, steel, x, y, z - 0.4, span * 2, 0.8, 0.6)
  for (const s of [-span, span])
    part(parent, steel, x + s, y / 2, z - 0.3, 0.55, y, 0.55)
}
export function portView(scene: T.Scene) {
  const root = group(scene),
    city = group(root)
  const sea = part(root, 0x206579, 0, -2, -125, 1800, 1, 1600)
  const reflections = group(root)
  for (const side of [-1, 1])
    for (let i = 0; i < 14; i++) {
      const z = -55 + i * 10
      part(city, amber, side * 85, -0.8, z, 2, 3, 2)
      part(city, rust, side * 85, 0.75, z, 0.8, 1, 0.8)
      if (i % 4) part(city, steel, side * 85, 1, z, 1, 0.23, 8)
    }
  const wetRoad = new T.MeshStandardMaterial({
    color: 0x409eb1,
    transparent: true,
    opacity: 0.64,
    roughness: 0.17,
  })
  for (const [x, z, len] of [
    [40, 10, 100],
    [0, -365, 72],
  ]) {
    const pool = part(root, 0x248399, x, 0.6, z, 54, 0.1, len)
    pool.material = wetRoad
    for (let i = -len / 2; i < len / 2; i += 9)
      for (const s of [-1, 1]) {
        part(
          reflections,
          -0xffbd51,
          x + 20 * s,
          0.69,
          z + i + 0.4,
          0.29,
          0.035,
          2.3,
        )
        part(city, amber, x + 21 * s, 2, z + i, 0.48, 5, 0.48)
        part(city, -amber, x + 21 * s, 4.4, z + i, 0.6, 0.8, 0.6)
        part(city, 0xfff3be, x + 14 * s, 0.12, z + i, 0.4, 0.1, 5)
      }
  }
  function pad(x: number, z: number, w: number, l: number) {
    part(city, 0x819196, x, -1.1, z, w, 2.2, l)
    for (let a = 12; a < w; a += 12)
      part(city, 0x606f77, x - w / 2 + a, 0.01, z, 0.11, 0.02, l)
    for (let a = 12; a < l; a += 12)
      part(city, 0x606f77, x, 0.01, z - l / 2 + a, w, 0.02, 0.11)
  }
  pad(2, 153, 134, 136)
  pad(40, 10, 52, 180)
  pad(2, -117, 134, 104)
  pad(0, -215, 174, 200)
  pad(0, -365, 54, 126)
  pad(0, -445, 106, 74)
  for (let z = 188; z > 100; z -= 6)
    for (const s of [-1, 1])
      part(city, amber, s * (190 - z) * 0.51, 0.09, z, 1, 0.09, 3).rotation.y =
        -s * 0.47
  for (let z = 100; z >= -80; z -= 8)
    for (const s of [-1, 1]) {
      part(city, rust, 40 + s * 25, 1, z, 1, 3, 1)
      part(city, -0xff4030, 40 + s * 25, 3, z, 1.1, 1, 1.1)
    }
  sign(root, -30, 97, '↖  녹슨 고가도로')
  sign(root, 40, 90, '침수 지름길  ↑', 17)
  sign(root, 10, 43, '수심 주의', 1.6)
  sign(root, 0, -460, '북부 승강장', 12)
  for (let i = 0; i < 360; i += 3) {
    const a = bridge(i),
      b = bridge(i + 3),
      x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2
    const angle = Math.atan2(b.z - a.z, a.x - b.x),
      y = elevation(x)
    const broken = i >= 150 && i < 210
    const road = part(
      city,
      broken ? 0x79695b : 0x625d5b,
      x,
      y - 0.64,
      z,
      4.8,
      1.28,
      broken ? 64 : 50,
    )
    road.rotation.set(0, angle, (elevation(a.x) - elevation(b.x)) / 3, 'YXZ')
    if (broken)
      part(city, steel, x, y + 0.05, z, 43, 0.12, 0.3).rotation.y =
        Math.sin(i) * 0.27
    if (i % 6 === 0)
      for (const s of [-1, 1]) {
        const f = (broken ? 31 : 24) * s,
          u = x + f * Math.sin(angle),
          v = z + f * Math.cos(angle)
        part(city, rust, u, y + 1, v, 7, 1, 1).rotation.y = angle
        part(city, amber, u, y + 1.9, v, 0.65, 1, 0.65)
        part(city, steel, u, -1, v, 1.1, 2 * y + 4, 1.1)
        part(
          city,
          amber,
          x + 17 * s * Math.sin(angle),
          y + 0.19,
          z + 17 * s * Math.cos(angle),
          3,
          0.13,
          0.65,
        ).rotation.y = angle
      }
  }
  sign(root, paths.bridge.x - 8, 58, '▲ 감속  /  20', 11)
  for (let i = 0; i < 20; i++) {
    const s = i % 2 ? -1 : 1,
      z = 175 - 34 * i,
      x = (i < 10 && s < 0 ? 232 : 132) * s
    const h = 20 + ((i * 17) % 56)
    part(city, steel, x, 3, z, 56, 26, 31)
    for (let j = -2; j <= 2; j++)
      part(city, 0xfec67c, x - s * 28.1, 11, z + j * 5, 0.3, 2, 3)
    for (let j = 0; j < 4; j++)
      part(
        city,
        j % 2 ? 0xe7d6ad : rust,
        x,
        h * (0.125 + j * 0.25),
        z,
        10,
        h / 4,
        10,
        new T.CylinderGeometry(0.47, 0.5, 1, 12),
      )
    part(city, -0xff6138, x, h, z, 2, 2, 2)
  }
  for (const [x, z] of [
    [-22, 13],
    [92, 33],
  ]) {
    const hull = group(root, x, 0, z)
    hull.rotation.z = 0.26
    part(hull, rust, 0, 0, 0, 22, 14, 83)
    part(hull, steel, 0, 7, 0, 21, 3, 80)
    part(hull, 0xe4c798, 0, 13, 21, 17, 14, 19)
    part(hull, steel, 0, 17, 21, 18, 3, 20)
    part(hull, rust, 0, 20, 1, 6, 26, 7)
  }
  for (let z = -160; z >= -284; z -= 8)
    for (const s of [-1, 1]) {
      part(city, steel, 84 * s, 1, z, 3, 4, 8)
      part(city, amber, 84 * s, 3, z, 3, 0.4, 4)
    }
  for (let x = -80; x <= 80; x += 10)
    part(city, steel, x, 0.13, -300, 3, 0.25, 18)
  for (const z of [-295, -305]) part(city, rust, 0, 0.4, z, 166, 0.6, 1)
  for (const x of [-56, 56]) part(city, steel, x, 6, -313, 57, 15, 5)
  for (const x of [-36, 0, 36])
    for (let z = -270; z <= -164; z += 12)
      part(city, 0xc1d5ca, x, 0.1, z, 0.35, 0.1, 6)
  batch(city)
  for (const [x, z, w, l] of [
    [-50, 125, 0.8, 50],
    [40, 100, 52, 0.8],
    [-50, -105, 0.8, 50],
    [40, -80, 52, 0.8],
  ])
    part(root, -amber, x, 0.33, z, w, 0.1, l)
  const bars = [
    [-50, 125, 1, 50],
    [40, 100, 52, 1],
    [-50, -105, 1, 50],
    [40, -80, 52, 1],
    [0, -146, 165, 1],
    [0, -313, 56, 2],
  ].map(([x, z, w, d]) => {
    const a = group(root, x, 0, z)
    for (const y of [1, 3]) part(a, -0xff5524, 0, y, 0, w, 0.5, d)
    return a
  })
  const crates = Object.values(paths).map((p) => {
    const a = group(root, p.x, elevation(p.x), p.z)
    part(a, amber, 0, 2, 0, 5, 4, 5)
    for (const x of [-1.6, 1.6]) part(a, steel, x, 2, 0, 0.6, 4.2, 5.3)
    ring(a, foam, 0.8, 5, 0.16)
    return { a, p }
  })
  const boss = group(root),
    valve = group(boss, 0, 15, 6)
  part(boss, steel, 0, 4, 0, 38, 8, 15)
  for (let i = -2; i <= 2; i++)
    part(boss, teal, 8 * i, 8, 0, 7.6, 12 - Math.abs(i) * 2, 16)
  for (const x of [-12, 0, 12]) {
    part(
      boss,
      steel,
      x,
      5,
      9,
      7,
      4,
      7,
      new T.CylinderGeometry(0.5, 0.5, 1, 16),
    ).rotation.x = Math.PI / 2
    ring(group(boss, x, 5, 11), -0xffb438, 0, 3, 0.44).rotation.x = 0
  }
  ring(valve, rust, 0, 8, 1).rotation.x = 0
  for (let i = 0; i < 4; i++)
    part(valve, amber, 0, 0, 0, 16, 1, 1).rotation.z = (i * Math.PI) / 4
  const band = group(root),
    stripe = group(band),
    surge = group(band)
  for (const s of [-1, 1])
    part(stripe, -amber, s * halfBand, 0.23, 0, 0.32, 0.2, 146)
  for (let z = -68; z <= 68; z += 4) {
    part(stripe, -0xff7714, 0, 0.19, z, 19, 0.2, 1.6).rotation.y = 0.33
    part(surge, foam, 0, 1, z, 18, 2, 2)
  }
  const arrow = group(band)
  for (const s of [-1, 1])
    part(arrow, -0x6affee, 13, 0.46, 2 * s, 7, 0.24, 1.6).rotation.y = s * 0.68
  part(surge, 0x4ad9f4, 0, 0.48, 0, 18, 0.75, 145)
  batch(stripe, true)
  batch(reflections, true)
  batch(surge)
  const core = group(root)
  ring(core, foam, 0.3, 1.7, 0.18)
  for (const s of [-1, 1]) {
    part(core, foam, 0, 0.25, s * 13, 1.6, 0.2, 1.6).rotation.y = 0.785
    part(core, foam, s * 10, 0.25, 0, 1.6, 0.2, 1.6).rotation.y = 0.785
  }
  const splash = group(root)
  const drops = Array.from({ length: 32 }, () =>
    part(splash, foam, 0, 0, 0, 0.35, 0.26, 1),
  )
  const ripples = [0, 1, 2].map(() => ring(splash, foam, 0.77, 1, 0.009))
  ring(group(root, lift.x, 0, lift.z), foam, 0.18, 25, 0.3)
  return (g: Game, low: boolean) => {
    const h = g.port,
      t = g.time
    const open = returning(g)
    const visible = [
      h.closed || h.route === 'canal',
      h.closed || h.route === 'bridge',
      h.cleared || h.route === 'canal',
      h.cleared || h.route === 'bridge',
      g.engaged,
      !open,
    ]
    bars.forEach((a, i) => (a.visible = visible[i]))
    for (const { a, p } of crates) a.visible = !g.collected.includes(p.id)
    boss.position.set(g.enemy.x, open ? -32 : g.armor ? 0 : -3, g.enemy.z)
    const warn = g.ai.phase === 'warn' || h.demo > 2
    boss.traverse((m) => {
      if (m instanceof T.Mesh && m.material.isMeshBasicMaterial)
        m.visible = !!g.armor
    })
    valve.rotation.z = warn ? t * 4 : g.armor ? t * 0.5 : 0
    band.visible = h.demo > 0 || warn || g.ai.phase === 'recover'
    band.position.set(h.demo ? 0 : h.band, 0, -216)
    stripe.visible = warn
    arrow.visible = warn && Math.abs(g.p.x - h.band) <= halfBand
    surge.visible = !warn
    arrow.position.z = Math.max(-58, Math.min(58, g.p.z + 216))
    arrow.rotation.y = safeSide(g) < 0 ? Math.PI : 0
    surge.scale.y = 0.65 + 0.2 * Math.sin(t * 13)
    core.visible = g.engaged && !!g.armor
    core.position.set(g.p.x, 0, g.p.z)
    reflections.visible = !low
    reflections.position.z = 0.29 * Math.sin(t * 3)
    wetRoad.roughness = low ? 1 : 0.17
    splash.visible = wet(g) && g.kind !== 'leg' && Math.abs(g.actual) > 0.05
    splash.position.set(g.p.x, 0, g.p.z)
    splash.rotation.y = -g.yaw
    ripples.forEach((a, i) => a.scale.setScalar(9 + ((t * 4 + i * 3) % 9)))
    drops.forEach((m, i) => {
      const u = (t * 2 + i * 0.618) % 1
      m.visible = !low || i < 10
      m.position.set(
        (i % 2 ? 1 : -1) * (8 + u * 5),
        0.85 + Math.sin(u * Math.PI) * Math.abs(g.actual) * 0.24,
        (u * 18 - 9) * Math.sign(g.actual),
      )
    })
    sea.position.y = -2 + Math.sin(t) * 0.12
  }
}
