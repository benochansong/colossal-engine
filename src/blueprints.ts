import {
  begin,
  clear,
  evaluate,
  initial,
  parts,
  same,
  type Deck,
  type Editor,
  type Kind,
} from './deck.ts'
import { C } from './config.ts'

export type Layout = { kind: Kind; cell: string }[]
export type Plan = { name: string; layout: Layout }
export const layout = (deck: Deck): Layout =>
  deck.map(({ kind, cell }) => ({ kind, cell }))
const shield: Layout = [...layout(initial()), { cell: 'A2', kind: 'shield' }]
const field: Layout = [
  ...shield,
  { cell: 'A3', kind: 'generator' },
  { cell: 'C3', kind: 'drone' },
]
export const templates: Plan[] = [
  { name: '측면 방어형', layout: shield },
  { name: '현장 정비형', layout: field },
  { name: '온실 호송형', layout: [...field, { cell: 'C1', kind: 'crane' }] },
]
// Rebuild from owned equipment, never from the donor's purchase or health data.
export function proposalFor(e: Editor, design: Layout) {
  let seq = Math.max(
    0,
    ...[...e.base, ...e.draft].map((p) => Number(p.id.split('-')[1]) || 0),
  )
  const pool = [...e.base]
  const deck: Deck = design.map(({ kind, cell }) => {
    const i = pool.findIndex(
      (p) => p.kind === kind && (!p.paid ? p.cell === cell : true),
    )
    if (i >= 0) return { ...pool.splice(i, 1)[0], cell }
    return {
      kind,
      cell,
      id: 'extra-' + ++seq,
      paid: parts[kind].cost,
      paidCircuits: parts[kind].circuits,
      hp: C.moduleHP,
    }
  })
  const next = evaluate(e, deck)
  const changes = deck.flatMap((p) => {
    const was = e.base.find((q) => q.id === p.id)
    return !was
      ? ['신규 ' + p.cell + ' ' + parts[p.kind].name]
      : was.cell !== p.cell
        ? ['이동 ' + was.cell + '→' + p.cell]
        : []
  })
  for (const item of pool)
    changes.push('철거 ' + item.cell + ' ' + parts[item.kind].name)
  return { ...next, changes }
}
export function validLayout(design: Layout) {
  return (
    Array.isArray(design) &&
    design.length >= 3 &&
    design.length <= 9 &&
    design.every(
      (p) =>
        p &&
        Object.keys(p).length === 2 &&
        typeof p.kind === 'string' &&
        Object.hasOwn(parts, p.kind) &&
        typeof p.cell === 'string',
    ) &&
    !proposalFor(begin(initial(), 90, false, 1), design).reason
  )
}
export function loadPlan(e: Editor, design: Layout) {
  if (e.dialog || e.free || !validLayout(design)) return false
  const next = proposalFor(e, design)
  if (!same(next.deck, e.draft)) {
    e.history.push(e.draft)
    e.draft = next.deck
  }
  clear(e)
  e.message = next.reason || next.changes.join(' · ') || '현재 갑판과 같습니다'
  return true
}
