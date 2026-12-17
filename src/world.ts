import * as T from 'three'
import { height } from './motion.ts'
import { C, obstacles, piers } from './config.ts'
import { part, group, prop, batch, ring } from './models.ts'
import { testRoad } from './testRoad.ts'
export function world(scene: T.Scene, shared: T.Scene = scene) {
  let seed = 1234
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  scene.fog = new T.FogExp2(0xffeed4, 0.00245)
  const sky = new T.Mesh(
    new T.SphereGeometry(1500, 40, 32),
    new T.ShaderMaterial({
      uniforms: { area: { value: 0 } },
      side: T.BackSide,
      depthWrite: false,
      vertexShader:
        'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform float area; varying vec3 v;void main(){
 vec3 n=normalize(v);
 vec3 col=mix(vec3(1.,.905,.76),vec3(.23,.67,.78),smoothstep(-.045,.32,n.y));
 float d=distance(n,normalize(vec3(.255,.155,-1.)));
 col=mix(col,vec3(1.,.98,.82),.46*exp(-6.*d)+.88*(1.-smoothstep(.059,.061,d)));
 if(area>.5){
 float cloud=.5+.25*sin(n.x*14.+n.y*19.)+.16*cos(n.z*13.-n.y*27.);
 col=mix(vec3(.68,.78,.79),area>1.5?vec3(.17,.25,.32):vec3(.39,.52,.57),smoothstep(-.12,.32,n.y)*(.77+cloud*.32));
 if(area>1.5)col+=vec3(1.,.89,.62)*.53*exp(-9.*distance(n,vec3(0.,.23,-.97)));
 }
 gl_FragColor=vec4(col,1.);}`,
    }),
  )
  shared.add(sky)
  shared.add(new T.HemisphereLight(0xfffaff, 0xffdbbc, 1.85))
  const sun = new T.DirectionalLight(0xffedce, 2.42)
  shared.add(sun, sun.target)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, {
    left: -66,
    right: 66,
    top: 66,
    bottom: -66,
    near: 1,
    far: 260,
  })
  sun.shadow.normalBias = 0.065
  sun.shadow.bias = -0.00025
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ead6b2'
  ctx.fillRect(0, 0, 1024, 1024)
  for (let i = 0; i < 20000; i++) {
    ctx.fillStyle = rand() < 0.48 ? '#fffceb42' : '#a8896a26'
    ctx.fillRect(
      rand() * 1024,
      rand() * 1024,
      rand() * (i < 900 ? 70 : 7),
      rand() * 5,
    )
  }
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.repeat.set(36, 36)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  const floor = new T.Mesh(
    new T.PlaneGeometry(1800, 1800, 120, 120),
    new T.MeshStandardMaterial({ map: tex }),
  )
  // Concentrate one-metre grid samples around the salt mound.
  const { position, uv } = floor.geometry.attributes
  for (let i = 0; i < position.count; i++) {
    const edge = (t: number, offset: number) =>
      Math.abs(t) >= 60 ? Math.sign(t) * 900 : t + offset
    const x = edge(position.getX(i) / 15, -40),
      z = edge(-position.getY(i) / 15, 178)
    position.setXYZ(i, x, -z, height(x, z))
    uv.setXY(i, 0.5 + x / 1800, 0.5 - z / 1800)
  }
  floor.geometry.computeVertexNormals()
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)
  const road = testRoad(scene)
  const land = group(scene)
  for (const o of piers) {
    part(land, 0x97887b, o.x, 7, o.z, 4.85, 14, 35)
    for (const offset of [-14, 0, 14]) {
      part(land, 0xc9b199, o.x, 9.6, o.z + offset, 5, 19.2, 6)
      part(land, 0x3b4547, o.x, 20, o.z + offset, 5.05, 2, 6.05)
      for (const h of [4, 6, 16])
        part(land, 0xd65a2c, o.x, h, o.z + offset, 5.1, 1, 6.1)
      for (const x of [-1, 1])
        part(land, 0x473532, o.x + x, 21, o.z + offset, 0.23, 2, 0.23)
    }
  }
  for (const x of [-51, -29])
    for (let z = 148; z < 210; z += 3)
      part(
        land,
        0xea853e,
        x,
        height(x, z) + 0.065,
        z,
        0.45,
        0.09,
        2,
      ).rotation.x = (height(x, z - 1) - height(x, z + 1)) / 2
  const signs: T.Group[] = []
  for (const o of obstacles) {
    if (o.kind === 'wreck') continue
    const g = group(scene, o.x, 0, o.z)
    prop(g, o.kind, o.r)
    if (o.kind === 'tower') continue
    if (o.kind === 'sign') {
      signs.push(g)
      part(g, 0x372f30, 0, 11, 0, 5.3, 0.3, 0.32)
      for (const s of [-1, 1])
        part(g, 0xe7d4aa, s * 2, 11.35, 0, 0.35, 0.6, 0.35)
      continue
    }
    const shade = part(
      land,
      0x978773,
      o.x,
      height(o.x, o.z) + 0.035,
      o.z,
      o.r * 1.8,
      0.025,
      o.r * 1.25,
    )
    shade.castShadow = false
    g.rotation.y = o.kind === 'sign' ? 0 : rand() * 3
    g.rotation.z = o.kind === 'bus' ? 0.18 : 0
    g.updateMatrix()
    for (const m of [...g.children]) {
      m.applyMatrix4(g.matrix)
      land.add(m)
    }
    scene.remove(g)
  }
  const mesa = new T.CylinderGeometry(0.32, 0.6, 1, 7)
  for (let i = 0; i < 115; i++) {
    const t = i * 2.4,
      r = 380 + rand() * 180,
      w = 35 + rand() * 95,
      h = 18 + rand() * 80
    const x = Math.cos(t) * r,
      z = Math.sin(t) * r
    if (x > 0 && z > 0 && Math.hypot(x, z) - 0.6 * w < 399) continue
    part(land, 0x546e82, x, h * 0.34, z, w, h * 0.7, w, mesa)
    part(land, 0x8297a6, x, h * 0.74, z, w * 0.64, h * 0.48, w * 0.64, mesa)
    part(land, 0xe3dbca, x, h * 0.98, z, w * 0.38, 3, w * 0.38, mesa)
  }
  for (let i = 0; i < 1300; i++) {
    const x = rand() * 600 - 300,
      z = rand() * 600 - 300,
      r = 0.1 + rand() ** 4 * 1.25
    if (Math.abs(x) > 15 && !(x > 0 && z > 180))
      part(land, i % 2 ? 0xc69d79 : 0xfff1ca, x, 0.1, z, r, r * 0.6, r, mesa)
  }
  for (const s of [-1, 1])
    for (let i = -300; i < 300; i += 8) {
      part(land, 0xe0c29d, s * 6.4, 0.01, i, 3, 0.025, 7.92)
      part(land, 0xfffaf0, s * 12, 0.03, i, 0.32, 0.04, 4)
      for (const a of [0, 1])
        part(
          land,
          0xe88037,
          a ? i : s * 300,
          0.2,
          a ? s * 300 : i,
          a ? 6 : 1,
          0.4,
          a ? 1 : 6,
        )
    }
  batch(land)
  land.traverse((m) => {
    if (m instanceof T.InstancedMesh && m.geometry === mesa)
      m.castShadow = false
  })
  const clouds = group(scene)
  for (let i = 0; i < 46; i++) {
    const t = rand() * 6.28,
      x = Math.sin(t) * 285,
      z = Math.cos(t) * 285,
      y = 30 + rand() * 70
    for (let j = 0; j < 5; j++)
      part(
        clouds,
        0xfff8e9,
        x + j * 9,
        y + rand() * 6,
        z,
        28 + rand() * 42,
        2 + rand() * 8,
        22,
        mesa,
      )
  }
  batch(clouds)
  clouds.children.forEach((m) => (m.castShadow = false))
  const yard = group(scene, C.yard.x, 0.13, C.yard.z)
  ring(yard, -0xff9b1b, 0, C.yardRange, 0.34)
  for (const x of [-17, 17])
    for (let i = 0; i < 8; i++)
      part(
        yard,
        i % 2 ? 0x934b31 : 0x57636a,
        x,
        rand() * 2,
        rand() * 12 - 6,
        4,
        2,
        3,
      ).rotation.z = rand()
  const dust = new T.InstancedMesh(
    new T.DodecahedronGeometry(1),
    new T.MeshBasicMaterial({
      color: 0xffefd1,
      transparent: true,
      opacity: 0.23,
      depthWrite: false,
    }),
    C.dust,
  )
  scene.add(dust)
  dust.frustumCulled = false
  const obj = new T.Object3D()
  return (
    p: T.Vector3,
    time: number,
    speed: number,
    yaw: number,
    camera: T.Camera,
    salvaged: boolean,
    training: boolean,
    quality: number,
    area: number,
  ) => {
    road.visible = !training
    yard.visible = !salvaged
    sky.position.copy(camera.position)
    sky.material.uniforms.area.value = area
    sun.color.setHex(area ? 0xd2e2eb : 0xffdeb0)
    sun.intensity = area ? 1.85 : 2.72
    const size = [768, 1536, 2048][quality],
      step = 132 / size
    if (sun.shadow.mapSize.x !== size) {
      sun.shadow.map?.dispose()
      sun.shadow.map = null
      sun.shadow.mapSize.set(size, size)
    }
    sun.target.position.set(
      Math.round(p.x / step) * step,
      0,
      Math.round(p.z / step) * step,
    )
    sun.position.set(30, 57, -118).add(sun.target.position)
    signs.forEach((s, i) => (s.rotation.z = 0.023 * Math.sin(time * 1.8 + i)))
    clouds.visible = quality > 0
    dust.count = area ? 0 : [52, 108, C.dust][quality]
    for (let i = 0; i < dust.count; i++) {
      const t = (time * 0.65 + i * 0.618) % 1
      if (i < dust.count - 32) {
        obj.position.set(
          ((i * 37 + time * 6) % 340) - 170,
          1 + Math.sin(i + time),
          ((i * 113) % 560) - 280,
        )
        obj.scale.set(5, 0.35, 1.1)
      } else {
        const x = (i % 2 ? 1 : -1) * 6 + Math.sin(i) * t * 4,
          z = 11 + t * 14
        obj.position.set(
          p.x + x * Math.cos(yaw) - z * Math.sin(yaw),
          p.y + 1 + t * 3,
          p.z + z * Math.cos(yaw) + x * Math.sin(yaw),
        )
        obj.scale.setScalar(Math.sin(t * Math.PI) * Math.abs(speed) * 0.27)
      }
      dust.setMatrixAt(i, (obj.updateMatrix(), obj.matrix))
    }
    if (dust.count) dust.instanceMatrix.needsUpdate = true
    return dust.count
  }
}
