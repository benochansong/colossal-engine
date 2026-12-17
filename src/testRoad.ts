import { signText } from './i18n.ts'
import * as T from 'three'
import { batch, group, part, ring } from './models.ts'
import { course as c, roadNames } from './config.ts'
import { slab } from './course.ts'

export function testRoad(scene: T.Scene) {
  const set = group(scene),
    bay = group(set, 0, 0, c.z)
  ring(bay, -0x52dad3, 0.11, c.garage, 0.105)
  for (let i = 0; i < 40; i++) {
    const a = (i * Math.PI) / 20
    part(
      bay,
      0x207b80,
      23.9 * Math.sin(a),
      0.06,
      23.9 * Math.cos(a),
      2,
      0.09,
      1.35,
    ).rotation.y = a
  }
  batch(bay)
  for (const [start, end, color] of [
    [25, 90, 0xfff2d3],
    [90, 160, 0xd48842],
    [160, 246, 0x927e74],
  ]) {
    const geo = new T.PlaneGeometry(end - start, 32, end - start, 16)
    const pos = geo.attributes.position
    for (let i = 0; i < pos.count; i++) {
      const x = start + (end - start) / 2 + pos.getX(i),
        z = c.z - pos.getY(i)
      pos.setXYZ(i, x, slab(x, z) + 0.025, z)
    }
    geo.computeVertexNormals()
    const m = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ color, side: T.DoubleSide }),
    )
    m.receiveShadow = true
    set.add(m)
  }
  for (let x = 25; x < 245; x += 5) {
    for (const z of [204, 236]) part(set, 0x235961, x, 0.06, z, 3, 0.08, 0.46)
    part(set, 0xe49037, x, 0.05, 264, 2.5, 0.08, 0.4)
  }
  for (let i = 0; i < 105; i++)
    part(
      set,
      0xe8ac64,
      91 + ((i * 13.17) % 68),
      0.054,
      205 + ((i * 7.67) % 30),
      0.14,
      0.03,
      1 + (i % 5),
    ).rotation.y = 0.33
  for (let x = 160; x < 244; x += 12)
    for (let j = 0; j < 4; j++) {
      const z = 208 + j * 8
      part(set, 0x4f4a45, x + 10, 0.056, z, 0.22, 0.05, 8.4).rotation.y =
        (j % 2 ? 1 : -1) * 0.16
      if (x < 244)
        part(
          set,
          0x625751,
          x + 5,
          slab(x + 5, z) + 0.046,
          z + 2,
          6,
          0.04,
          0.18,
        ).rotation.y = 0.15
    }
  function sign(x: number, z: number, text: string, yaw: number) {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 128
    const ctx = canvas.getContext('2d')!
    ctx.fillStyle = '#15353e'
    ctx.fillRect(0, 0, 512, 128)
    ctx.fillStyle = '#ffb543'
    ctx.fillRect(0, 0, 15, 128)
    ctx.font = 'bold 49px sans-serif'
    ctx.textAlign = 'center'
    const tex = new T.CanvasTexture(canvas)
    signText(tex, ctx, text, 260, 82, 482)
    tex.colorSpace = T.SRGBColorSpace
    const m = new T.Mesh(
      new T.PlaneGeometry(13, 3.25),
      new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide }),
    )
    m.position.set(x, 6, z)
    m.rotation.y = yaw
    set.add(m)
    part(set, 0x495357, x, 2.2, z, 0.55, 4.5, 0.55)
  }
  sign(17, 199, 'G 정비소　→ 시험로', -0.35)
  sign(255, 243, '복귀로　→', -1.57)
  for (const [i, x] of c.gates.entries()) {
    if (!(i % 2))
      sign(x, 200, '0' + (i / 2 + 1) + '   ' + roadNames[i / 2], -1.22)
    for (let j = -15; j <= 15; j += 2)
      part(
        set,
        i % 2 ? 0xfff2cf : 0x276068,
        x,
        slab(x, c.z + j) + 0.075,
        c.z + j,
        0.75,
        0.06,
        1.8,
      )
  }
  batch(set)
  return set
}
