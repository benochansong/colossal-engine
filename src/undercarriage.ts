import * as T from 'three'
import { batch, group, part, type fortress } from './models.ts'
import { chassis as k, clamp, kinds } from './config.ts'
import { height } from './motion.ts'
import { fresh, type Game } from './state.ts'
import { mount } from './garage.ts'
import { tracks } from './tracks.ts'

const tire = 0x182329,
  metal = 0x46575a,
  paint = 0xe65e23,
  cream = 0xffe2aa
const drum = new T.CylinderGeometry(0.5, 0.5, 1, 18),
  ball = new T.SphereGeometry(0.5, 12, 8)
const vec = T.Vector3
function hub(parent: T.Group, x: number, y: number, z: number, size: number) {
  const m = group(parent, x, y, z)
  part(m, metal, 0, 0, 0, size, size, size, ball)
  part(
    m,
    paint,
    0,
    0,
    0,
    size * 0.8,
    size * 1.05,
    size * 0.8,
    drum,
  ).rotation.z = Math.PI / 2
  return m
}
function beam(p: T.Group, w: number) {
  const b = group(p)
  part(b, metal, 0, 0, 0, w, 1, w)
  part(b, paint, 0, 0.12, 0, w * 1.12, 0.61, w * 1.12)
  part(b, cream, 0, -0.1, 0, w * 1.15, 0.09, w * 1.15)
  batch(b)
  const d = new vec(),
    up = new vec(0, 1, 0)
  return (from: T.Vector3, to: T.Vector3) => {
    d.subVectors(to, from)
    b.position.copy(from).lerp(to, 0.5)
    b.scale.y = d.length()
    b.quaternion.setFromUnitVectors(up, d.normalize())
  }
}
function axle(frame: T.Group, s: number, z: number) {
  const pivot = group(frame, 7 * s, k.tire, z),
    rim = group(pivot)
  for (const [r, x, w, c] of [
    [4.32, 0, 2.48, tire],
    [3.26, 1.23, 0.21, metal],
    [2.7, 1.35, 0.21, paint],
    [2, 1.48, 0.22, tire],
    [1.3, 1.6, 0.25, cream],
  ]) {
    part(rim, c, x * s, 0, 0, r, w, r, drum).rotation.z = Math.PI / 2
  }
  for (let i = 0; i < 18; i++) {
    const u = (i * Math.PI) / 9
    part(
      rim,
      0x30393c,
      0,
      2.13 * Math.cos(u),
      2.13 * Math.sin(u),
      2.64,
      0.3,
      0.47,
    ).rotation.x = u
    if (i % 3 === 0)
      part(
        rim,
        cream,
        1.51 * s,
        1.16 * Math.cos(u),
        1.16 * Math.sin(u),
        0.13,
        0.27,
        0.26,
      ).rotation.x = u
  }
  batch(rim)
  const origin = new vec(),
    anchor = new vec(3 * s, 4.2, z)
  const spring = beam(frame, 0.7)
  return (g: Game, i: number) => {
    const pt = frame.localToWorld(origin.set(7 * s, 0, z))
    pt.y =
      height(
        pt.x,
        pt.z,
        g.north.active ? 'north' : g.port.active ? 'port' : g.training,
      ) + k.tire
    pivot.position.y = frame.worldToLocal(pt).y
    const speed = clamp(Math.abs(g.actual) / 16, 0, 1)
    pivot.rotation.y =
      g.gear.steer *
      Math.sign(g.speed || 1) *
      Math.atan(z / k.radius) *
      (z > 0 ? 1 - 0.82 * speed : 1 - 0.36 * speed)
    rim.rotation.x = g.gear.spin[i]
    spring(anchor, pivot.position)
  }
}
// Equal-length links. Project the outward pole onto the plane normal to the hip-foot axis.
export function kneeAt(hip: T.Vector3, end: T.Vector3, side: number) {
  const line = end.clone().sub(hip)
  const d = clamp(line.length(), 0.5, 2 * k.link - 0.02)
  line.normalize()
  const pole = new vec(side, 0.36, 0)
  pole.addScaledVector(line, -pole.dot(line)).normalize()
  end.copy(hip).addScaledVector(line, d)
  return hip
    .clone()
    .lerp(end, 0.5)
    .addScaledVector(pole, Math.sqrt(k.link ** 2 - (d * d) / 4))
}
function leg(frame: T.Group, s: number, row: number) {
  const hip = hub(frame, 5.9 * s, 3.45, row * 8, 2.35),
    joint = hub(frame, 0, 0, 0, 1.85)
  const upper = beam(frame, 1.35),
    lower = beam(frame, 0.92)
  const foot = group(frame)
  part(foot, tire, 0, -0.48, 0, 2.3, 0.5, 2.65)
  part(foot, paint, 0, -0.16, 0, 2, 0.34, 2.38)
  part(foot, cream, 0, 0.11, 0, 1.38, 0.37, 1.55)
  batch(foot)
  const inv = new T.Quaternion(),
    yaw = new T.Quaternion(),
    up = new vec(0, 1, 0)
  return (g: Game, i: number) => {
    const f = g.gear.feet[i]
    foot.position.set(f.x, f.y + 0.73, f.z)
    frame.worldToLocal(foot.position)
    foot.quaternion
      .copy(frame.getWorldQuaternion(inv).invert())
      .multiply(yaw.setFromAxisAngle(up, -g.yaw))
    joint.position.copy(kneeAt(hip.position, foot.position, s))
    upper(hip.position, joint.position)
    lower(joint.position, foot.position)
  }
}
export function undercarriage(
  ship: ReturnType<typeof fortress>,
  scene: T.Scene,
  gl: T.WebGLRenderer,
) {
  const track = ship.crawler,
    wheel = group(ship.root),
    legFrame = group(ship.root)
  const groups = { track, wheel, leg: legFrame }
  const animate = tracks(scene)
  for (const f of [wheel, legFrame]) {
    part(f, metal, 0, 3.12, 0, 10, 1.64, 21)
    for (const s of [-1, 1]) {
      part(f, paint, 4.8 * s, 3.35, 0, 0.85, 1.23, 21)
      for (let i = -9; i < 10; i += 3)
        part(f, cream, 5.25 * s, 3.4, i, 0.18, 0.8, 1.1)
    }
    batch(f)
  }
  const tires = [-1, 1].flatMap((s) => k.axles.map((z) => axle(wheel, s, z)))
  const legs = [-1, 1].flatMap((s) =>
    [-1, 0, 1].map((row) => leg(legFrame, s, row)),
  )
  function pose(g: Game) {
    for (const key of kinds) groups[key].visible = key === g.kind
    animate(g, ship.belt, ship.wheels)
    if (g.kind === 'wheel') tires.forEach((fn, i) => fn(g, i))
    if (g.kind === 'leg') legs.forEach((fn, i) => fn(g, i))
  }
  // Draw the actual three reusable assemblies once with the game's WebGL context.
  const studio = new T.Scene(),
    sun = new T.DirectionalLight(0xfff2d1, 2.7)
  sun.position.set(12, 25, -15)
  studio.add(new T.HemisphereLight(0xfffaff, 0xffdbbc, 1.9), sun)
  studio.background = new T.Color(0x21434b)
  const camera = new T.OrthographicCamera(-18, 18, 9, -9, 0.1, 125)
  camera.position.set(40, 18, -26)
  camera.lookAt(0, 2.5, 0)
  gl.setSize(640, 320, false)
  const sample = fresh()
  sample.p = { x: 0, z: 0 }
  for (const key of kinds) {
    mount(sample, key)
    const frame = groups[key]
    studio.add(frame)
    frame.position.y = key === 'leg' ? 2 : 0
    pose(sample)
    gl.render(studio, camera)
    const target = document.getElementById('pic-' + key) as HTMLCanvasElement
    target.getContext('2d')!.drawImage(gl.domElement, 0, 0, 640, 320)
    ship.root.add(frame)
    frame.position.y = 0
  }
  return pose
}
