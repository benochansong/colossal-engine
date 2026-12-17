import { ruins } from './equipmentView.ts'
import { online } from './power.ts'
import { undercarriage } from './undercarriage.ts'
import { road } from './course.ts'
import { follow } from './camera.ts'
import { contact, height } from './motion.ts'
import { moduleView } from './moduleView.ts'
import * as T from 'three'
import { C, type Point } from './config.ts'
import { fighting, type Game } from './state.ts'
import { fortress, group, part, ring } from './models.ts'
import { world } from './world.ts'
import type { input } from './input.ts'
export function renderer(canvas: HTMLCanvasElement) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, alpha: false })
  gl.shadowMap.enabled = true
  gl.shadowMap.type = T.PCFSoftShadowMap
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(48, 1, 0.5, 2000)
  const landscape = world(scene),
    ship = fortress(scene),
    enemy = fortress(scene, true)
  const layout = moduleView(ship),
    drawRuins = ruins(scene)
  const overhead = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180)
  const wave = ring(scene, -0xff612b, 1, 1, 0.014)
  const arc = group(ship.root)
  const panel = new T.Mesh(
    new T.CylinderGeometry(
      15,
      15,
      7,
      64,
      1,
      true,
      -Math.PI / 3,
      (Math.PI * 2) / 3,
    ),
    new T.MeshBasicMaterial({
      color: 0x00e8ff,
      transparent: true,
      opacity: 0.24,
      side: T.DoubleSide,
      depthWrite: false,
    }),
  )
  panel.position.y = 4
  arc.add(panel)
  for (const y of [0.5, 7.5]) {
    const line = part(
      arc,
      -0x5cffff,
      0,
      y,
      0,
      1,
      1,
      1,
      new T.TorusGeometry(15, 0.14, 6, 48, (Math.PI * 2) / 3),
    )
    line.rotation.x = Math.PI / 2
    line.rotation.z = Math.PI / 6
  }
  const shots = Array.from({ length: C.maxShots }, () =>
    part(scene, -0x8bffff, 0, 6, 0, 1, 1, 1, new T.SphereGeometry(1.05)),
  )
  const loot = group(scene)
  part(loot, 0xff730d, 0, 0, 0, 4, 3, 4)
  ring(loot, -0xffbc37, 0, 4, 0.3)
  const animate = undercarriage(ship, scene, gl)
  let elapsed = 0
  function resize() {
    gl.setPixelRatio(Math.min(devicePixelRatio, 1.5))
    gl.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
  }
  resize()
  window.addEventListener('resize', resize)
  function draw(
    g: Game,
    control: ReturnType<typeof input>,
    dt: number,

    shake: boolean,
  ) {
    const title = g.mode === 'title',
      build = g.mode === 'build',
      v = control.view,
      p = ship.root.position
    if (title) elapsed += dt
    const time = title ? elapsed : g.time
    const pose = contact(g.p, g.yaw)
    const leg = g.kind === 'leg'
    if (leg)
      Object.assign(pose, {
        y: g.gear.body + 2,
        pitch: g.gear.pitch,
        roll: g.gear.roll,
      })
    if (g.kind === 'wheel') pose.y += 0.93
    p.set(g.p.x, pose.y, g.p.z)
    ship.root.rotation.set(
      build ? 0 : pose.pitch,
      title ? -0.84 : -g.yaw,
      build ? 0 : pose.roll,
      'YXZ',
    )
    ship.deck.rotation.set(build ? 0 : g.nod, 0, build ? 0 : g.lean)
    animate(g)
    ship.drive.visible = g.drive
    const side = layout(g)
    arc.visible = !!side && (build || online(g, 'shield'))
    arc.rotation.y = (side * Math.PI) / 2
    const bearing = Math.atan2(g.enemy.x - g.p.x, g.p.z - g.enemy.z)
    ship.turret.rotation.y =
      fighting(g) &&
      online(g, 'turret') &&
      Math.hypot(g.enemy.x - g.p.x, g.enemy.z - g.p.z) <= C.shotRange
        ? g.yaw - bearing
        : 0
    const ground = contact(g.enemy, -enemy.root.rotation.y)
    enemy.root.position.set(g.enemy.x, ground.y, g.enemy.z)
    enemy.root.rotation.order = 'YXZ'
    enemy.root.rotation.x = ground.pitch
    enemy.root.rotation.z = ground.roll
    if (g.armor) {
      enemy.root.rotation.y = -bearing + Math.PI
      enemy.rotor.rotation.y =
        time * 1.5 + Math.max(0, C.warning - g.wave) * Math.PI * 2
    }
    const warn = fighting(g) && g.wave <= C.warning
    enemy.rotor.scale.setScalar(warn ? 1.25 + 0.22 * Math.sin(time * 16) : 1)
    enemy.rotor.visible = !!g.armor
    loot.visible = !g.armor && !g.drive
    loot.position.set(g.enemy.x, ground.y + 10 + Math.sin(time * 3), g.enemy.z)
    loot.rotation.y = time
    wave.visible = g.pulse > 0
    wave.position.set(g.enemy.x, 1, g.enemy.z)
    wave.scale.setScalar((1 - g.pulse) * C.waveRange)
    shots.forEach((m, i) => {
      const b = g.shots[i]
      m.visible = !!b
      if (b) m.position.set(b.x, 6, b.z)
    })
    camera.clearViewOffset()
    camera.up.set(0, 1, 0)
    const w = innerWidth,
      h = innerHeight
    if (title) {
      camera.position.set(5, 16, 260)
      camera.lookAt(0, 9, 220)
      camera.setViewOffset(w, h, -0.155 * w, 0, w, h)
    } else if (build) {
      const unit = 24 / Math.min(0.64 * h, 0.49 * w)
      Object.assign(overhead, {
        left: -0.31 * w * unit,
        right: 0.69 * w * unit,
        top: 0.44 * h * unit,
        bottom: -0.56 * h * unit,
      })
      overhead.position.copy(p)
      overhead.position.y += 70
      overhead.up.set(Math.sin(g.yaw), 0, -Math.cos(g.yaw))
      overhead.lookAt(p)
      overhead.updateProjectionMatrix()
    } else {
      follow(camera, g, p, v, g.mode === 'garage' ? 0 : dt)
      if (shake && g.mode === 'drive')
        camera.rotation.z += g.flash * 0.04 * Math.sin(time * 100)
    }

    drawRuins(g)
    landscape(
      p,
      time,
      leg
        ? 0
        : (Math.abs(g.actual) + Math.abs(g.turnRate) * 3) *
            (g.kind === 'wheel' && road(g.p.x, g.p.z) === 1 ? 2 : 1),
      g.yaw,
      camera,
      g.salvaged,
    )
    gl.render(scene, build ? overhead : camera)
  }
  function marker(q: Point) {
    const v = new T.Vector3(q.x, height(q.x, q.z) + 12, q.z).applyMatrix4(
      camera.matrixWorldInverse,
    )
    const dx = q.x - ship.root.position.x,
      dz = q.z - ship.root.position.z
    const axis = camera.matrixWorld.elements
    const direction = Math.atan2(
      dx * axis[0] + dz * axis[2],
      -dx * axis[8] - dz * axis[10],
    )
    const behind = v.z >= -0.01
    if (!behind) v.applyMatrix4(camera.projectionMatrix)
    let x = behind ? v.x / 40 : v.x,
      y = behind ? 1.5 : -v.y
    const k = Math.max(1, Math.abs(x) / 0.79, Math.abs(y) / 0.62)
    return {
      left: (1 + x / k) * 50,
      top: (1 + y / k) * 50,
      angle: k > 1 ? direction : Math.PI,
    }
  }
  return { draw, marker, camera }
}
