import { source as originalText } from './i18n.ts'
import { C } from './config.ts'
import { cells, parts } from './deck.ts'
import { condition, experiment, find, request, selected } from './service.ts'
import { action } from './mission.ts'
import type { Game } from './state.ts'

const el = (id: string) => document.getElementById(id)!
function label(id: string, text: string) {
  if (originalText(el(id)) !== text) el(id).textContent = text
}
const names = {
  shield: '방어막',
  turret: '포탑',
  core: '코어',
  generator: '발전기',
  drone: '드론',
  crane: '크레인',
}
export function serviceUI(g: Game) {
  el('serviceHead').onclick = () => action(g, 'KeyH')
  el('manualFix').onclick = () => request(g)
  el('dispatch').onclick = () => request(g, true)
  for (const op of ['damage', 'break', 'fix', 'reset'] as const)
    el(op).onclick = () => experiment(g, op)
  for (const cell of cells) {
    const button = document.createElement('button')
    button.id = 'health' + cell
    button.onclick = () => {
      if (!g.service) action(g, 'KeyH')
      g.selected = cell
    }
    el('healthGrid').append(button)
  }
  return () => {
    const active = g.mode === 'preview' || g.mode === 'drive'
    const panel = el('service')
    panel.hidden =
      !active ||
      g.bus.panel ||
      (!g.engaged &&
        !g.port.active &&
        !g.north.active &&
        !g.practice &&
        !g.service)
    const tasks = []
    const cell = (id: string) => find(g, id)?.cell
    if (g.repair)
      tasks.push(
        '수동 정비 · ' + cell(g.manualId) + '　' + g.repair.toFixed(1) + '초',
      )
    if (g.droneId)
      tasks.push(
        '드론 · ' +
          cell(g.droneId) +
          '　' +
          (C.droneTime - g.droneClock).toFixed(1) +
          '초',
      )
    if (g.emergencyId)
      tasks.push(
        '비상 정비 · ' +
          cell(g.emergencyId) +
          '\n' +
          (C.emergencyTime - g.emergencyClock).toFixed(1) +
          '초 후 최소 기능 복구',
      )
    if (
      (g.engaged || g.port.active || g.north.active) &&
      g.armor &&
      g.bus.grid.consumers.some(
        (p) => p.kind === 'turret' && p.status === '전력 대기',
      ) &&
      !g.bus.settings.attack
    )
      tasks.push('Q로 공격 우선 전환')
    el('work').hidden = !active || !tasks.length
    label('work', tasks.join('\n'))
    if (panel.hidden) return
    panel.classList.toggle('expanded', g.service)
    el('serviceDetail').hidden = !g.service
    label(
      'serviceHead',
      g.service ? '▲ 선수　 /　갑판 정비　　　　 H 접기' : '▲ 선수　 H 정비',
    )
    const time = g.practice ? performance.now() / 1000 : g.time
    for (const cell of cells) {
      const p = g.deck.find((m) => m.cell === cell),
        id = 'health' + cell
      const core = p?.kind === 'core',
        hp = core ? Math.ceil(g.hp) : (p?.hp ?? 0)
      const max = core ? C.hp : C.moduleHP
      const severity = !p
        ? 'empty'
        : !hp
          ? 'wreck'
          : hp <= max / 2
            ? 'severe'
            : hp < max
              ? 'worn'
              : 'good'
      const icon = !hp ? '×' : hp <= max / 2 ? '!' : hp < max ? '▾' : ''
      const style =
        severity +
        (g.selected === cell ? ' chosen' : '') +
        (p && p.id === g.blink && g.blinkUntil > time ? ' blink' : '')
      if (el(id).className !== style) el(id).className = style
      label(
        id,
        p
          ? (g.service ? cell + ' ' + names[p.kind] + '\n' : cell + '\n') +
              icon +
              hp +
              (g.service ? '/' + max : '')
          : cell + '\n—',
      )
    }
    if (!g.service) return
    const p = selected(g),
      core = p?.kind === 'core'
    const value = core ? Math.ceil(g.hp) : (p?.hp ?? 0)
    const max = core ? C.hp : C.moduleHP
    label(
      'condition',
      p
        ? p.cell +
            ' ' +
            parts[p.kind].name +
            ' · ' +
            condition(g, p) +
            '\n' +
            value +
            '/' +
            max +
            ' → ' +
            Math.min(max, value + (core ? C.heal : C.moduleHeal)) +
            '/' +
            max +
            (g.practice
              ? ''
              : ' · 고철 ' + C.repairCost + ' · ' + C.duration + '초')
        : '빈칸입니다',
    )
    el('lab').hidden = !g.practice
    for (const id of ['damage', 'break', 'fix'])
      (el(id) as HTMLButtonElement).disabled = !p || core
    el('manualControls').hidden = g.practice
    label(
      'repairHint',
      g.practice
        ? '시험은 무료입니다. 초기화하면 전력 설정도 복원됩니다.'
        : !g.engaged && !g.port.active && !g.north.active
          ? '교전이 시작되면 정비할 수 있습니다.'
          : '정비 중에도 전투가 계속됩니다. 수동 정비 중 속도는 절반입니다.',
    )
  }
}
