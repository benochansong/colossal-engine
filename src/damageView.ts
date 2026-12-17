import * as T from 'three'
import { C } from './config.ts'
import { local, type Item } from './deck.ts'

// A fixed effect pool is shared by all occupied cells, independent of hit count.
export function damageView(parent: T.Group) {
  const soot = new T.MeshStandardMaterial({ color: 0x20262a, roughness: 1 })
  const original = new Map<T.Mesh, T.Material>()
  const smoke = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({
      color: 0x403831,
      transparent: true,
      opacity: 0.57,
      depthWrite: false,
    }),
    45,
  )
  const scars = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ color: 0x62594d }),
    27,
  )
  smoke.frustumCulled = scars.frustumCulled = false
  smoke.renderOrder = 4
  parent.add(smoke, scars)
  const node = new T.Object3D()
  function stamp(mesh: T.InstancedMesh) {
    node.updateMatrix()
    mesh.setMatrixAt(mesh.count++, node.matrix)
    mesh.instanceMatrix.needsUpdate = true
  }
  return {
    reset() {
      for (const [obj, mat] of original) obj.material = mat
      original.clear()
      smoke.count = scars.count = 0
    },
    show(p: Item, model: T.Group, t: number) {
      if (p.hp >= C.moduleHP) return
      if (!p.hp)
        model.traverse((m) => {
          if (m instanceof T.Mesh) {
            original.set(m, m.material)
            m.material = soot
          }
        })
      const { x, z } = local(p.cell)
      const h = {
        generator: 8.44,
        turret: 7.48,
        shield: 7.4,
        crane: 6.8,
        drone: 6.8,
        core: 12,
      }[p.kind]
      for (let j = 0; j < 3; j++) {
        node.position.set(
          x - 0.7 + j * 0.55,
          h,
          z + (p.kind === 'drone' || p.kind === 'crane' ? 1.75 : 0),
        )
        node.rotation.set(0, -0.5, 0)
        node.scale.set(0.19, 0.11, 1.6 - j * 0.34)
        stamp(scars)
      }
      if (p.hp > C.critical) return
      for (let i = 0; i < 5; i++) {
        const f = (t * 0.52 + i * 0.2) % 1
        node.position.set(x + f * Math.sin(i + t), h + f * 10, z + f * 4)
        node.rotation.set(i, t * 0.8, f * 2)
        node.scale.setScalar((0.95 + f * 2.1) * Math.sin(Math.PI * f))
        stamp(smoke)
      }
    },
  }
}
