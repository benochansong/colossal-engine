import * as T from 'three'
import { part, ring, group, batch } from './models.ts'
import { clamp } from './config.ts'
// Cut to the inside of the copper-ribbed greenhouse.
export function greenhouse() {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(44, 1, 0.05, 100)
  scene.background = new T.Color(0x73ced1)
  scene.fog = new T.FogExp2(0x80ced3, 0.05)
  scene.add(new T.HemisphereLight(0xfff6db, 0x88a0bb, 2.1))
  const sun = new T.DirectionalLight(0xffe0a9, 2.6)
  sun.position.set(3, 6, 4)
  scene.add(sun)
  const metal = 0x30515a,
    copper = 0xd98940
  const bed = group(scene)
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8
    part(bed, metal, 6 * Math.sin(a), 2, 6 * Math.cos(a), 0.2, 6, 0.22)
    const rib = part(
      bed,
      copper,
      0,
      5,
      0,
      1,
      1,
      1,
      new T.TorusGeometry(6, 0.09, 6, 20, Math.PI / 2),
    )
    rib.rotation.y = a
  }
  for (const y of [0.3, 3.7, 5]) ring(scene, copper, y, 6, 0.16)
  for (const y of [1, 3, 5]) ring(scene, -0xfff6cf, y, 12, 0.18)
  part(bed, metal, 0, -0.65, 0, 14, 1, 14)
  part(bed, copper, 0, -0.1, 0, 5, 0.25, 3.6)
  const soil = part(scene, metal, 0, 0, 0, 4.8, 0.2, 3.36)
  const mud = new T.MeshStandardMaterial({ color: 0xc48a53 })
  soil.material = mud
  for (let i = 0; i < 100; i++)
    part(
      bed,
      i % 2 ? 0x7e5136 : 0x56382a,
      2.24 * Math.sin(143 * i),
      0.1,
      1.57 * Math.cos(67 * i),
      0.13,
      0.09,
      0.1,
      new T.DodecahedronGeometry(0.5),
    )
  const plant = group(scene, 0, 0.1, 0)
  const stem = new T.CatmullRomCurve3([
    new T.Vector3(),
    new T.Vector3(-0.1, 0.55, 0),
    new T.Vector3(0.18, 1.3, 0),
    new T.Vector3(0.1, 1.88, 0),
  ])
  part(
    plant,
    0x6bac36,
    0,
    0,
    0,
    1,
    1,
    1,
    new T.TubeGeometry(stem, 24, 0.053, 9),
  )
  const leaves = [-1, 1].map((s) => {
    const a = group(plant, 0.1, s < 0 ? 1.66 : 1.84, 0)
    const shape = new T.SphereGeometry(0.5, 24, 12)
    part(
      a,
      s < 0 ? 0x68ab2f : 0xa8df43,
      s * 0.61,
      0,
      0,
      1.34,
      0.16,
      0.69,
      shape,
    )
    part(a, 0xc5e75b, s * 0.56, 0.08, 0, 1.14, 0.025, 0.026)
    return a
  })
  const funnel = group(scene, -1.1, 3.1, -0.5)
  ring(funnel, copper, 0.8, 1.3, 0.09)
  part(
    funnel,
    metal,
    0,
    0.41,
    0,
    1,
    0.81,
    1,
    new T.CylinderGeometry(1.3, 0.16, 0.99, 32),
  )
  const stream = part(scene, -0xc9ffff, -1.1, 1.56, -0.5, 0.062, 3, 0.062)
  const ripple = ring(group(scene, -1.1, 0.13, -0.5), -0x9eeeff, 0, 1, 0.019)
  const drops = Array.from({ length: 132 }, (_, i) =>
    part(
      scene,
      -0xcdfbff,
      4.7 * Math.sin(i * 22),
      0,
      -1.9 - 3 * Math.abs(Math.sin(i * 31)),
      0.014,
      0.28,
      0.014,
    ),
  )
  batch(bed)
  return (gl: T.WebGLRenderer, t: number) => {
    cam.aspect = innerWidth / innerHeight
    cam.updateProjectionMatrix()
    const u = clamp((t - 2) / 6, 0, 1),
      f = u * u * (3 - 2 * u)
    cam.position.set(3.5 - 4 * f, 2.9 - 1.2 * f, 5.4 - f)
    cam.lookAt(-0.6 + 0.6 * f, 1.66 - 0.45 * f, 0)
    plant.scale.setScalar(Math.max(0.001, clamp((t - 3) / 4.5, 0, 1)))
    leaves.forEach((a, i) => {
      a.rotation.z = (i ? 1 : -1) * (1.42 - 1.03 * clamp((t - 5) / 3, 0, 1))
      a.rotation.x = 0.55
    })
    mud.color
      .set(0xc48a53)
      .lerp(new T.Color(0x43251b), clamp((t - 1) / 3, 0, 1))
    stream.visible = t > 1
    stream.scale.x = 0.065 + 0.02 * Math.sin(t * 20)
    ripple.visible = t > 1
    ripple.scale.setScalar(0.16 + (t % 1))
    drops.forEach((a, i) => (a.position.y = 9 - ((t * 8 + i * 0.827) % 9)))
    gl.render(scene, cam)
  }
}
