import * as T from 'three'
import { C } from './config.ts'
import { height as ground } from './motion.ts'
import type { Game } from './state.ts'
export function tracks(scene: T.Scene) {
  const marks = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshBasicMaterial({ color: 0xc69f77 }),
    C.marks,
  )
  marks.frustumCulled = false
  marks.count = 0
  scene.add(marks)
  const obj = new T.Object3D(),
    last = [0, 0]
  const up = new T.Vector3(0, 1, 0),
    normal = new T.Vector3()
  let cursor = 0,
    lastStep = 0,
    gear: Game['gear'] | undefined
  return (g: Game, belt: T.InstancedMesh, wheels: T.Group[]) => {
    const height = (x: number, z: number) =>
      ground(
        x,
        z,
        g.north.active ? 'north' : g.port.active ? 'port' : g.training,
      )
    if (gear !== g.gear) {
      gear = g.gear
      marks.material.color.setHex(g.port.active ? 0x325465 : 0xc69f77)
      lastStep = 0
      marks.count = cursor = last[0] = last[1] = 0
    }
    if (g.kind === 'leg') {
      if (g.gear.steps !== lastStep) {
        for (const f of g.gear.feet)
          if (f.stamp > lastStep) {
            obj.position.set(f.x, height(f.x, f.z) + 0.064, f.z)
            obj.rotation.set(0, -g.yaw, 0)
            obj.scale.set(2.25, 0.038, 2.45)
            obj.updateMatrix()
            marks.setMatrixAt(cursor, obj.matrix)
            cursor = (cursor + 1) % C.marks
            marks.count = Math.min(C.marks, marks.count + 1)
            marks.instanceMatrix.needsUpdate = true
          }
        lastStep = g.gear.steps
      }
      return
    }
    for (const w of wheels)
      w.rotation.x = -(w.position.x < 0 ? g.left : g.right) / 1.8
    for (let side = 0; side < 2; side++) {
      const travel = side ? g.right : g.left,
        x = ((side ? 1 : -1) * C.gauge) / 2
      const arc = Math.PI * 1.8,
        length = 44 + arc * 2
      for (let i = 0; g.kind === 'track' && i < 66; i++) {
        const u = ((((i * length) / 66 + travel) % length) + length) % length
        const t =
          u < 22
            ? 0
            : u < 22 + arc
              ? (u - 22) / 1.8
              : u < 44 + arc
                ? Math.PI
                : Math.PI + (u - 44 - arc) / 1.8
        const z =
          u < 22
            ? u - 11
            : u < 22 + arc
              ? 11 + 1.8 * Math.sin(t)
              : u < 44 + arc
                ? 33 + arc - u
                : -11 + 1.8 * Math.sin(t)
        obj.position.set(x, 2 - 1.8 * Math.cos(t), z)
        obj.scale.set(4, 0.4, 0.69)
        obj.rotation.set(-t, 0, 0)
        obj.updateMatrix()
        belt.setMatrixAt(i + 66 * side, obj.matrix)
      }
      if (Math.abs(travel - last[side]) < 0.68) continue
      last[side] = travel
      const X = g.p.x + x * Math.cos(g.yaw),
        Z = g.p.z + x * Math.sin(g.yaw)
      const slopeX = (height(X + 1, Z) - height(X - 1, Z)) / 2,
        slopeZ = (height(X, Z + 1) - height(X, Z - 1)) / 2
      obj.position.set(X, height(X, Z) + 0.045, Z)
      obj.scale.set(
        g.kind === 'wheel' ? 2.15 : 3.7,
        0.035,
        g.kind === 'wheel' ? 0.67 : 0.51,
      )
      obj.quaternion.setFromUnitVectors(
        up,
        normal.set(-slopeX, 1, -slopeZ).normalize(),
      )
      obj.rotateY(
        -g.yaw + (g.kind === 'wheel' ? g.gear.slide - g.gear.steer * 0.08 : 0),
      )
      obj.updateMatrix()
      marks.setMatrixAt(cursor, obj.matrix)
      cursor = (cursor + 1) % C.marks
      marks.count = Math.min(C.marks, marks.count + 1)
      marks.instanceMatrix.needsUpdate = true
    }
    belt.instanceMatrix.needsUpdate = true
  }
}
