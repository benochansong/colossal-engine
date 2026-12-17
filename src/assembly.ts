import { reconcile } from './power.ts'
import { tell, type Game } from './state.ts'
import { parts, begin, clear, direction, evaluate, same, undo } from './deck.ts'
export function openDeck(g: Game) {
  if (g.mode !== (g.practice ? 'preview' : 'drive')) return
  if (!g.practice) {
    if (g.engaged) return tell(g, '교전 개시 후 조립 잠김')
    if (!g.salvaged) return tell(g, '폐차장에서 고철을 먼저 회수하세요')
  }
  g.bus.panel = false
  g.service = false
  g.selected = 'B2'
  g.editor = begin(g.deck, g.scrap, g.practice, g.circuits)
  g.mode = 'build'
  g.notice = 0
}
export function close(g: Game) {
  g.editor = undefined
  g.mode = g.practice ? 'preview' : 'drive'
  g.notice = 0
}
export function cancel(g: Game) {
  const e = g.editor
  if (!e) return
  if (!same(e.base, e.draft)) e.dialog = 'discard'
  else close(g)
}
export function editorKey(g: Game, key: string) {
  const e = g.editor
  if (!e) return
  if (key === 'Undo') undo(e)
  if (key === 'Escape') {
    if (e.dialog) e.dialog = undefined
    else if (e.op || e.selected) clear(e)
    else cancel(g)
  }
}
export function apply(g: Game) {
  const e = g.editor
  if (!e || g.mode !== 'build' || e.dialog || same(e.base, e.draft)) return
  if (
    e.free !== g.practice ||
    (!g.practice && (!g.salvaged || g.engaged)) ||
    !same(e.base, g.deck) ||
    e.balance !== g.scrap ||
    e.circuits !== g.circuits
  ) {
    e.message = '상태가 바뀌었습니다. 다시 열어 주세요'
    return
  }
  const next = evaluate(e)
  if (next.reason) {
    e.message = next.reason
    return
  }
  if (!g.practice)
    for (const item of next.deck)
      if (!g.deck.some((old) => old.id === item.id))
        g.crafted.push(parts[item.kind].name)
  g.circuits = next.circuits
  const hadShield = g.side
  g.deck = structuredClone(next.deck)
  g.scrap = next.scrap
  g.side = direction(g.deck)
  reconcile(g, !!e.resetAt)
  close(g)
  if (!g.practice)
    tell(
      g,
      hadShield && !g.side ? '방어막 철거 · 고철 환급' : '갑판 변경 적용',
      'collect',
    )
}
