import { source as originalText } from './i18n.ts'
import { drives } from './config.ts'
import {
  slot,
  owned,
  canManage,
  toggleCargo,
  startManagement,
  specials,
  performanceOf,
  install,
  askRecycle,
  recycle,
  type Prize,
} from './inventory.ts'
import type { Game } from './state.ts'
const el = (id: string) => document.getElementById(id)!
const label = (id: string, t: string) => {
  if (originalText(el(id)) !== t) el(id).textContent = t
}
const amount = (s: number, c: number) => '고철 ' + s + '　회로 ' + c
const gain = (i: Prize) => {
  const d = specials[i.kind]
  return d.locked
    ? '🔒 임무 부품 · 귀환에 필요해 분해할 수 없습니다'
    : '분해 수익　' + amount(d.scrap, d.circuits)
}
export function cargoUI(g: Game, clear: () => void) {
  const dialog = el('verify') as HTMLDialogElement
  let prev = ''
  const toggle = () => {
    toggleCargo(g)
    if (g.cargo.panel !== 'read') clear()
  }
  el('bag').onclick = el('hideBag').onclick = toggle
  el('manageParts').onclick = () => {
    startManagement(g)
    clear()
  }
  el('keep').onclick = () => (g.cargo.pending = '')
  dialog.oncancel = (e) => {
    e.preventDefault()
    g.cargo.pending = ''
  }
  const shelf = (id: string, items: Prize[], fallback: string) => {
    const box = el(id)
    box.replaceChildren()
    if (!items.length) box.textContent = fallback
    for (const p of items) {
      const b = document.createElement('button')
      b.id = 'part-' + p.kind + '-' + p.id
      b.textContent =
        (specials[p.kind].locked ? '🔒 ' : '◇ ') + specials[p.kind].name
      b.setAttribute('aria-pressed', String(g.cargo.selected === p.id))
      b.onclick = () => {
        if (!g.cargo.pending) g.cargo.selected = p.id
      }
      box.append(b)
    }
  }
  return () => {
    const c = g.cargo,
      current = slot(g),
      open = c.panel !== 'closed' && g.mode === 'drive',
      manage = c.panel === 'manage'
    el('bag').hidden = g.training
    label(
      'bag',
      '◇　I　' + (current ? specials[current.kind].name : '부품 보관함'),
    )
    el('cargo').hidden = !open
    document.body.classList.toggle('inspecting', open)
    if ((!open || !c.pending) && dialog.open) dialog.close()
    if (!open) {
      prev = ''
      return
    }
    el('cargo').classList.toggle('managing', manage)
    const p = owned(g, c.selected)
    const key = [
      c.run,
      c.panel,
      c.selected,
      c.pending,
      current?.id,
      c.items.length,
      c.scrap,
      g.kind,
      g.scrap,
      g.circuits,
      canManage(g),
      g.armor > 0,
    ].join('/')
    if (prev === key) return
    prev = key
    label('bagTitle', manage ? '특수 부품 관리' : '부품 열람 · 실시간')
    label('wallet', amount(g.scrap, g.circuits))
    shelf('worn', current ? [current] : [], '빈 슬롯')
    shelf(
      'stock',
      c.items.filter((i) => i.state === '보관'),
      current ? '보관 중인 부품이 없습니다.' : '비어 있음',
    )
    el('detail').hidden = !p
    el('emptyBag').hidden = !!p
    label(
      'emptyBag',
      g.armor
        ? '톱니를 격파하고 잔해 30m 안에서 E로 회수하세요.'
        : '톱니 잔해 30m 안에서 E로 회수하세요.',
    )
    el('manageParts').hidden = manage || !canManage(g)
    label(
      'lockReason',
      manage
        ? '시간 정지　·　교체 비용 없음'
        : canManage(g)
          ? '정차 완료 · 관리 시작을 누르면 시간이 멈춥니다.'
          : !c.keys.length
            ? '톱니 구동기 회수 후 정차하면 관리 가능'
            : (g.port.active || g.north.active) && g.engaged && g.armor
              ? '교전 중에는 열람만 가능'
              : '정차하면 교체·분해 가능',
    )
    if (!p) return
    const d = specials[p.kind],
      remove = p.state === '장착'
    label('partName', d.name + '　·　' + p.source)
    label('partInfo', d.effect)
    label(
      'yield',
      gain(p) + (remove && !d.locked ? ' · 해제 후 분해 가능' : ''),
    )
    const before = performanceOf(g.kind, current?.kind),
      after = performanceOf(g.kind, remove ? undefined : p.kind)
    const title = remove ? '해제' : current ? '교체' : '장착'
    const row = (name: string, a: number, b: number, unit: string) =>
      '<div>' + name + '<b>' + a + ' → ' + b + ' ' + unit + '</b></div>'
    el('compare').innerHTML =
      '<small>' +
      drives[g.kind].name +
      ' · 수동 정비 제외　 /　현재 → ' +
      title +
      ' 후</small>' +
      row('평지 전진', before.speed, after.speed, 'm/s') +
      row('부서진 노면 전진', before.broken, after.broken, 'm/s') +
      (g.port.active
        ? row(
            '얕은 침수 전진',
            +(before.water * before.speed).toFixed(2),
            +(after.water * after.speed).toFixed(2),
            'm/s',
          )
        : '') +
      row('제동 감속도', before.brake, after.brake, 'm/s²')
    el('partActions').hidden = !manage
    label('wear', title)
    el('wear').onclick = (e) => {
      if (e.detail < 2) install(g, p.id, remove)
    }
    ;(el('reclaim') as HTMLButtonElement).disabled = remove || d.locked
    el('reclaim').onclick = () => askRecycle(g, p.id)
    const q = owned(g, c.pending)
    if (q && !dialog.open) {
      const info = specials[q.kind]
      label('destroyName', info.name + ' 분해')
      label(
        'destroyInfo',
        '사라지는 효과　' +
          info.effect +
          '\n\n고철　' +
          g.scrap +
          ' → ' +
          (g.scrap + info.scrap) +
          '\n회로　' +
          g.circuits +
          ' → ' +
          (g.circuits + info.circuits) +
          '\n\n이번 출격에서는 복원할 수 없습니다.',
      )
      el('destroy').onclick = () => recycle(g, q.id)
      dialog.showModal()
      el('keep').focus()
    }
  }
}
