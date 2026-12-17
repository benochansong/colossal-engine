import { source, display } from './i18n.ts'
import { apply, cancel, close, openDeck } from './assembly.ts'
import { type Game } from './state.ts'
import {
  initial,
  cells,
  choose,
  clear,
  evaluate,
  move,
  parts,
  proposal,
  remove,
  resetDraft,
  same,
  totals,
  undo,
} from './deck.ts'
const el = (id: string) => document.getElementById(id)!
const button = (id: string) => el(id) as HTMLButtonElement
const label = (id: string, value: string) => {
  if (source(el(id)) !== value) el(id).textContent = value
}
const types = ['shield', 'generator', 'turret', 'crane', 'drone'] as const
export function editorUI(g: Game) {
  el('editAgain').onclick = () => openDeck(g)
  el('cancel').onclick = () => cancel(g)
  el('install').onclick = () => apply(g)
  el('move').onclick = () => move(g.editor!)
  el('remove').onclick = () => remove(g.editor!)
  el('undo').onclick = () => undo(g.editor!)
  el('restore').onclick = () => (g.editor!.dialog = 'reset')
  el('stay').onclick = () => (g.editor!.dialog = undefined)
  el('yes').onclick = () => {
    if (g.editor?.dialog === 'discard') close(g)
    else if (g.editor) resetDraft(g.editor)
  }
  for (const kind of types) {
    const b = document.createElement('button'),
      def = parts[kind]
    b.id = kind
    b.innerHTML =
      '<b>' +
      def.name +
      '</b><span>고철 ' +
      def.cost +
      (def.circuits ? ' · 회로 ' + def.circuits : '') +
      '　 ·　 ' +
      (def.use ? '소비 ' + def.use : '공급 ' + def.supply) +
      '</span>'
    b.onclick = () => {
      const e = g.editor!
      const toggle = e.op?.kind === kind && !e.op.from
      clear(e)
      if (!toggle) e.op = { kind }
    }
    el('cards').append(b)
  }
  for (const cell of cells) {
    const b = document.createElement('button')
    b.id = cell
    b.innerHTML = '<b></b><span></span><em></em>'
    b.onmouseenter = () => {
      const e = g.editor
      if (e) {
        e.hover = cell
        e.message = ''
      }
    }
    b.onmouseleave = () => {
      if (g.editor) g.editor.hover = undefined
    }
    b.onclick = () => {
      if (g.editor) choose(g.editor, cell)
    }
    el('grid').append(b)
  }
  return () => {
    if (!g.editor) {
      label('summary', '고철 ' + g.scrap + '　회로 ' + g.circuits)
      return
    }
    const e = g.editor,
      selected = e.draft.find((i) => i.cell === e.selected)
    const changed = !same(e.base, e.draft)
    const current = evaluate(e),
      before = totals(e.base)
    const hover = e.op && e.hover ? proposal(e, e.hover) : undefined
    const info = hover || current
    label('scope', e.free ? '자유 설계　 /　새벽호' : '첫 출격　 /　새벽호')
    label(
      'help',
      e.free
        ? '연습용 부품과 고철은 첫 출격에 반영되지 않습니다.'
        : e.draft.some((p) => p.kind === 'shield')
          ? '방어막을 선택해 옮기거나 철거할 수 있습니다.'
          : '빛나는 칸을 선택하고 변경 적용을 누르세요',
    )
    el('restore').hidden = !e.free
    button('restore').disabled = same(e.draft, initial())
    for (const kind of types) {
      el(kind).hidden = !e.free && kind === 'turret'
      el(kind).classList.toggle('active', e.op?.kind === kind && !e.op.from)
    }
    for (const cell of cells) {
      const b = button(cell),
        item = e.draft.find((p) => p.cell === cell)
      const reason = e.op ? proposal(e, cell).reason : ''
      const active = e.selected === cell || e.op?.from === cell
      b.className = active
        ? 'active'
        : !e.op
          ? ''
          : reason
            ? 'invalid'
            : 'valid'
      const name = item
        ? parts[item.kind].name + (item.paid ? '' : ' · 소유')
        : ''
      if (b.dataset.name !== name || b.dataset.state !== b.className) {
        b.dataset.name = name
        b.dataset.state = b.className
        b.children[0].textContent = cell
        b.children[1].textContent = name
        b.children[2].textContent = active
          ? '◆'
          : !e.op
            ? ''
            : reason
              ? '⊘'
              : '✓'
      }
      const title = display(reason || name || '빈칸')
      if (b.title !== title) b.title = title
    }
    el('operations').hidden = !selected
    button('move').disabled =
      !!selected && (selected.kind === 'core' || (!selected.paid && !e.free))
    button('remove').disabled = !selected?.paid
    label(
      'remove',
      '철거　+' +
        (selected?.paid || 0) +
        (selected?.paidCircuits ? ' · 회로 +1' : ''),
    )
    label(
      'selection',
      selected
        ? selected.cell +
            '　' +
            parts[selected.kind].name +
            (selected.paid ? '' : ' · 소유')
        : e.op
          ? e.op.from
            ? e.op.from + ' 이동　 /　무료'
            : parts[e.op.kind].name + ' 설치'
          : '부품 카드 또는 배치된 부품을 선택하세요',
    )
    const hint = selected
      ? selected.kind === 'core'
        ? '코어는 고정되어 있습니다'
        : !selected.paid
          ? e.free
            ? '기본 부품 · 이동만 가능'
            : '첫 출격 기본 부품은 고정입니다'
          : '철거 시 고철 ' +
            selected.paid +
            (selected.paidCircuits ? ' · 회로 +1' : '') +
            ' 환급'
      : e.op && !e.op.from && e.op.kind === 'drone'
        ? '출력 저하 2초 후 고철 5로 복구 · 회로는 폐변전소에서 회수'
        : e.op && !e.op.from && e.op.kind === 'crane'
          ? '24m 이내 소형 잔해 자동 회수'
          : e.op?.kind === 'shield'
            ? 'A2 좌현　 /　C2 우현　 ·　 보호각 120°'
            : e.op
              ? '목적 칸을 선택하세요'
              : 'Esc로 선택 해제 또는 취소'
    const why = hover?.reason || e.message || current.reason
    const fix = !why
      ? ''
      : e.free
        ? ' · 다른 부품을 조정하세요'
        : why.includes('회로')
          ? ' · 폐변전소에서 회수'
          : why.includes('고철')
            ? ' · 폐압연기와 잔해에서 회수'
            : ''
    label('reason', why ? why + fix : hint)
    label(
      'cost',
      '현재 고철 ' +
        e.balance +
        ' → ' +
        (hover ? '예상 ' : '적용 후 ') +
        info.scrap +
        '　회로 ' +
        e.circuits +
        ' → ' +
        info.circuits +
        '　전력 ' +
        before.use +
        '/' +
        before.supply +
        ' → ' +
        info.use +
        '/' +
        info.supply,
    )
    button('undo').disabled = !e.history.length
    button('install').disabled = !changed || !!current.reason
    el('confirm').hidden = !e.dialog
    label(
      'question',
      e.dialog === 'reset' ? '기본 배치로 복원할까요?' : '변경을 버릴까요?',
    )
    label('yes', e.dialog === 'reset' ? '초안 복원' : '변경 버리기')
  }
}
