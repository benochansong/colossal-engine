import { source } from './i18n.ts'
import { canAuto } from './service.ts'
import { parts } from './deck.ts'
import { manage, forecast, type Grid } from './power.ts'
import { C } from './config.ts'
import { sideName, type Game } from './state.ts'
import { action } from './mission.ts'
const el = (id: string) => document.getElementById(id)!
const status = (n: number) =>
  n === parts.generator.supply ? '정상' : n ? '출력 저하' : '정지'
const label = (id: string, text: string) => {
  const item = el(id)
  if (source(item) !== text) item.textContent = text
}
const show = (id: string, text: string) => {
  label(id, text)
  el(id).hidden = !text
}
function drawRows(g: Game) {
  const b = g.bus,
    { generators, consumers } = b.grid
  const panel = el('units')
  panel.replaceChildren()
  for (const p of generators) {
    const row = document.createElement('div')
    row.className =
      'unit ' + (p.output === parts.generator.supply ? 'running' : 'idle')
    row.innerHTML =
      '<b>' +
      p.cell +
      '　발전기 ' +
      p.hp +
      '/' +
      C.moduleHP +
      '</b><span>⚡ ' +
      (p.hp ? status(p.output) : '파손') +
      ' ' +
      p.output +
      '</span>'
    panel.append(row)
    if (p.hp <= C.critical || p.cap < C.power) {
      const cause = document.createElement('div')
      cause.className = 'cause'
      cause.id = 'cause-' + p.id
      panel.append(cause)
    }
    if (!g.practice) continue
    const buttons = document.createElement('div')
    buttons.className = 'switches'
    for (const n of [parts.generator.supply, C.reduced, 0]) {
      const button = document.createElement('button')
      button.textContent = status(n) + ' ' + n
      button.id = 'test-' + p.cell + '-' + n
      button.classList.toggle('chosen', n === p.cap)
      const preview = () =>
        label('prediction', forecast(g, p.id, n) || '가동 부품 변화 없음')
      button.onmouseenter = button.onfocus = preview
      button.onmouseleave = button.onblur = () =>
        label('prediction', '출력에 마우스를 올려 변화를 확인하세요')
      button.onclick = () => manage(g, 'test', p.id, n)
      buttons.append(button)
    }
    panel.append(buttons)
  }
  for (const p of consumers) {
    const row = document.createElement('div')
    row.className = 'unit ' + (p.status === '가동' ? 'running' : 'idle')
    row.innerHTML =
      '<b>' +
      p.cell +
      '　' +
      parts[p.kind].name +
      ' · ' +
      p.cost +
      ' · ' +
      p.hp +
      '/' +
      C.moduleHP +
      '</b><span>' +
      (p.requested ? (p.status === '가동' ? '● ' : '◷ ') : '○ ') +
      p.status +
      '</span>'
    const button = document.createElement('button')
    button.id = 'switch-' + p.cell
    button.disabled = p.status === '파손'
    button.textContent =
      p.status === '파손' ? '파손' : p.requested ? '끄기' : '켜기'
    button.onclick = () => manage(g, 'switch', p.id)
    row.append(button)
    panel.append(row)
  }
}
export function powerUI(g: Game) {
  const toggle = () => action(g, 'KeyP')
  el('power').onclick =
    el('previewPower').onclick =
    el('hidePower').onclick =
      toggle
  for (const cmd of ['defend', 'attack', 'all', 'reset'] as const)
    el(cmd === 'reset' ? 'resetPower' : cmd).onclick = () => manage(g, cmd)
  let previous: Grid | undefined,
    revision = 0,
    toastUntil = 0
  return () => {
    const b = g.bus,
      t = b.grid,
      active = g.mode === 'drive' || g.mode === 'preview'
    el('energy').hidden = !active
    if (!active) {
      previous = undefined
      toastUntil = 0
      revision = b.revision
      return
    }
    const now = g.practice ? performance.now() / 1000 : g.time
    if (previous !== t) {
      previous = t
      const request = t.supply
        ? ' · 요청 ' + t.demand + (t.shortage ? ' · 부족 ' + t.shortage : '')
        : ' · 발전 정지'
      const text = '사용 ' + t.used + '/' + t.supply + request
      const read = el(g.practice ? 'previewPower' : 'power')
      const side = g.side ? '　' + sideName(g.side) + ' 방어막' : ''
      read.innerHTML =
        '<b>ϟ ' +
        text +
        '</b><i style="--load:' +
        (t.supply ? (100 * t.used) / t.supply : 0) +
        '%"></i><span>Q　' +
        (b.settings.attack ? '공격' : '방어') +
        ' 우선' +
        side +
        '</span> <em>P 관리</em>'
      read.classList.toggle('low', !!t.shortage || !t.supply)
      el('defend').classList.toggle('chosen', !b.settings.attack)
      el('attack').classList.toggle('chosen', b.settings.attack)
      label(
        'live',
        g.practice
          ? '자유 설계 · 발전기별 출력 시험'
          : '운전 중에는 시간이 계속 흐릅니다.',
      )
      el('resetPower').hidden = !g.practice
      show(
        'prediction',
        g.practice ? '출력에 마우스를 올려 변화를 확인하세요' : '',
      )
      drawRows(g)
      const manual = []
      if (
        t.consumers
          .filter((c) => c.kind === 'turret')
          .every((c) => c.status === '수동 꺼짐')
      )
        manual.push('자동 공격 중지')
      if (
        t.consumers.some((c) => c.kind === 'shield' && c.status === '수동 꺼짐')
      )
        manual.push('방어막 수동 꺼짐')
      show(
        'offline',
        manual.length ? manual.join(' · ') + '　P → 모두 켜기' : '',
      )
      if (b.revision !== revision) {
        revision = b.revision
        toastUntil = now + 2
      }
    }
    el('panel').hidden = !b.panel
    for (const p of t.generators) {
      const id = 'cause-' + p.id
      if (el(id))
        label(
          id,
          [
            !p.hp
              ? '파손으로 출력 0'
              : p.hp <= C.critical
                ? '내구도 손상으로 출력 ' + C.reduced
                : '',
            p.cap < C.power
              ? g.practice
                ? '시험 제한 ' + p.cap
                : '일시 제한 ' +
                  p.cap +
                  ' · 남은 ' +
                  b.reduced.toFixed(1) +
                  '초'
              : '',
          ]
            .filter(Boolean)
            .join(' / '),
        )
    }
    const base = t.generators.find((p) => p.id === 'base-generator')!
    const predicted = t.supply - Math.max(0, base.output - C.reduced)
    show('powerToast', now < toastUntil ? b.notification : '')
    const waiting = t.consumers
      .filter((c) => c.status === '전력 대기')
      .map((c) => parts[c.kind].name)
      .join(', ')
    show(
      'fault',
      b.warning
        ? '⚠ 발전기 이상 · ' +
            b.warning.toFixed(1) +
            '초 뒤 출력 ' +
            t.supply +
            ' → ' +
            predicted +
            (b.prediction
              ? '\n' + b.prediction + ' 예정'
              : t.generators.some((i) => i.id !== base.id && i.output > 0)
                ? '\n보조 발전기 가동 중 · 정지 예정 없음'
                : '')
        : b.reduced
          ? '⚡ 일시 제한 · 해제까지 ' +
            b.reduced.toFixed(1) +
            '초' +
            (canAuto(g) && (!g.droneId || g.automatic)
              ? '\n자동 정비 · ' +
                (g.scrap < C.droneCost
                  ? '고철 ' + C.droneCost + ' 부족'
                  : '고철 ' +
                    C.droneCost +
                    '로 발전기 조기 복구 · ' +
                    (C.droneTime - g.droneClock).toFixed(1) +
                    '초')
              : '') +
            (waiting ? '\n' + waiting + ' 대기 · Q 우선순위 전환' : '')
          : '',
    )
  }
}
