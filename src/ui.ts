import { source, display, t as translate } from './i18n.ts'
import { damage, absorbed, levels, selector } from './difficulty.ts'
import { ascend, retryNorth } from './expedition.ts'
import { report, finish } from './finale.ts'
import { northHUD } from './northUI.ts'
import { enter, retryPort, estimate, results } from './expedition.ts'
import { base, paths, surface, type Route } from './port.ts'
import { halfBand, safeSide } from './combat.ts'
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
  if (source(e) !== value) e.textContent = value
}
import { defaults, settings } from './options.ts'
export function ui(
  g: Game,
  start: (practice?: boolean, training?: boolean) => void,
  reset: () => void,
  clear: () => void,
  prepare: () => void,
  prepareNorth: () => void,
) {
  const difficulty = selector('level')
  const prefs = defaults()
  settings(prefs)
  el('ascend').onclick = () => {
    try {
      if (ascend(g, prepareNorth)) reset()
    } catch (e) {
      console.error(e)
      label('exitNote', '준비 실패 · 북부 집수탑으로 계속을 다시 누르세요')
    }
  }
  el('retryNorth').onclick = () => {
    if (retryNorth(g)) reset()
  }
  el('skip').onclick = () => finish(g)
  el('quality').onclick = () => {
    prefs.low = !prefs.low
    prefs.quality = prefs.low ? 0 : 1
  }
  el('nextRegion').onclick = () => {
    try {
      if (enter(g, source(el('stats')) || '', prepare)) reset()
    } catch (error) {
      console.error(error)
      label('exitNote', '지역 준비 실패 · 계속 버튼으로 다시 시도하세요.')
    }
  }
  el('retryPort').onclick = () => {
    if (retryPort(g)) reset()
  }
  el('exitRun').onclick = () => {
    Object.assign(g, fresh())
    reset()
  }
  el('start').onclick = el('restart').onclick = () => {
    start()
    g.difficulty = difficulty()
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
    const h = g.port,
      n = g.north
    el('toll').hidden = !n.active
    el('ascend').hidden = !h.active || g.mode !== 'won' || !returning(g)
    el('retryNorth').hidden = !n.active || g.mode !== 'lost'
    el('restart').hidden = g.training || (n.active && g.mode === 'lost')
    label('restart', n.active ? '새 원정　→' : '다시 출격　→')
    el('expedition').hidden = g.training
    el('retryPort').hidden = !h.active
    el('nextRegion').hidden = h.active || g.mode !== 'won' || !returning(g)
    if (!n.active && !g.training)
      label(
        'resultName',
        levels[g.difficulty].name +
          ' · ' +
          (h.active ? '02　닫힌 수문' : '01　소금길의 통행료'),
      )

    el('drive').classList.toggle('dueling', g.training)
    updateHealth()
    for (const id of [
      'ending',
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
    if (g.mode === 'ending') {
      label(
        'rainTitle',
        n.ending < 4
          ? '통행료 징수 종료'
          : n.ending < 7
            ? ''
            : '첫 비가 내렸다',
      )
      return
    }
    if (g.mode === 'garage') {
      for (const key of kinds)
        el('pick-' + key).setAttribute('aria-pressed', String(g.choice === key))
      label(
        'garageInfo',
        g.garageError ||
          '장착 중　' + drives[g.kind].name + '　 →　 ' + drives[g.choice].name,
      )
      el('records').hidden = g.practice || h.active || n.active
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
      if (el('records').innerHTML !== display(html))
        el('records').innerHTML = html
      return
    }
    if (g.mode === 'preview') return updateDeck()
    if (g.mode === 'title') return
    if (g.mode === 'pause') {
      el('quality').hidden = !h.active
      label('quality', '수면 효과　' + (prefs.low ? '낮음' : '높음'))
      label('sound', '소리　' + (prefs.sound ? '켜짐' : '꺼짐'))
      label('shake', '화면 흔들림　' + (prefs.shake ? '켜짐' : '꺼짐'))
      return
    }
    if (g.mode === 'build') return updateDeck()
    if (g.mode !== 'drive') {
      if (n.active) {
        label('resultName', '03　세금왕의 마지막 통행료')
        label(
          'result',
          g.mode === 'won' ? '첫 비가 내렸다' : '북부 집수탑 · 원정 실패',
        )
        label('stats', report(g))
        return
      }
      if (h.active) {
        label('result', g.mode === 'won' ? '침몰 공업지대 통과' : '원정 실패')
        label('stats', results(g))
        return
      }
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
          '방어 성공　' + g.blocks + '회　 /　흡수량 ' + g.blocks * absorbed(g),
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
                : ' · 코어 −' + damage(g, 16))),
    )
    signals(g)
    const fork = el('fork')
    fork.hidden =
      !h.active ||
      !!h.route ||
      g.service ||
      g.bus.panel ||
      g.cargo.panel !== 'closed'
    if (h.active) {
      label('missionName', '02　닫힌 수문')
      el('advice').hidden = true
      if (!fork.hidden) {
        const broken = g.deck
          .filter((p) =>
            p.kind === 'core'
              ? g.hp <= 30
              : !p.hp && ['turret', 'generator'].includes(p.kind),
          )
          .map((p) => p.cell + ' ' + parts[p.kind].name)
        const best =
          estimate(g, 'bridge') < estimate(g, 'canal') ? 'bridge' : 'canal'
        const card = (key: Route) => {
          const p = paths[key]
          return (
            '<div><b>' +
            p.name +
            '　' +
            p.length +
            'm</b><br>' +
            (key === 'bridge'
              ? '철판 ' +
                (p.length - p.slow) +
                ' · 파손 ' +
                p.slow +
                ' / 급굽이'
              : '포장 ' +
                (p.length - p.slow) +
                ' · 침수 ' +
                p.slow +
                ' / 감속') +
            '<br>고철 ' +
            p.scrap +
            (p.circuits ? ' + 회로 1' : '') +
            '　' +
            estimate(g, key).toFixed(2) +
            '초' +
            (best === key ? ' 추천' : '') +
            '</div>'
          )
        }
        const html =
          (distance(g.p, base) <= 25
            ? '정비소 · 고철 +15　 G 교체　H / R 정비　P 전력'
            : '진입선을 넘으면 이번 시도에서 경로가 확정됩니다') +
          (broken.length
            ? '<br>⚠ ' + broken.join(' · ') + '　H로 선택 후 R'
            : '') +
          '<section>' +
          card('bridge') +
          card('canal') +
          '</section><small>순수 주행 예상 · 정차, 가속, 굽이, 회수 제외</small>'
        if (fork.innerHTML !== display(html)) fork.innerHTML = html
      }
      if (fight) {
        if (!g.waveSeq) {
          el('advice').hidden = false
          label('advice', '측면 방어막은 방류를 막지 못합니다')
        }
        label(
          'enemy',
          '수문장　' +
            g.armor +
            ' / 180　· ' +
            (!online(g, 'turret')
              ? '포탑 정지'
              : d > 80
                ? '사거리 밖'
                : '자동 사격'),
        )
        const risk = Math.abs(g.p.x - h.band) <= halfBand
        el('alert').hidden = false
        el('alert').classList.toggle('danger', risk && g.ai.phase === 'warn')
        label(
          'alert',
          (g.ai.phase === 'warn'
            ? '방류　' +
              (risk
                ? (safeSide(g) < 0 ? '서쪽 ←' : '동쪽 →') + ' 빗금 밖으로'
                : '◇ 안전 지대')
            : '배수 · 재배치') +
            '　' +
            g.wave.toFixed(1) +
            '초',
        )
      }
    }

    const m = el('marker'),
      pos = marker(q)
    m.hidden = !r || (h.active && !h.route)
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
    const markerLabel =
      (n.active
        ? fight
          ? '신호기 ' + (n.count + 1) + '　'
          : ''
        : fight
          ? h.active
            ? '수문장 '
            : ok && g.foe === 'saw'
              ? '◆ '
              : foes[g.foe].name + ' '
          : '') +
      Math.ceil(d) +
      ' m'
    if (source(m.lastElementChild!) !== markerLabel)
      m.lastElementChild!.textContent = markerLabel
    el('notice').hidden = g.notice <= 0
    label(
      'notice',
      g.noticeKey
        ? translate(
            g.noticeKey,
            g.noticeKey === 'block'
              ? {
                  ...g.noticeParams,
                  side: display(String(g.noticeParams.side)),
                }
              : g.noticeParams,
          )
        : g.message,
    )
    const t = g.trial
    const bay = distance(g.p, C.start) <= course.garage && !g.engaged
    const trial = h.active
      ? h.demo
        ? '시범 방류 · 빗금 구역을 벗어나 물이 잔잔한 곳으로 이동하세요'
        : h.route && !h.merged
          ? h.meters.toFixed(0) + 'm　 /　 ' + h.elapsed.toFixed(1) + '초'
          : returning(g) && g.p.z > -330
            ? '수문 개방 · 정차 후 I로 부력판 장착 가능'
            : ''
      : t.next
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
        (n.active
          ? '북부'
          : h.active
            ? ['포장', '', '파손', '침수'][surface(g.p.x, g.p.z)]
            : roadNames[g.training ? 0 : road(g.p.x, g.p.z)]),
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
    if (g.difficulty === 'challenge') hints.splice(2)
    const interact = nearest(g, 'manual')
    if (interact?.reward && h.active) hints.push('E 부력판 회수')
    if (interact && !interact.reward) hints.push('E ' + interact.name + ' 회수')
    if (!n.active && !h.active && !g.engaged && g.salvaged) hints.push('B 조립')
    if (!g.salvaged && g.difficulty !== 'challenge')
      hints.push('우클릭 시점 · 휠 줌')
    if (
      (n.active || h.active || g.engaged) &&
      (g.hp < C.hp || g.selected !== 'B2') &&
      g.scrap >= C.repairCost &&
      !g.repair
    )
      hints.push('R 수리 (고철 5)')
    hints.push('Esc 일시정지')
    label('controls', hints.join('　│　'))
    if (n.active) northHUD(g)
  }
  return { prefs, update }
}
