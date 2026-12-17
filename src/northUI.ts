import { source as originalText } from './i18n.ts'
import { distance } from './config.ts'
import type { Game } from './state.ts'
import { pads, phases, sheltered } from './ring.ts'
import { shielded } from './finale.ts'
import { online } from './power.ts'
const el = (id: string) => document.getElementById(id)!
const text = (id: string, s: string) => {
  if (originalText(el(id)) !== s) el(id).textContent = s
}
export const announcement =
  '미납 통행료가 있습니다. 마지막 화물의 인도를 요청합니다.'
export function radio() {
  let playing = false
  const stop = () => {
    if (playing) {
      speechSynthesis.cancel()
      playing = false
    }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  })
  return (g: Game, on: number) => {
    const n = g.north
    if (!('speechSynthesis' in window)) return
    if (
      !on ||
      !n.active ||
      n.inside ||
      g.mode !== 'drive' ||
      g.cargo.panel === 'manage' ||
      document.hidden
    ) {
      stop()
      return
    }
    if (g.time < n.broadcast) return
    const voice = speechSynthesis
      .getVoices()
      .find((v) => v.localService && v.lang.startsWith('ko'))
    if (!voice) {
      n.broadcast = g.time + 1
      return
    }
    n.broadcast = g.time + 16
    const line = new SpeechSynthesisUtterance(announcement)
    line.voice = voice
    line.rate = 0.89
    line.pitch = 0.7
    line.volume = 0.62 * on
    speechSynthesis.speak(line)
    playing = true
  }
}
export function northHUD(g: Game) {
  const n = g.north,
    p = pads[n.count],
    fight = n.inside && !!p
  const panel = g.bus.panel || g.service || g.cargo.panel !== 'closed'
  el('advice').hidden =
    el('hold').hidden =
    el('enemy').hidden =
    el('alert').hidden =
    el('trial').hidden =
      true
  text('missionName', '03　세금왕의 마지막 통행료')
  const meter = el('occupy') as HTMLMeterElement
  meter.hidden = !fight
  const sign = el('toll')
  sign.classList.remove('danger')
  el('marker').style.top =
    Math.max(30, parseFloat(el('marker').style.top)) + '%'
  if (!n.inside) {
    const alerts = []
    if (g.hp <= 30) alerts.push('코어 위험 · R 수리')
    for (const m of g.deck)
      if (m.kind === 'generator' && !m.hp)
        alerts.push(m.cell + ' 발전기 파손 · H/R')
    if (!online(g, 'shield'))
      alerts.push(
        g.deck.some((m) => m.kind === 'shield' && !m.hp)
          ? '방어막 파손 · H/R'
          : '방어막 정지 · P 켜기 / Q 방어 우선',
      )
    text(
      'locks',
      n.opening
        ? n.gate
          ? '남문 개방　' + n.gate.toFixed(1) + '초'
          : '통과 중 · 닫힘 보류'
        : '회전 중 →　개방까지 ' + n.gate.toFixed(1) + '초',
    )
    text(
      'dangerLine',
      panel
        ? '마지막 종자 온실을 지키세요'
        : g.p.z >= 165
          ? '마지막 종자 온실 · 보급 +20　 G 구동계　 I 장비　 H 정비\n빠른 돌파 · 8륜과 보조 구동기\n방어 중심 · 무한궤도 또는 6족과 가동 중인 방어막'
          : '전진해 차체 전체를 고리 안으로 이동',
    )
    text('relayLine', alerts.join('　'))
    if (!panel && g.notice <= 0 && g.time % 16 < 7) {
      el('notice').hidden = false
      text('notice', '세금왕　“' + announcement + '”')
    }
  } else if (fight) {
    meter.value = n.progress / p.need
    const inside = distance(g.p, p) <= 16
    text(
      'locks',
      '잠금 ' +
        (3 - n.count) +
        ' / 3　·　신호기 ' +
        (n.count + 1) +
        '　' +
        Math.floor(100 * meter.value) +
        '%　' +
        n.progress.toFixed(1) +
        ' / ' +
        p.need +
        '초',
    )
    let tip = phases[n.phase] + ' ' + n.left.toFixed(1) + '초　'
    if (n.phase === 1)
      tip += n.charge
        ? '중계기 정지 · 충격파 차단'
        : shielded(g)
          ? '◆ 방어 가능'
          : online(g, 'shield')
            ? (Math.sin(
                Math.atan2(g.enemy.x - g.p.x, g.p.z - g.enemy.z) -
                  g.yaw -
                  (g.side * Math.PI) / 2,
              ) > 0
                ? 'D ↷'
                : 'A ↶') + ' 측면 정렬'
            : '방어막 정지 · P 확인'
    else if (n.phase === 3)
      tip += sheltered(g.p) ? '◆ 엄폐 성공' : '기둥 동쪽 청록색 띠로 이동'
    else
      tip += inside
        ? '점유 중'
        : n.progress
          ? n.outside <= 2
            ? '점유 보존 중'
            : '점유 감소 중'
          : '금빛 원으로 진입'
    sign.classList.toggle(
      'danger',
      (n.phase === 1 && !n.charge && !shielded(g)) ||
        (n.phase === 3 && !sheltered(g.p)),
    )
    text('dangerLine', tip)
    text(
      'relayLine',
      n.charge
        ? '충격파 차단권 1회'
        : n.reboot
          ? '중계기 복구 ' + n.reboot.toFixed(1) + '초'
          : !online(g, 'turret')
            ? '포탑 정지 · 직접 방어'
            : n.target < 0
              ? '중계기 사거리 밖'
              : '중계기 ' + n.relays[n.target].hp + ' / 30　· 자동 사격',
    )
  } else {
    text(
      'locks',
      n.open
        ? '징수 정지 · 북문 개방'
        : '장벽 개방 중　' + n.unseal.toFixed(1) + '초',
    )
    text('dangerLine', '마지막 종자 온실을 집수탑으로')
    text('relayLine', '')
  }
}
