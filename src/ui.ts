import { cargoUI } from './cargoUI.ts'
import { specials } from './inventory.ts'
import { drives, kinds, course, roadNames } from './config.ts'
import { trainingUI, signals } from './training.ts'
import { foes } from './opponents.ts'
import { returning, summary } from './inventory.ts'
import { closeGarage } from './garage.ts'
import { road, recordText } from './course.ts'
import { powerUI } from './powerUI.ts'
import { online } from './power.ts'
import { nearest } from './salvage.ts'
import { C, distance, type Point } from './config.ts'
import { sideName, fighting, type Game, fresh } from './state.ts'
import { target } from './mission.ts'
import { editorUI } from './editorUI.ts'
import { close } from './assembly.ts'
import { serviceUI } from './serviceUI.ts'
import { parts } from './deck.ts'
import { impact } from './combat.ts'
const el = (id: string) => document.getElementById(id)!
function label(id: string, value: string) {
  const e = el(id)
  if (e.textContent !== value) e.textContent = value
}
export function ui(
  g: Game,
  start: (practice?: boolean, training?: boolean) => void,
  reset: () => void,
  clear: () => void,
) {
  const prefs = { shake: true, sound: true }
  el('start').onclick = el('restart').onclick = () => {
    start()
  }
  el('sound').onclick = () => (prefs.sound = !prefs.sound)
  el('shake').onclick = () => (prefs.shake = !prefs.shake)
  el('resume').onclick = () => close(g)
  el('free').onclick = () => start(true)
  el('home').onclick = () => {
    Object.assign(g, fresh())
    reset()
  }
  for (const key of kinds) {
    const d = drives[key],
      card = el('pick-' + key)
    card.onclick = () => {
      g.choice = key
      g.garageError = ''
    }
    card.lastElementChild!.innerHTML =
      '<strong>' +
      d.name +
      '</strong><b>' +
      d.advantage +
      '</b><p>전진 ' +
      d.speed +
      '　후진 ' +
      d.reverse +
      ' m/s</p>' +
      d.hint
  }
  el('leaveBay').onclick = () => closeGarage(g)
  el('swap').onclick = () => closeGarage(g, true)
  const updateCargo = cargoUI(g, clear)
  const updateTraining = trainingUI(g, reset, () => start(false, true))
  const updateHealth = serviceUI(g)
  const updatePower = powerUI(g)
  const updateDeck = editorUI(g)
  function update(
    marker: (q: Point) => { top: number; left: number; angle: number },
  ) {
    updateCargo()
    updatePower()
    updateTraining()
    el('drive').classList.toggle('dueling', g.training)
    updateHealth()
    for (const id of [
      'match',
      'garage',
      'title',
      'preview',
      'drive',
      'build',
      'pause',
      'end',
    ])
      el(id).hidden =
        id !== (g.mode === 'lost' || g.mode === 'won' ? 'end' : g.mode)
    if (
      g.mode === 'match' ||
      (g.training && (g.mode === 'lost' || g.mode === 'won'))
    )
      return
    if (g.mode === 'garage') {
      for (const key of kinds)
        el('pick-' + key).setAttribute('aria-pressed', String(g.choice === key))
      label(
        'garageInfo',
        g.garageError ||
          '장착 중　' + drives[g.kind].name + '　 →　 ' + drives[g.choice].name,
      )
      el('records').hidden = g.practice
      const rows = [
        '최단 회차 · 초',
        '소금길',
        '깊은 모래',
        '부서진 노면',
        '총시간',
      ]
      for (const key of kinds)
        rows.push(
          drives[key].name,
          ...(g.trial.best[key]?.map((v) => v.toFixed(2)) ??
            Array(4).fill('미측정')),
        )
      const html = rows.map((v) => '<span>' + v + '</span>').join('')
      if (el('records').innerHTML !== html) el('records').innerHTML = html
      return
    }
    if (g.mode === 'preview') return updateDeck()
    if (g.mode === 'title') return
    if (g.mode === 'pause') {
      label('sound', '소리　' + (prefs.sound ? '켜짐' : '꺼짐'))
      label('shake', '화면 흔들림　' + (prefs.shake ? '켜짐' : '꺼짐'))
      return
    }
    if (g.mode === 'build') return updateDeck()
    if (g.mode !== 'drive') {
      label('result', g.mode === 'won' ? '귀환 성공' : '출격 실패')
      label(
        'stats',
        [
          returning(g)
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
          '코어 수리　' + g.repairs + '회　 /　파손　' + g.broken + '회',
          '모듈 정비　수동 ' +
            g.moduleRepairs +
            '회 · 드론 파견 ' +
            g.dispatches +
            '회 · 비상 ' +
            g.emergencies +
            '회',
          '수동 회수　고철 ' +
            g.manual +
            ' · 회로 ' +
            g.foundCircuits +
            '　 /　자동 회수　고철 ' +
            g.auto,
          '제작　' + (g.crafted.join(' · ') || '없음'),
          '드론 복구　' +
            g.restores +
            '회　 /　잔여 고철 ' +
            g.scrap +
            ' · 회로 ' +
            g.circuits,
          summary(g),
        ].join('\n'),
      )
      return
    }
    const [q, name, r] = target(g),
      d = distance(g.p, q),
      fight = fighting(g)
    label('hp', Math.ceil(g.hp) + ' / ' + C.hp)
    ;(el('core') as HTMLMeterElement).value = g.hp
    label('task', name)
    label('scrap', '고철 ' + g.scrap + '　회로 ' + g.circuits)
    const route = el('route'),
      site = nearest(g, 'guide')
    route.hidden =
      !site || (g.engaged && !site.reward) || g.bus.panel || g.service
    if (site && !route.hidden) {
      const at = marker(site),
        dist = Math.ceil(distance(g.p, site))
      const x = Math.max(
          site.reward ? 32 : 13,
          Math.min(site.reward ? 74 : 87, at.left),
        ),
        y = Math.max(35, Math.min(site.reward ? 59 : 70, at.top))
      route.style.left = x + '%'
      route.style.top =
        (r &&
        Math.abs(x - marker(q).left) < 16 &&
        Math.abs(y - marker(q).top) < 12
          ? y + 10
          : y) + '%'
      const arrow = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][
        (Math.round((at.angle * 4) / Math.PI) + 8) % 8
      ]
      label(
        'route',
        arrow +
          ' 선택 · ' +
          site.name +
          ' ' +
          dist +
          'm' +
          (site.reward && dist <= site.radius
            ? '\nE 회수 · ' + specials[site.reward].effect
            : '') +
          (g.craneTarget
            ? ' · 자동 ' + Math.round((100 * g.craneClock) / C.craneTime) + '%'
            : ''),
      )
    }
    el('reward').hidden =
      g.rewardTime <= 0 ||
      g.notice > 0 ||
      g.bus.panel ||
      (fight && g.ai.phase === 'warn')
    label('reward', g.reward)
    el('enemy').hidden = !fight
    el('alert').hidden = !fight || g.ai.phase !== 'warn'
    const powered = online(g, 'shield'),
      { blocked: ok, target: victim } = impact(g)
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
            ? '◆ ' + sideName(g.side) + ' 방어 가능 · 모듈 피해 없음'
            : (powered ? '⚠ ' + turn + ' 선회' : '⚠ 방어막 정지') +
              (victim
                ? '\n예상 피해 · ' +
                  victim.cell +
                  ' ' +
                  parts[victim.kind].name +
                  ' −' +
                  C.moduleHit
                : ' · 코어 −16')),
    )
    signals(g)
    const m = el('marker'),
      pos = marker(q)
    m.hidden = !r
    if (g.cargo.panel === 'read') pos.left = Math.min(45, pos.left)
    if (g.training && pos.left > 35 && pos.left < 65 && pos.top < 47)
      pos.left = 69
    m.style.left =
      Math.max(g.bus.panel || g.service ? 35 : g.engaged ? 21 : 0, pos.left) +
      '%'
    m.style.top =
      Math.max(
        pos.left < 30
          ? 31
          : pos.left > 70 && (g.bus.warning || g.bus.reduced)
            ? 40
            : pos.left > 70
              ? 36
              : fight && g.ai.phase === 'warn'
                ? 36
                : 23,
        Math.min(77, pos.top),
      ) + '%'
    ;(m.firstElementChild as HTMLElement).style.transform =
      'rotate(' + pos.angle + 'rad)'
    m.lastElementChild!.textContent =
      (fight ? (ok && g.foe === 'saw' ? '◆ ' : foes[g.foe].name + ' ') : '') +
      Math.ceil(d) +
      ' m'
    el('notice').hidden = g.notice <= 0
    label('notice', g.message)
    const t = g.trial
    const bay = distance(g.p, C.start) <= course.garage && !g.engaged
    const trial = t.next
      ? '시험로　' +
        (t.next % 2 ? roadNames[(t.next - 1) / 2] : '지형 적응') +
        '　 /　 ' +
        (g.time - t.start).toFixed(2) +
        '초　 ·　 다음 선 ' +
        Math.ceil(course.gates[t.next] - g.p.x) +
        'm'
      : t.until > g.time
        ? '소금길 / 모래 / 단차 / 총시간　 ' + recordText(t.last)
        : bay
          ? 'G　정비소　　│　　시험로　동쪽 40m →'
          : ''
    el('trial').hidden = !trial
    label('trial', trial)
    const hints = [
      drives[g.kind].name +
        ' · ' +
        roadNames[g.training ? 0 : road(g.p.x, g.p.z)],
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
    const interact = nearest(g, 'manual')
    if (interact && !interact.reward) hints.push('E ' + interact.name + ' 회수')
    if (!g.engaged && g.salvaged) hints.push('B 조립')
    if (!g.salvaged) hints.push('우클릭 시점 · 휠 줌')
    if (
      g.engaged &&
      (g.hp < C.hp || g.selected !== 'B2') &&
      g.scrap >= C.repairCost &&
      !g.repair
    )
      hints.push('R 수리 (고철 5)')
    hints.push('Esc 일시정지')
    label('controls', hints.join('　│　'))
  }
  return { prefs, update }
}
