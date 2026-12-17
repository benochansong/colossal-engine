import { C } from './config.ts'
export const parts = {
  crane: { name: '회수 크레인', cost: 15, circuits: 0, use: 1, supply: 0 },
  drone: { name: '정비 드론', cost: 25, circuits: 1, use: 2, supply: 0 },
  core: { circuits: 0, name: '온실 코어', cost: 0, use: 0, supply: 0 },
  shield: {
    circuits: 0,
    name: '측면 방어막',
    cost: C.cost,
    use: C.shield,
    supply: 0,
  },
  generator: {
    circuits: 0,
    name: '발전기',
    cost: C.generatorCost,
    use: 0,
    supply: C.power,
  },
  turret: {
    circuits: 0,
    name: '자동 포탑',
    cost: C.turretCost,
    use: C.turret,
    supply: 0,
  },
}
export type Kind = keyof typeof parts
export type Item = {
  id: string
  kind: Kind
  cell: string
  paid: number
  hp: number
  paidCircuits?: number
}
export type Deck = Item[]
export const cells = Array.from(
  { length: C.rows * C.columns },
  (_, i) =>
    String.fromCharCode(65 + (i % C.columns)) + (1 + Math.floor(i / C.columns)),
)
export function initial(): Deck {
  return [
    { id: 'base-turret', kind: 'turret', cell: 'B1', paid: 0, hp: C.moduleHP },
    { id: 'base-core', kind: 'core', cell: 'B2', paid: 0, hp: C.hp },
    {
      id: 'base-generator',
      kind: 'generator',
      cell: 'B3',
      paid: 0,
      hp: C.moduleHP,
    },
  ]
}
export function direction(deck: Deck) {
  const s = deck.find((i) => i.kind === 'shield')?.cell
  return s === 'A2' ? -1 : s === 'C2' ? 1 : 0
}
export type Settings = {
  attack: boolean
  off: string[]
  outputs: Record<string, number>
}
export const defaults = (): Settings => ({
  attack: false,
  off: [],
  outputs: {},
})
export function intrinsic(p: Item) {
  return p.hp === 0 ? 0 : p.hp <= C.critical ? C.reduced : parts[p.kind].supply
}
export function local(cell: string) {
  return { x: (cell.charCodeAt(0) - 66) * 6, z: (Number(cell[1]) - 2) * 8 }
}
export type Status = '파손' | '가동' | '전력 대기' | '수동 꺼짐'
export function allocate(deck: Deck, settings = defaults(), design = false) {
  const { attack, off, outputs } = settings
  const generators = deck
    .filter((p) => parts[p.kind].supply)
    .map((p) => {
      const cap = outputs[p.id] ?? parts[p.kind].supply
      return {
        ...p,
        cap,
        output: design ? parts[p.kind].supply : Math.min(cap, intrinsic(p)),
      }
    })
  const supply = generators.reduce((sum, p) => sum + p.output, 0)
  const rank = (p: Item) =>
    p.kind === 'drone'
      ? 3
      : p.kind === 'crane'
        ? 4
        : p.kind === 'shield'
          ? attack
            ? 2
            : 0
          : (p.paid ? 1 : 0) + (attack ? 0 : 1)
  const order = (p: Item) => Number(p.id.split('-')[1]) || 0
  let used = 0,
    demand = 0
  const consumers = deck
    .filter((p) => parts[p.kind].use)
    .sort(
      (a, b) =>
        rank(a) - rank(b) || order(a) - order(b) || a.id.localeCompare(b.id),
    )
    .map((p, i) => {
      const broken = !design && p.hp === 0,
        requested = !broken && !off.includes(p.id),
        cost = parts[p.kind].use
      const status: Status = broken
        ? '파손'
        : !requested
          ? '수동 꺼짐'
          : used + cost <= supply
            ? '가동'
            : '전력 대기'
      if (requested) demand += cost
      if (status === '가동') used += cost
      return { ...p, requested, cost, status, priority: i + 1 }
    })
  return {
    consumers,
    generators,
    supply,
    demand,
    used,
    shortage: demand - used,
  }
}
export function totals(deck: Deck) {
  const { supply, demand } = allocate(deck, defaults(), true)
  return {
    supply,
    use: demand,
    circuits: deck.reduce((sum, p) => sum + (p.paidCircuits ?? 0), 0),
    paid: deck.reduce((sum, p) => sum + p.paid, 0),
  }
}
export type Operation = { kind: Kind; from?: string }
export type Editor = {
  free: boolean
  base: Deck
  circuits: number
  balance: number
  draft: Deck
  resetAt?: number
  history: Deck[]
  op?: Operation
  selected?: string
  hover?: string
  message: string
  dialog?: 'reset' | 'discard'
}
export function begin(
  base: Deck,
  balance: number,
  free: boolean,
  circuits = 0,
): Editor {
  return {
    base: structuredClone(base),
    draft: structuredClone(base),
    balance,
    circuits,
    free,
    history: [],
    message: '',
    op: !free && !direction(base) ? { kind: 'shield' } : undefined,
  }
}
export function same(a: Deck, b: Deck) {
  return (
    a.length === b.length &&
    a.every((p) =>
      b.some(
        (q) =>
          q.id === p.id &&
          p.cell === q.cell &&
          p.kind === q.kind &&
          p.paid === q.paid &&
          p.paidCircuits === q.paidCircuits,
      ),
    )
  )
}
export function evaluate(e: Editor, deck = e.draft) {
  const { use, supply, paid, circuits: spent } = totals(deck)
  // The difference of paid totals cancels every retained item, including moves.
  const base = totals(e.base),
    scrap = e.balance + base.paid - paid,
    circuits = e.circuits + base.circuits - spent
  let reason = ''
  const ids = new Set<string>(),
    occupied = new Set<string>()
  for (const p of deck) {
    const old = e.base.find((i) => i.id === p.id)
    if (!cells.includes(p.cell)) {
      reason = '잘못된 갑판 좌표입니다'
      break
    }
    if (occupied.has(p.cell)) {
      reason = '이미 사용 중인 칸입니다'
      break
    }
    if (
      ids.has(p.id) ||
      !p.id ||
      (p.paidCircuits ?? 0) !==
        (old ? (old.paidCircuits ?? 0) : parts[p.kind].circuits) ||
      (old
        ? old.kind !== p.kind || old.paid !== p.paid
        : !p.paid || p.paid !== parts[p.kind].cost)
    ) {
      reason = '부품 소유 정보를 확인하세요'
      break
    }
    if (!e.free && p.paid && p.kind !== 'shield') {
      if (p.kind === 'turret') {
        reason = '추가 포탑은 자유 설계 전용입니다'
        break
      }
      if (!['A1', 'A3', 'C1', 'C3'].includes(p.cell)) {
        reason = '보조 장비는 모서리 칸에 설치하세요'
        break
      }
    }
    if (p.kind === 'shield' && !['A2', 'C2'].includes(p.cell)) {
      reason = '방어막은 A2 또는 C2에만 설치할 수 있습니다'
      break
    }
    ids.add(p.id)
    occupied.add(p.cell)
  }
  for (const fixed of initial()) {
    const item = deck.find((p) => p.id === fixed.id)
    if (
      !item ||
      item.kind !== fixed.kind ||
      ((!e.free || item.kind === 'core') && item.cell !== fixed.cell)
    )
      reason =
        fixed.kind === 'core'
          ? '코어는 고정되어 있습니다'
          : '기본 지급 부품은 유지해야 합니다'
  }
  if (deck.filter((p) => p.kind === 'shield').length > 1)
    reason = '방어막은 한 개만 설치할 수 있습니다'
  for (const kind of ['generator', 'drone', 'crane'] as const) {
    if (kind === 'generator' && e.free) continue
    if (deck.filter((p) => p.kind === kind && p.paid).length > 1)
      reason = parts[kind].name + ' 추가는 한 개까지 가능합니다'
  }
  const reserve = !e.free && !direction(deck) && deck.some((p) => p.paid)
  const need = (reserve ? parts.shield.cost : 0) - scrap
  const overload = use + (reserve ? parts.shield.use : 0) - supply
  if (!reason) {
    const missing = []
    if (need > 0)
      missing.push(
        '고철 ' + need + ' 부족' + (reserve ? ' (방어막 20 예약)' : ''),
      )
    if (circuits < 0) missing.push('회로 ' + -circuits + ' 부족')
    if (overload > 0)
      missing.push(
        '전력 ' +
          overload +
          ' 부족' +
          (!e.free ? ' · 추가 발전기를 먼저 설치하세요' : ''),
      )
    reason = missing.join(' · ')
  }
  return { deck, scrap, circuits, use, supply, reason }
}
export function proposal(e: Editor, cell: string) {
  const op = e.op
  if (!op) return evaluate(e)
  const occupied = e.draft.find((p) => p.cell === cell)
  if (occupied)
    return {
      ...evaluate(e),
      reason:
        cell === op.from
          ? '원래 칸 · 이동 해제'
          : occupied.kind === 'core'
            ? '코어는 고정되어 있습니다'
            : '이미 사용 중인 칸입니다',
    }
  if (op.from)
    return evaluate(
      e,
      e.draft.map((p) => (p.cell === op.from ? { ...p, cell } : p)),
    )
  const seq =
    1 +
    Math.max(
      0,
      ...[...e.base, ...e.draft].map((p) => Number(p.id.split('-')[1]) || 0),
    )
  return evaluate(e, [
    ...e.draft,
    {
      id: 'extra-' + seq,
      cell,
      kind: op.kind,
      hp: C.moduleHP,
      paid: parts[op.kind].cost,
      paidCircuits: parts[op.kind].circuits,
    },
  ])
}
export function clear(e: Editor) {
  e.op = undefined
  e.selected = undefined
  e.hover = undefined
  e.message = ''
  e.dialog = undefined
}
function record(e: Editor, next: ReturnType<typeof evaluate>) {
  if (next.reason) {
    e.message = next.reason
    return false
  }
  if (same(e.draft, next.deck)) return false
  e.history.push(e.draft)
  e.draft = next.deck
  clear(e)
  return true
}
export function choose(e: Editor, cell: string) {
  if (e.dialog) return
  if (e.op) {
    if (e.op.from === cell) return clear(e)
    record(e, proposal(e, cell))
    return
  }
  clear(e)
  if (e.draft.some((p) => p.cell === cell)) e.selected = cell
  else e.message = '먼저 부품을 선택하세요'
}
export function move(e: Editor) {
  const p = e.draft.find((i) => i.cell === e.selected)
  if (!p || e.dialog) return
  if (p.kind === 'core' || (!e.free && !p.paid)) {
    e.message =
      p.kind === 'core'
        ? '코어는 고정되어 있습니다'
        : '첫 출격 기본 부품은 고정입니다'
    return
  }
  clear(e)
  e.op = { kind: p.kind, from: p.cell }
}
export function remove(e: Editor) {
  if (!e.dialog)
    record(
      e,
      evaluate(
        e,
        e.draft.filter((i) => i.cell !== e.selected),
      ),
    )
}
export function undo(e: Editor) {
  if (e.dialog) return
  const prev = e.history.pop()
  if (prev) {
    clear(e)
    e.draft = prev
    if (e.resetAt && e.history.length < e.resetAt) e.resetAt = undefined
  }
}
export function resetDraft(e: Editor) {
  if (e.free && e.dialog === 'reset') {
    clear(e)
    if (record(e, evaluate(e, initial()))) e.resetAt = e.history.length
  }
}
