import { rig, animateRig } from './equipmentView.ts'
import { damageView } from './damageView.ts'
import { C } from './config.ts'
import * as T from 'three'
import { direction, proposal, type Kind } from './deck.ts'
import type { fortress } from './models.ts'
import type { Game } from './state.ts'

// Share geometry across placements, keeping translucent copies out of committed models.
export function moduleView(ship: ReturnType<typeof fortress>) {
  const damage = damageView(ship.deck)
  const normal = new T.MeshBasicMaterial({ color: 0x65ffdc })
  const dim = new T.MeshBasicMaterial({ color: 0x263338 })
  const amber = new T.MeshBasicMaterial()
  const outline = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry(3.05, 2.05, 5.05)),
    new T.LineBasicMaterial({ color: 0xc4cdd0 }),
  )
  outline.visible = false
  ship.deck.add(outline)
  const gray = new T.MeshStandardMaterial({ color: 0x73818a })
  const saved = new WeakMap<T.Mesh, T.Material>()
  const pools = new Map<string, T.Group[]>()
  const templates = { ...ship, ...rig(ship.deck) }
  const kinds = ['turret', 'generator', 'shield', 'crane', 'drone'] as const
  for (const k of kinds) pools.set(k, [templates[k]])
  function acquire(kind: Exclude<Kind, 'core'>, ghost: boolean) {
    const key = kind + (ghost ? 'Ghost' : '')
    const pool = pools.get(key) || []
    let model = pool.find((m) => !m.visible)
    if (!model) {
      model = templates[kind].clone()
      model.children.forEach((m, i) => {
        const original = templates[kind].children[i]
        if (
          m instanceof T.Mesh &&
          original instanceof T.Mesh &&
          saved.has(original)
        )
          m.material = saved.get(original)
      })
      if (ghost)
        model.traverse((m) => {
          if (m instanceof T.Mesh) {
            m.material = m.material.clone()
            m.material.transparent = true
            m.material.opacity = 0.38
            m.material.depthWrite = false
            m.castShadow = false
          }
        })
      ship.deck.add(model)
      pool.push(model)
      pools.set(key, pool)
    }
    model.visible = true
    return model
  }
  function place(kind: Kind, cell: string, ghost = false, compact = false) {
    if (kind === 'core') return
    const model = acquire(kind, ghost)
    const x = (cell.charCodeAt(0) - 66) * 6,
      z = (Number(cell[1]) - 2) * 8
    model.position.set(x, kind === 'generator' ? 0 : 5, z)
    model.rotation.y = 0
    model.scale.set(
      kind === 'generator' && compact ? 0.48 : 1,
      1,
      kind === 'turret' && compact ? 0.78 : 1,
    )
    return model
  }
  return (g: Game) => {
    damage.reset()
    for (const pool of pools.values()) for (const m of pool) m.visible = false
    const e = g.editor,
      deck = e?.draft || g.deck
    const hover = e?.op && e.hover ? proposal(e, e.hover) : null
    outline.visible = false
    const grid = g.bus.grid
    const phase = g.practice ? performance.now() * 0.001 : g.time
    amber.color
      .setHex(0xffaa19)
      .multiplyScalar(0.64 + 0.36 * Math.cos(phase * 4))
    for (const p of deck) {
      const model = place(
        p.kind,
        p.cell,
        p.cell === e?.op?.from,
        g.practice ||
          deck.length > 4 ||
          deck.some((i) => i.paid && i.kind !== 'shield'),
      )
      if (!model || p.cell === e?.op?.from) continue
      if (p.kind === 'generator') {
        const output = e
          ? C.power
          : grid.generators.find((x) => x.id === p.id)?.output
        for (const lamp of model.children)
          if (lamp instanceof T.Mesh && lamp.name === 'output')
            lamp.material = output === C.power ? normal : output ? amber : dim
      } else {
        const on =
          e || grid.consumers.some((c) => c.id === p.id && c.status === '가동')
        if (p.kind === 'drone' || p.kind === 'crane') animateRig(g, model, !!on)
        if (!on && p.kind === 'shield') {
          outline.position.copy(model.position)
          outline.position.y += 1
          outline.visible = true
        }
        for (const m of model.children)
          if (m instanceof T.Mesh) {
            if (!saved.has(m)) saved.set(m, m.material)
            m.material = on
              ? saved.get(m)
              : m === model.children[0]
                ? gray
                : dim
          }
      }
      if (!e) damage.show(p, model, phase)
    }
    if (e?.op && e.hover && hover && !hover.reason) {
      place(e.op.kind, e.hover, true, true)
      return direction(hover.deck)
    }
    return e ? direction(deck) : g.side
  }
}
