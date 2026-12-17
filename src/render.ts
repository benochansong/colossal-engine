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
  let yaw = 0,
    last = '',
    elapsed = 0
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
    preview: number,
    shake: boolean,
  ) {
    const title = g.mode === 'title',
      build = g.mode === 'build',
      v = control.view,
      p = ship.root.position
    if (title) elapsed += dt
    const time = title ? elapsed : g.time
    p.set(g.p.x, 0, g.p.z)
    ship.root.rotation.y = title ? -0.84 : -g.yaw
    ship.deck.rotation.x =
      control.keys.has('Space') && Math.abs(g.speed) > 0.1 ? -0.045 : 0
    ship.wheels.forEach((w) => (w.rotation.x = -g.travel / 1.8))
    ship.drive.visible = g.drive
    const side = build ? preview || g.side : g.side
    ship.shield.visible = arc.visible = !!side
    ship.shield.position.x = side * 6
    arc.rotation.y = (side * Math.PI) / 2
    const bearing = Math.atan2(g.enemy.x - g.p.x, g.p.z - g.enemy.z)
    ship.turret.rotation.y =
      fighting(g) &&
      Math.hypot(g.enemy.x - g.p.x, g.enemy.z - g.p.z) <= C.shotRange
        ? g.yaw - bearing
        : 0
    enemy.root.position.set(g.enemy.x, 0, g.enemy.z)
    if (g.armor) {
      enemy.root.rotation.y = -bearing + Math.PI
      enemy.rotor.rotation.y =
        time * 1.5 + Math.max(0, C.warning - g.wave) * Math.PI * 2
    }
    const warn = fighting(g) && g.wave <= C.warning
    enemy.rotor.scale.setScalar(warn ? 1.25 + 0.22 * Math.sin(time * 16) : 1)
    enemy.rotor.visible = !!g.armor
    loot.visible = !g.armor && !g.drive
    loot.position.set(g.enemy.x, 10 + Math.sin(time * 3), g.enemy.z)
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
      camera.position.copy(p)
      camera.position.y =
        5 +
        (26 * h) /
          (2 * Math.tan((Math.PI * 48) / 360) * Math.min(0.66 * h, 0.48 * w))
      camera.up.set(Math.sin(g.yaw), 0, -Math.cos(g.yaw))
      camera.lookAt(p)
      camera.setViewOffset(w, h, w * 0.18, 0, w, h)
    } else {
      if (last === 'title' || g.time < 0.05) yaw = g.yaw
      if (g.mode === 'drive') {
        yaw += (g.yaw - yaw) * (1 - Math.exp(-7 * dt))
        if (!v.drag) {
          v.angle *= Math.exp(-4 * dt)
          v.pitch *= Math.exp(-4 * dt)
        }
      }
      const angle = yaw + v.angle,
        pitch = 0.42 + v.pitch,
        r = v.zoom * Math.cos(pitch)
      camera.position.set(
        p.x - r * Math.sin(angle),
        6 + v.zoom * Math.sin(pitch),
        p.z + r * Math.cos(angle),
      )
      camera.lookAt(p.x + 6 * Math.sin(angle), 6, p.z - 6 * Math.cos(angle))
      if (shake && g.mode === 'drive')
        camera.rotation.z += g.flash * 0.04 * Math.sin(time * 100)
    }
    last = g.mode
    landscape(p, time, g.speed, g.yaw, camera, g.salvaged)
    gl.render(scene, camera)
  }
  function marker(q: Point) {
    const v = new T.Vector3(q.x, 12, q.z).applyMatrix4(
      camera.matrixWorldInverse,
    )
    const behind = v.z >= 0
    v.applyMatrix4(camera.projectionMatrix)
    let x = v.x,
      y = -v.y
    if (behind) {
      x = -x
      y = 1.5
    }
    const k = Math.max(1, Math.abs(x) / 0.79, Math.abs(y) / 0.62)
    return {
      left: (1 + x / k) * 50,
      top: (1 + y / k) * 50,
      angle: k > 1 ? Math.atan2(y, x) + Math.PI / 2 : Math.PI,
    }
  }
  return { draw, marker }
}
