import * as T from 'three'
import { batch, fortress, group, part, ring } from './models.ts'
import { bell, foes, opponents, type Foe } from './opponents.ts'
import { progress } from './behavior.ts'
import { contact, height } from './motion.ts'
import type { Game } from './state.ts'
import { clamp } from './config.ts'

const dark = 0x172630,
  iron = 0x485665,
  ivory = 0xfff6d9,
  brass = 0xb5773b
const disk = new T.CylinderGeometry(0.5, 0.5, 1, 32)
function build(scene: T.Scene, id: Foe) {
  const color = foes[id].color
  if (id === 'saw') {
    const { root, rotor } = fortress(scene, true)
    const lights = Array.from({ length: 24 }, (_, i) => {
      const step = group(rotor)
      step.rotation.y = (i * Math.PI) / 12
      return part(step, -0xffed82, 0, 3, 7.5, 1.57, 0.5, 1.45)
    })
    return {
      root,
      animate: (t: number, p: number, fold: number, angle: number) => {
        rotor.rotation.y = angle
        rotor.scale.setScalar(1 + p * 0.23)
        lights.forEach((m, i) => (m.visible = i < p * 24))
      },
    }
  }
  const root = group(scene),
    base = group(root),
    echo = id === 'echo'
  const w = echo ? 5 : 7,
    l = echo ? 23 : 17
  part(base, dark, 0, 3, 0, w * 2, 3, l)
  part(base, echo ? 0x503377 : ivory, 0, 4.6, 0, w * 2 + 2, 0.9, l + 1)
  for (const s of [-1, 1]) {
    part(base, dark, w * s, 2, 0, 3.3, 3.9, l)
    part(base, -color, (w + 1.14) * s, 4.52, 0, 0.3, 0.52, l)
    for (let z = -l / 2 + 1; z < l / 2; z += 2) {
      part(base, iron, w * s, 2, z, 3.6, 4.2, 1.45)
      part(base, brass, (w + 1.84) * s, 2, z, 0.26, 2.2, 0.84)
    }
  }
  if (echo) {
    const plates = [3.6, 5.1, 6.3].map((r, i) => {
      const z = (i - 1) * 7
      part(base, iron, 0, 7 + i * 1.7, z + 1, 1.6, 6 + i * 3.4, 1.6)
      const axis = group(root, 0, 9 + i * 3.5, z)
      const face = group(axis)
      face.rotation.x = Math.PI / 2
      part(face, 0x361f53, 0, 0, 0, 2 * r, 0.9, 2 * r, disk)
      ring(face, -color, -0.55, r, 0.38)
      ring(face, -color, 0.55, r * 0.73, 0.18)
      ring(face, -color, -0.6, r * 0.64, 0.15)
      part(face, -0xece1ff, 0, 0, 0, r * 0.65, 1.35, r * 0.65, disk)
      return axis
    })
    batch(base)
    return {
      root,
      animate: (t: number, p: number, fold: number) => {
        plates.forEach((m, i) => {
          m.rotation.x = fold * 1.35 + p * 0.52
          m.rotation.y = 0.19 * Math.sin(t * 2 + i)
          m.scale.setScalar(1 + p * 0.11 * Math.sin(14 * t + i))
        })
      },
    }
  }
  for (const s of [-1, 1])
    for (const i of [0, 1]) {
      const h = 10 + i * 6 + (s + 1) * 1.3,
        x = s * (i ? 3 : 6),
        z = 2 + i * 4
      part(base, ivory, x, 5 + h / 2, z, 2.6, h, 3)
      for (const y of [6, 4 + h]) part(base, brass, x, y, z, 3.1, 1, 3.45)
      part(base, -color, x, 5.5 + h, z, 2.6, 1, 3)
    }
  const plates = [-1, 1].map((s) => {
    const m = group(root, 0, 11, -4)
    part(m, brass, 0, 0, 0, 5.6, 12, 1.5)
    part(m, ivory, 0, 0, 0, 4.9, 11, 1.8)
    part(m, iron, 0, 0, 0, 1, 10, 2)
    part(m, brass, 0, 0, 0, 3.3, 2.3, 3.3, disk).rotation.x = Math.PI / 2
    part(m, -color, -s * 2.7, 0, 0, 0.5, 12, 2.1)
    return m
  })
  batch(base)
  return {
    root,
    animate: (t: number, p: number, fold: number) => {
      const open = fold
        ? 1 - fold
        : p
          ? clamp(((1 - p) * foes.bell.wind) / bell.hold, 0, 1)
          : 0.85
      plates.forEach((m, i) => {
        const s = i * 2 - 1
        m.position.x = s * (2.95 + open * 5)
        m.rotation.z = -s * open * 0.42
      })
    },
  }
}
export function enemyView(scene: T.Scene, gl: T.WebGLRenderer) {
  const models = {
    saw: build(scene, 'saw'),
    echo: build(scene, 'echo'),
    bell: build(scene, 'bell'),
  }
  const stage = new T.Scene(),
    cam = new T.OrthographicCamera(-27, 27, 15.1875, -15.1875, 0.1, 140)
  stage.background = new T.Color(0x24434e)
  const sun = new T.DirectionalLight(0xffefdb, 2.8)
  sun.position.set(-15, 24, -18)
  stage.add(sun, new T.HemisphereLight(0xfffaff, 0xffdbbc, 1.95))
  cam.position.set(-27, 21, -48)
  cam.lookAt(0, 10, 0)
  const veil = new T.Mesh(
    new T.SphereGeometry(16, 32, 16),
    new T.MeshBasicMaterial({
      color: 0xffeeac,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
    }),
  )
  scene.add(veil)
  const lines = [
    ring(scene, -0xb344ff, 0, 1, 0.022),
    ring(scene, -0xffdafa, 0, 1, 0.011),
  ]
  const dot = part(scene, -0xffffff, 0, 0, 0, 1.36, 0.12, 1.36, disk)
  const halo = ring(scene, -0x5c116c, 0, 0.94, 0.28)
  for (const [i, m] of [...lines, halo, dot].entries()) {
    m.material = m.material.clone()
    m.material.depthTest = m.material.depthWrite = false
    m.material.transparent = true
    m.renderOrder = 10 + i
  }
  const studio = (t: number) => {
    const size =
      Math.min(512, gl.domElement.width, (gl.domElement.height * 16) / 9) /
      gl.getPixelRatio()
    gl.setViewport(0, 0, size, (size * 9) / 16)
    for (const id of opponents) {
      const model = models[id],
        r = model.root
      stage.add(r)
      r.visible = true
      r.position.set(0, 0, 0)
      r.rotation.set(0, 0.45 * Math.sin(t * 0.75), 0)
      model.animate(t, (t % 3) / 3, 0, t * 3)
      cam.zoom = id === 'saw' ? 1.2 : id === 'bell' ? 0.885 : 1
      cam.updateProjectionMatrix()
      gl.render(stage, cam)
      const canvas = document.getElementById('model-' + id) as HTMLCanvasElement
      const w = Math.round(size * gl.getPixelRatio()),
        h = Math.round((w * 9) / 16)
      canvas
        .getContext('2d')!
        .drawImage(
          gl.domElement,
          0,
          gl.domElement.height - h,
          w,
          h,
          0,
          0,
          512,
          288,
        )
      scene.add(r)
    }
    gl.setViewport(0, 0, innerWidth, innerHeight)
  }
  let stopped = 0,
    prev: Game['gear'] | undefined
  function draw(g: Game, t: number) {
    for (const id of opponents) models[id].root.visible = g.foe === id
    const model = models[g.foe],
      a = g.ai
    const pose = contact(g.enemy, a.heading, g.training)
    model.root.position.set(g.enemy.x, pose.y, g.enemy.z)
    model.root.rotation.set(pose.pitch, -a.heading, pose.roll, 'YXZ')
    if (g.armor || prev !== g.gear) stopped = t
    prev = g.gear
    model.root.traverse((o) => {
      if (o instanceof T.Mesh && o.material.isMeshBasicMaterial)
        o.visible = !!g.armor
    })
    model.animate(
      g.armor ? t : stopped,
      progress(g),
      a.rest / foes[g.foe].recovery,
      g.engaged ? a.rotor : t * 1.5,
    )
    veil.visible = !!a.veil
    veil.position.copy(model.root.position)
    veil.position.y += 7
    for (const m of [...lines, halo, dot]) m.visible = !!a.marked
    if (a.marked) {
      const q = a.marked
      lines.forEach((m, i) => {
        m.position.set(q.x, height(q.x, q.z, g.training) + 0.14, q.z)
        m.scale.setScalar(foes.echo.range * (i ? 1 - progress(g) : 1))
      })
      dot.position.set(g.p.x, height(g.p.x, g.p.z, g.training) + 0.18, g.p.z)
      halo.position.copy(dot.position)
    }
    return pose.y
  }
  return { draw, studio }
}
