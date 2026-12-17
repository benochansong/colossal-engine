import { C, distance, type Point } from './config.ts'
import { sideName, fighting, power, type Game, type Side } from './state.ts'
import { target } from './mission.ts'
import { problem, confirmShield, close } from './assembly.ts'
import { covered } from './combat.ts'
const el = (id: string) => document.getElementById(id)!
function label(id: string, value: string) {
  const e = el(id)
  if (e.textContent !== value) e.textContent = value
}
export function ui(g: Game, start: () => void) {
  const prefs = { shake: true, sound: true, hover: 0 as Side }
  el('start').onclick = el('restart').onclick = () => {
    prefs.hover = 0
    start()
  }
  el('sound').onclick = () => (prefs.sound = !prefs.sound)
  el('shake').onclick = () => (prefs.shake = !prefs.shake)
  el('cancel').onclick = el('resume').onclick = () => close(g)
  el('install').onclick = () => confirmShield(g)
  for (const s of [-1, 1] as const) {
    const b = el(s < 0 ? 'port' : 'star')
    b.onmouseenter = () => (prefs.hover = s)
    b.onmouseleave = () => (prefs.hover = 0)
    b.onclick = () => {
      g.choice = s
      g.notice = 0
    }
  }
  function update(
    marker: (q: Point) => { top: number; left: number; angle: number },
  ) {
    for (const id of ['title', 'drive', 'build', 'pause', 'end'])
      el(id).hidden =
        id !== (g.mode === 'lost' || g.mode === 'won' ? 'end' : g.mode)
    if (g.mode !== 'build') prefs.hover = 0
    if (g.mode === 'title') return
    if (g.mode === 'pause') {
      label('sound', '소리　' + (prefs.sound ? '켜짐' : '꺼짐'))
      label('shake', '화면 흔들림　' + (prefs.shake ? '켜짐' : '꺼짐'))
      return
    }
    if (g.mode === 'build') {
      const s = prefs.hover || g.choice
      el('port').classList.toggle('chosen', g.choice === -1)
      el('star').classList.toggle('chosen', g.choice === 1)
      label(
        'preview',
        s ? sideName(s) + ' 보호 · 120°' : '현재　' + sideName(g.side),
      )
      label(
        'cost',
        '설치 후　고철 ' +
          (g.scrap - (g.side ? 0 : C.cost) < 0
            ? '부족'
            : g.scrap - (g.side ? 0 : C.cost)) +
          '　전력 ' +
          (C.turret + C.shield) +
          ' / ' +
          C.power,
      )
      label(
        'reason',
        g.notice > 0
          ? g.message
          : problem(g, s) ||
              (g.side ? '이동 비용 없음' : '설치 비용 · 고철 20'),
      )
      return
    }
    if (g.mode !== 'drive') {
      label('result', g.mode === 'won' ? '귀환 성공' : '출격 실패')
      label(
        'stats',
        [
          g.drive
            ? '구동기를 싣고 집수탑에 도착했습니다.'
            : '충격파로 코어가 파괴되었습니다.',
          '경과 시간　' +
            Math.floor(g.time / 60) +
            '분 ' +
            Math.floor(g.time % 60) +
            '초',
          '방어 성공　' +
            g.blocks +
            '회　 /　흡수량 ' +
            g.blocks * (C.hit - C.blocked),
          '수리　' + g.repairs + '회',
          '회수 부품　' + (g.drive ? '보조 구동기' : '없음'),
        ].join('\n'),
      )
      return
    }
    const [q, name, r] = target(g),
      d = distance(g.p, q),
      fight = fighting(g)
    label('hp', Math.ceil(g.hp) + ' / ' + C.hp)
    ;(el('core') as HTMLMeterElement).value = g.hp
    label(
      'power',
      '전력 ' +
        power(g) +
        ' / ' +
        C.power +
        '　' +
        (g.side ? sideName(g.side) + ' 방어막' : ''),
    )
    label('task', name)
    label('scrap', '고철　' + g.scrap)
    el('enemy').hidden = !fight
    label(
      'enemy',
      '톱니　' +
        g.armor +
        ' / ' +
        C.enemyHp +
        '　·　' +
        (d <= C.shotRange ? '자동 사격' : '사거리 밖'),
    )
    el('alert').hidden = !fight || g.wave > C.warning
    const ok = covered(g)
    el('alert').classList.toggle('danger', !ok && d <= C.waveRange)
    const delta =
      Math.atan2(g.enemy.x - g.p.x, g.p.z - g.enemy.z) -
      g.yaw -
      (g.side * Math.PI) / 2
    const turn = Math.sin(delta) > 0 ? 'D ↷' : 'A ↶'
    label(
      'alert',
      '충격파 ' +
        g.wave.toFixed(1) +
        '초　' +
        (d > C.waveRange
          ? '범위 밖'
          : ok
            ? '◆ ' + sideName(g.side) + ' 방어 가능'
            : '⚠ 방어 불가 · ' + turn + ' 선회'),
    )
    const m = el('marker'),
      pos = marker(q)
    m.hidden = !r
    m.style.left = pos.left + '%'
    m.style.top =
      Math.max(fight && g.wave <= C.warning ? 29 : 23, Math.min(77, pos.top)) +
      '%'
    ;(m.firstElementChild as HTMLElement).style.transform =
      'rotate(' + pos.angle + 'rad)'
    m.lastElementChild!.textContent =
      (fight ? (ok ? '◆ ' : '톱니 ') : '') + Math.ceil(d) + ' m'
    el('notice').hidden = g.notice <= 0 && !g.repair
    label(
      'notice',
      (g.notice > 0 ? g.message : '') +
        (g.repair ? '　수리 중 ' + g.repair.toFixed(1) + '초' : ''),
    )
    const hints = [
      (g.braking
        ? '제동'
        : Math.abs(g.actual) < 0.01
          ? '정지'
          : g.actual > 0
            ? '전진'
            : '후진') +
        ' ' +
        Math.abs(g.actual).toFixed(1) +
        ' m/s',
      'W S 전후진',
      'A D 선회',
      'Space 제동',
    ]
    if (d <= r && (!g.salvaged || (!g.armor && !g.drive))) hints.push('E 회수')
    if (!g.engaged && g.salvaged) hints.push('B 조립')
    if (!g.salvaged) hints.push('우클릭 시점 · 휠 줌')
    if (fight && g.hp < C.hp && g.scrap >= C.repairCost && !g.repair)
      hints.push('R 수리 (고철 5)')
    hints.push('Esc 일시정지')
    label('controls', hints.join('　│　'))
  }
  return { prefs, update }
}
