import { effects } from './effects.ts'
import type { Events } from './signals.ts'
import type { Options } from './options.ts'
import { citadel } from './citadel.ts'
import { greenhouse } from './rain.ts'
import { portView } from './portView.ts'
import { cargoView } from './cargoView.ts'
import { returning } from './inventory.ts'
import { enemyView } from './enemyView.ts'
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
  const salt = new T.Scene(),
    port = new T.Scene()
  const landscape = world(salt, scene),
    ship = fortress(scene),
    enemy = enemyView(salt, gl)
  const collector = group(ship.deck, 0, 12.15, 0)
  ring(collector, 0xd59b46, 0.05, 1.75, 0.24)
  part(
    collector,
    0x326259,
    0,
    0,
    0,
    3.45,
    0.25,
    3.45,
    new T.CylinderGeometry(0.5, 0.4, 1, 20),
  )
  part(collector, 0x62a72c, 0, 0.69, 0, 0.13, 1.45, 0.13)
  for (const s of [-1, 1])
    part(
      collector,
      0xa8da3e,
      s * 0.56,
      1.52,
      0,
      1.5,
      0.38,
      0.89,
      new T.SphereGeometry(0.5),
    ).rotation.z = s * 0.49
  const glass = ship.deck.children.flatMap((m) =>
    m instanceof T.Mesh && m.material.transparent ? [m.material] : [],
  )
  const drawCargo = cargoView(salt, ship, gl),
    layout = moduleView(ship),
    drawRuins = ruins(salt)
  // Keep lighting and sky shared, scenery and moving effects local to each region.

  scene.add(salt, port)
  const fog = new T.FogExp2(0xb4d7d6, 0.0037)
  let harbor: ReturnType<typeof portView> | undefined
  function prepare() {
    if (!harbor) {
      const tmp = new T.Scene()
      harbor = portView(tmp)
      port.add(tmp)
    }
  }
  const north = group(scene)
  const regions = [north, salt, port]
  let showNorth: ReturnType<typeof citadel> | undefined,
    ending: ReturnType<typeof greenhouse> | undefined
  function prepareNorth() {
    if (showNorth) return
    const tmp = new T.Group(),
      draw = citadel(tmp)
    ending = greenhouse()
    north.add(tmp)
    showNorth = draw
  }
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
  panel.renderOrder = 5
  const fx = effects(scene, arc)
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

    options: Options,
    e: Events,
  ) {
    const { low, shake, quality, reduce } = options
    const title = g.mode === 'title',
      build = g.mode === 'build',
      v = control.view,
      p = ship.root.position
    if (g.mode === 'match') {
      elapsed += dt
      enemy.studio(elapsed)
      return
    }
    north.visible = g.north.active
    if (g.mode === 'ending')
      return ending?.(gl, g.north.ending, g.garden, quality)
    if (north.visible) showNorth?.(g)
    salt.visible = !g.port.active && !north.visible
    port.visible = g.port.active
    for (const region of regions) {
      if (region.visible && !region.parent) scene.add(region)
      if (!region.visible && region.parent) scene.remove(region)
    }
    scene.fog = g.port.active ? fog : salt.fog
    if (port.visible) harbor?.(g, low)
    if (title) elapsed += dt
    const time = title ? elapsed : g.time
    const leg = g.kind === 'leg'
    const pose = leg
      ? { y: g.gear.body + 2, pitch: g.gear.pitch, roll: g.gear.roll }
      : contact(
          g.p,
          g.yaw,
          g.north.active ? 'north' : g.port.active ? 'port' : g.training,
        )
    if (g.kind === 'wheel') pose.y += 0.93
    if (north.visible) pose.y -= Math.max(0, 1 - time / 2) * 4
    p.set(g.p.x, pose.y, g.p.z)
    ship.root.rotation.set(
      build ? 0 : pose.pitch,
      title ? -0.84 : -g.yaw,
      build ? 0 : pose.roll,
      'YXZ',
    )
    ship.deck.rotation.set(build ? 0 : g.nod, 0, build ? 0 : g.lean)
    for (const pane of glass) pane.roughness = build ? 1 : 0.24
    animate(g)
    collector.visible = g.garden
    drawCargo(g)
    const side = layout(g)
    arc.visible = !!side && (build || online(g, 'shield'))
    arc.rotation.y = (side * Math.PI) / 2
    const aim = g.north.relays[g.north.target] ?? g.enemy
    const bearing = Math.atan2(aim.x - g.p.x, g.p.z - aim.z)
    ship.turret.rotation.y =
      fighting(g) &&
      online(g, 'turret') &&
      (north.visible
        ? g.north.target >= 0
        : Math.hypot(g.enemy.x - g.p.x, g.enemy.z - g.p.z) <= C.shotRange)
        ? g.yaw - bearing
        : 0
    const ground = !salt.visible ? 0 : enemy.draw(g, time)
    loot.visible = salt.visible && !g.training && !g.armor && !returning(g)
    loot.position.set(g.enemy.x, ground + 10 + Math.sin(time * 3), g.enemy.z)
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
      follow(
        camera,
        g,
        p,
        v,
        g.mode === 'garage' || g.cargo.panel === 'manage' ? 0 : dt,
      )
      if (g.port.active)
        camera.setViewOffset(w, h, 0, -h * (g.engaged ? 0.08 : 0.045), w, h)
      if (north.visible) camera.setViewOffset(w, h, 0, -h * 0.085, w, h)
      if (g.training) camera.setViewOffset(w, h, 0, -h * 0.091, w, h)
      if (
        shake &&
        !reduce &&
        !(g.foe === 'bell' && e.left > 0 && e.left <= 0.6) &&
        g.mode === 'drive'
      )
        camera.rotation.z += g.flash * 0.04 * Math.sin(time * 100)
    }

    if (salt.visible) drawRuins(g)
    const dust = landscape(
      p,
      time,
      leg
        ? 0
        : (Math.abs(g.actual) + Math.abs(g.turnRate) * 3) *
            (!g.training && g.kind === 'wheel' && road(g.p.x, g.p.z) === 1
              ? 2
              : 1),
      g.yaw,
      camera,
      g.salvaged,
      g.training,
      quality,
      g.port.active ? 1 : g.north.active ? 2 : 0,
    )
    const count = fx(g, e, options)
    gl.render(scene, build ? overhead : camera)
    return (
      count +
      dust +
      (g.north.active &&
      g.north.inside &&
      g.north.phase === 3 &&
      g.north.count < 3
        ? 76
        : 0)
    )
  }
  function marker(q: Point) {
    const v = new T.Vector3(
      q.x,
      height(
        q.x,
        q.z,
        north.visible ? 'north' : port.visible ? 'port' : false,
      ) + 12,
      q.z,
    ).applyMatrix4(camera.matrixWorldInverse)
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
  return { info: gl.info, draw, marker, camera, prepare, prepareNorth }
}
