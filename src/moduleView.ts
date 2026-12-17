import * as T from 'three'
import { direction, proposal, type Kind } from './deck.ts'
import type { fortress } from './models.ts'
import type { Game } from './state.ts'

// Share geometry across placements, keeping translucent copies out of committed models.
export function moduleView(ship: ReturnType<typeof fortress>) {
  const pools = new Map<string, T.Group[]>()
  const kinds = ['turret', 'generator', 'shield'] as const
  for (const k of kinds) pools.set(k, [ship[k]])
  function acquire(kind: Exclude<Kind, 'core'>, ghost: boolean) {
    const key = kind + (ghost ? 'Ghost' : '')
    const pool = pools.get(key) || []
    let model = pool.find((m) => !m.visible)
    if (!model) {
      model = ship[kind].clone()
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
  }
  return (g: Game) => {
    for (const pool of pools.values()) for (const m of pool) m.visible = false
    const e = g.editor,
      deck = e?.draft || g.deck
    const hover = e?.op && e.hover ? proposal(e, e.hover) : null
    for (const p of deck)
      place(p.kind, p.cell, p.cell === e?.op?.from, g.practice)
    if (e?.op && e.hover && hover && !hover.reason) {
      place(e.op.kind, e.hover, true, true)
      return direction(hover.deck)
    }
    return e ? direction(deck) : g.side
  }
}
