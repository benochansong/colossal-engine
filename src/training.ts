import { source as originalText } from './i18n.ts'
import { selector, levels } from './difficulty.ts'
import { mount } from './garage.ts'
import { foes, opponents, stages, bell, type Foe } from './opponents.ts'
import { C, distance, kinds, drives, type Drive } from './config.ts'
import { fresh, type Game, sideName } from './state.ts'
import { createPower } from './power.ts'
import { online } from './power.ts'
import { parts } from './deck.ts'
export function duel(foe: Foe, kind: Drive, side: -1 | 1) {
  const g = fresh()
  Object.assign(g, {
    mode: 'drive',
    training: true,
    ready: 3,
    engaged: true,
    salvaged: true,
    foe,
    side,
    scrap: 10,
    p: { x: 38, z: 58 },
    enemy: { x: 38, z: -2 },
    armor: foes[foe].hp,
    wave: foe === 'saw' ? C.period : foes[foe].delay,
  })
  g.deck.push({
    id: 'sim-shield',
    kind: 'shield',
    cell: side < 0 ? 'A2' : 'C2',
    paid: 0,
    hp: C.moduleHP,
  })
  g.bus = createPower(g.deck)
  mount(g, kind)
  return g
}
const el = (id: string) => document.getElementById(id)!
function text(id: string, value: string) {
  if (originalText(el(id)) !== value) el(id).textContent = value
}
export function trainingUI(g: Game, reset: () => void, begin: () => void) {
  let foe: Foe = 'saw',
    kind: Drive = 'track',
    side: -1 | 1 = -1
  const difficulty = selector('trainingLevel')
  const enter = () => {
    begin()
    Object.assign(g, duel(foe, kind, side))
    g.difficulty = difficulty()
  }
  const select = () => {
    Object.assign(g, fresh())
    reset()
    g.mode = 'match'
  }
  el('duel').onclick =
    el('changeEnemy').onclick =
    el('quitDuel').onclick =
      select
  el('fight').onclick = el('retry').onclick = enter
  el('back').onclick = el('toTitle').onclick = () => {
    Object.assign(g, fresh())
    reset()
  }
  for (const key of opponents) {
    const b = el('foe-' + key),
      f = foes[key]
    b.onclick = () => {
      foe = key
    }
    b.lastElementChild!.innerHTML =
      '<strong>' +
      f.name +
      '</strong><b>' +
      f.signal +
      '</b><p>' +
      f.hint +
      '</p>'
  }
  for (const key of kinds)
    el('sim-' + key).onclick = () => {
      kind = key
    }
  el('port').onclick = () => {
    side = -1
  }
  el('starboard').onclick = () => {
    side = 1
  }
  return () => {
    el('quitDuel').hidden = el('duelResult').hidden = !g.training
    el('restart').hidden = g.training
    text(
      'resultName',
      g.training
        ? levels[g.difficulty].name + '　 /　 전투 훈련'
        : '01　소금길의 통행료',
    )
    if (g.mode === 'match') {
      for (const key of opponents)
        el('foe-' + key).setAttribute('aria-pressed', String(foe === key))
      for (const key of kinds)
        el('sim-' + key).setAttribute('aria-pressed', String(kind === key))
      for (const id of ['port', 'starboard'])
        el(id).setAttribute(
          'aria-pressed',
          String(id === (side < 0 ? 'port' : 'starboard')),
        )
    }
    if (g.training && (g.mode === 'won' || g.mode === 'lost')) {
      const a = g.ai,
        broken = g.deck
          .filter((i) => i.kind !== 'core' && !i.hp)
          .map((i) => i.cell + ' ' + parts[i.kind].name)
      text('result', g.mode === 'won' ? '모의 교전 승리' : '모의 교전 패배')
      text(
        'stats',
        [
          foes[g.foe].name +
            '　 /　 ' +
            drives[g.kind].name +
            '　 /　 ' +
            sideName(g.side),
          '교전 시간　' + g.time.toFixed(2) + '초',
          '대응 성공 ' +
            a.success +
            '회　실패 ' +
            a.fail +
            '회　범위 이탈 ' +
            a.miss +
            '회',
          '남은 코어　' + Math.ceil(g.hp) + ' / 100',
          '파손 부품　' + (broken.join(' · ') || '없음'),
        ].join('\n'),
      )
    }
  }
}
export function signals(g: Game) {
  const a = g.ai,
    f = foes[g.foe],
    warn = a.phase === 'warn',
    hold = warn && g.foe === 'bell' && g.wave <= bell.hold + 1e-8
  const bar = el('hold') as HTMLMeterElement
  bar.hidden = !hold
  bar.value = a.still ? 1 - g.wave / bell.hold : 0
  const tip = el('advice')
  const guide = g.ready
    ? '준비　' + Math.ceil(g.ready) + '　 /　 ' + f.hint
    : g.training && a.elapsed < 2 && !warn
      ? f.hint
      : a.veil && !hold
        ? '5m 이동해 장막 해제　·　남은 ' +
          Math.max(0, bell.release - distance(g.p, a.veil)).toFixed(2) +
          'm'
        : g.foe === 'saw' && g.kind === 'wheel' && Math.abs(g.actual) < 0.3
          ? '전진하거나 후진하면서 방향을 바꾸세요'
          : ''
  tip.hidden = !guide || !g.engaged || !g.armor
  text('advice', guide)
  text(
    'missionName',
    g.training ? '모의 교전　/　' + sideName(g.side) : '01　소금길의 통행료',
  )
  if (!g.engaged || !g.armor) return
  text(
    'enemy',
    f.name +
      '　' +
      g.armor +
      ' / ' +
      f.hp +
      '　 ·　 ' +
      (g.ready
        ? '준비'
        : warn
          ? f.signal
          : a.phase === 'move'
            ? f.move
            : stages[a.phase]) +
      (a.veil ? '　◆ 장막' : '') +
      (!online(g, 'turret')
        ? '　· 포탑 정지'
        : distance(g.p, g.enemy) > C.shotRange
          ? '　· 사거리 밖'
          : '　· 자동 사격'),
  )
  if (g.foe === 'saw') return
  const alert = el('alert')
  alert.hidden = !warn
  const outside = a.marked && distance(a.marked, g.p) > f.range
  alert.classList.toggle('danger', g.foe === 'echo' ? !outside : !a.still)
  text(
    'alert',
    g.wave.toFixed(1) +
      '초　' +
      (g.foe === 'echo'
        ? outside
          ? '◎ 원 밖 · 거리 유지'
          : '◎ 코어 표시를 원 밖으로'
        : hold
          ? a.still
            ? '▣ 정지 유지'
            : '정지 유지 부족'
          : 'Ⅱ Space로 제동'),
  )
}
