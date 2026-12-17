import { language, t } from './i18n.ts'
import { encodeSave } from './wire.ts'
import { cells, parts, begin, initial } from './deck.ts'
import {
  proposalFor,
  layout,
  templates,
  loadPlan,
  type Plan,
  type Layout,
} from './blueprints.ts'
import { describe, regions, type Data } from './checkpoint.ts'
import type { Game } from './state.ts'
import type { Vault } from './vault.ts'
import { validate } from './validation.ts'

export function archive(g: Game, v: Vault, clear: () => void) {
  const dlg = document.getElementById('archive') as HTMLDialogElement
  const close = () => dlg.close()
  const el = <T extends keyof HTMLElementTagNameMap>(
    tag: T,
    t = '',
    parent: HTMLElement = dlg,
  ) => {
    const a = document.createElement(tag)
    a.textContent = t
    parent.append(a)
    return a
  }
  function btn(
    name: string,
    fn: () => void,
    parent: HTMLElement = dlg,
    id = '',
  ) {
    const b = el('button', name, parent)
    b.onclick = fn
    b.id = id
    return b
  }
  function open(title: string) {
    clear()
    dlg.replaceChildren()
    const h = el('header')
    el('strong', title, h)
    btn('닫기 ×', close, h)
    if (!dlg.open) dlg.showModal()
    dlg.scrollTop = 0
  }
  dlg.onclose = clear
  document.getElementById('controlsGuide')!.onclick = () => {
    open('새벽호 조작 안내')
    el('p', t('viewFullscreen', {}, 'ko'))
    for (const [group, lines] of [
      [
        '주행과 시점',
        'W 전진　 S 감속·후진　 A / D 좌우 선회　 Space 제동\n우클릭 드래그로 둘러보고 휠로 거리를 조절하세요. 8륜은 움직일 때 선회합니다.',
      ],
      [
        '회수와 정비',
        'E 자원·잔해 회수　 B 갑판 조립　 G 구동계　 I 부품 관리\n폐차장에서 고철을 회수한 뒤 정차해 B를 누르세요. 좌현이나 우현을 선택하고 변경을 적용하세요.',
      ],
      [
        '교전',
        'Q 전력 우선순위　 P 전원 제어　 H 수리 대상　 R 수리\n충격파가 오기 전에 방어막을 단 옆면을 적에게 돌리세요. 전투 중 패널을 열어도 시간은 흐릅니다.',
      ],
      [
        '메뉴',
        'Esc 창 닫기·일시정지　 Ctrl + Z 편집 취소　 Enter 엔딩 건너뛰기',
      ],
    ]) {
      const card = el('article')
      el('strong', group, card)
      el('p', lines, card)
    }
  }
  function confirm(title: string, details: string, accept: () => void) {
    open(title)
    el('p', details)
    const cancel = btn('취소', close, dlg, 'decline')
    btn(
      '확인',
      () => {
        close()
        accept()
      },
      dlg,
      'accept',
    )
    cancel.focus()
  }
  function grid(d: Layout, parent: HTMLElement) {
    const box = el('div', '', parent)
    box.className = 'miniDeck'
    for (const c of cells) {
      const i = d.find((p) => p.cell === c)
      el('span', c + ' ' + (i ? parts[i.kind].name : '—'), box)
    }
  }
  const describeData = (data: Data) =>
    [
      data.run ? describe(data.run.latest) : '진행 중인 원정 없음',
      '해금 ' +
        data.profile.unlocked.length +
        '종 · 도안 ' +
        data.profile.plans.length +
        '개 · 완료 ' +
        data.profile.completed.length +
        '회',
    ].join('\n')
  function book(load = false) {
    open(load ? '도안 불러오기' : '설계도 도감')
    const p = v.data.profile
    el(
      'p',
      load
        ? '적용 전까지는 초안입니다. Ctrl+Z로 되돌릴 수 있습니다.'
        : '소금 평원 폐차장 회수 후 B에서 제작 · 기본 갑판 기준',
    )
    function card(
      plan: Plan,
      available: boolean,
      source: string,
      index?: number,
    ) {
      const card = el('article')
      const heading = el('strong', '', card)
      el('span', plan.name, heading).translate = index === undefined
      heading.append('　' + (available ? '등록됨' : '잠김'))
      el('small', source, card)
      const info = proposalFor(
        load ? g.editor! : begin(initial(), 0, false),
        plan.layout,
      )
      grid(plan.layout, card)
      const delta = (load ? g.editor!.balance : 0) - info.scrap,
        chip = (load ? g.editor!.circuits : 0) - info.circuits
      el(
        'div',
        '순비용　고철 ' +
          delta +
          ' · 회로 ' +
          chip +
          '　전력 ' +
          info.use +
          '/' +
          info.supply,
        card,
      )
      if (load && available) {
        el(
          'small',
          (info.changes.join(' · ') || '현재 배치와 같음') + '\n' + info.reason,
          card,
        )
        btn(
          '초안에 배치',
          () => {
            loadPlan(g.editor!, plan.layout)
            close()
          },
          card,
        )
      }
      if (index !== undefined && !load) {
        btn('이름 변경', () => name(plan.layout, index), card)
        btn(
          '삭제',
          () =>
            confirm('도안 삭제', t('deletePlan'), () => {
              p.plans.splice(index, 1)
              v.write()
              book()
            }),
          card,
        )
      }
    }
    templates.forEach((t, i) => {
      const ok = p.unlocked.includes(i)
      card(
        t,
        ok,
        regions[i] +
          ' 첫 통과 · ' +
          [
            '측면 보호 +3 전력',
            '발전기와 드론으로 현장 수리',
            '현장 정비와 크레인 자동 회수',
          ][i],
      )
      if (!i && ok && load)
        card(
          {
            ...t,
            name: '측면 방어형 · 우현',
            layout: t.layout.map((a) =>
              a.kind === 'shield' ? { ...a, cell: 'C2' } : a,
            ),
          },
          true,
          'C2 우현 방어막',
        )
    })
    el(
      'p',
      '온실용 집수 장치　' +
        (p.collector ? '획득' : '잠김') +
        ' · 북부 집수탑 첫 통과 후 새 원정 시작 시 빗물받이와 새싹 표시 · 성능 변화 없음',
    )
    el('h3', '등록한 도안　' + p.plans.length + ' / 3')
    p.plans.forEach((a, i) => card(a, true, '사용자 도안', i))
  }
  function name(d: Layout, rename?: number) {
    const plans = v.data.profile.plans
    open(rename === undefined ? '현재 갑판을 도안으로 등록' : '도안 이름 변경')
    grid(d, dlg)
    const input = el('input')
    input.maxLength = 32
    input.value =
      rename === undefined
        ? t('newName', { number: plans.length + 1 })
        : plans[rename].name
    input.setAttribute('aria-label', '도안 이름')
    input.select()
    const save = (i: number) => {
      if (!input.value.trim()) return
      plans[i] = { name: input.value.trim(), layout: d }
      v.write()
      book()
    }
    if (rename !== undefined || plans.length < 3)
      btn('등록', () => save(rename ?? plans.length))
    else {
      el('p', '보관함이 가득 찼습니다. 교체할 도안을 선택하세요.')
      plans.forEach(
        (old, i) =>
          (btn(old.name, () => {
            if (!input.value.trim()) return
            open('도안 덮어쓰기')
            el('span', old.name, el('p', '기존 · ')).translate = false
            grid(old.layout, dlg)
            el('span', input.value.trim(), el('p', '변경 · ')).translate = false
            grid(d, dlg)
            const cancel = btn('취소', close)
            btn('교체 확정', () => save(i))
            cancel.focus()
          }).translate = false),
      )
    }
  }
  function storage() {
    open('저장 관리')
    el(
      'p',
      '같은 사이트와 브라우저 프로필에만 저장됩니다. 사이트 데이터를 지우면 기록도 사라질 수 있습니다. 다른 기기로 옮기려면 파일을 내보내세요.',
    )
    el(
      'p',
      v.status +
        '\n재개 위치 · 마지막 정비 지점 또는 성공 결산\n' +
        describeData(v.data),
    )
    if (v.locked) btn('다시 불러오기', () => location.reload())
    else if (v.error)
      btn('저장 재시도', async () => {
        await v.write()
        storage()
      })
    if (v.recoverable && v.backup)
      btn('정상 백업 복구', () =>
        confirm('직전 정상본으로 복구', describeData(v.backup!), async () => {
          if (await v.write(v.backup!, true)) location.reload()
          else storage()
        }),
      )
    const note = el('p')
    btn('저장 파일 내보내기', () => {
      try {
        const json = JSON.stringify(encodeSave(v.exportFile()), null, 2)
        const a = document.createElement('a')
        a.href = URL.createObjectURL(
          new Blob([json], { type: 'application/json' }),
        )
        a.download = 'colossal-engine.json'
        a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 2000)
      } catch {
        note.textContent = '내보낼 정상 기록이 없습니다'
      }
    })
    const file = el('input')
    file.type = 'file'
    file.accept = '.json,application/json'
    file.hidden = true
    file.onchange = async () => {
      const f = file.files?.[0]
      if (!f) return
      file.value = ''
      try {
        const imported = validate(JSON.parse(await f.text()))
        const keep = document.createElement('input')
        keep.type = 'checkbox'
        keep.checked = true
        keep.id = 'keepLanguage'
        confirm(
          '저장 파일 가져오기',
          '현재 기록\n' +
            describeData(v.data) +
            '\n\n가져올 기록\n' +
            describeData(imported) +
            '\n\n확인하면 도감과 원정을 교체하고 제목으로 돌아갑니다.',
          async () => {
            if (keep.checked) imported.profile.settings.language = language()
            if (await v.write(imported, v.recoverable)) location.reload()
            else storage()
          },
        )
        const choice = el('label', t('keep'))
        choice.prepend(keep)
        dlg.insertBefore(choice, document.getElementById('decline'))
      } catch (e) {
        note.textContent =
          '가져오기 실패 · ' +
          (e instanceof SyntaxError
            ? '올바른 JSON 파일이 아닙니다'
            : (e as Error).message)
      }
    }
    btn('저장 파일 가져오기', () => file.click()).disabled =
      v.locked && !v.recoverable
  }
  function recent() {
    const r = v.data.profile.completed.at(-1)
    if (!r) return
    open('최근 원정 결산 · 첫 비가 내렸다')
    el('p', r.report)
    btn('현재 갑판을 도안으로 등록', () => name(r.layout))
  }
  return {
    book,
    storage,
    confirm,
    recent,
    register: () => name(layout(g.deck)),
    error: (message: string) => {
      open('이어하기 실패')
      el('p', message)
    },
  }
}
