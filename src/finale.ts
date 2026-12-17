import { damage, absorbed, levels } from './difficulty.ts'
import { C, distance, drives } from './config.ts'
import { covered, selectImpact, shoot } from './combat.ts'
import { change, stopService } from './service.ts'
import { online } from './power.ts'
import { tell, type Game } from './state.ts'
import { arrived, rotate, pads, sheltered, duration } from './ring.ts'
import { slot, specials, closeCargo } from './inventory.ts'
export function shielded(g: Game) {
  return online(g, 'shield') && covered(g)
}
function silence(g: Game) {
  const n = g.north
  n.charge = false
  n.reboot = n.left = g.pulse = 0
  n.target = -1
  g.shots = []
  g.armor = 0
  g.cue = ''
  g.bus.tone = ''
}
export function hazard(g: Game, id: number) {
  const n = g.north
  if (
    !n.active ||
    !n.inside ||
    n.count >= 3 ||
    g.mode !== 'drive' ||
    g.processed.includes(id) ||
    ![1, 3].includes(n.phase)
  )
    return
  g.processed.push(id)
  let loss = 0
  if (n.phase === 1) {
    if (n.charge) {
      n.denied++
      n.charge = false
      n.reboot = 12
      return tell(g, '중계기 차단 · 피해 없음', 'block')
    }
    g.pulse = 1
    if (shielded(g)) {
      loss = 4
      g.blocks++
      tell(
        g,
        {
          key: 'sideBlock',
          params: { amount: absorbed(g, 12), loss: damage(g, 4) },
        },
        'block',
      )
    } else {
      loss = 12
      const dx = g.enemy.x - g.p.x,
        dz = g.enemy.z - g.p.z
      const p = selectImpact(g, dx, dz, Math.hypot(dx, dz))
      if (p) change(g, p, p.hp - 10)
      tell(
        g,
        '충격파 · 코어 −' + damage(g, 12) + (p ? ' · ' + p.cell + ' −10' : ''),
        'hit',
      )
    }
  } else if (sheltered(g.p)) {
    n.shelters++
    tell(g, '기둥 엄폐 · 피해 없음', 'block')
  } else {
    loss = 10
    tell(g, { key: 'storm', params: { amount: damage(g, 10) } }, 'hit')
  }
  if (loss) g.flash = 0.32
  g.hp = Math.max(0, g.hp - damage(g, loss))
  g.deck.find((p) => p.kind === 'core')!.hp = g.hp
}
function relay(g: Game, dt: number) {
  const n = g.north
  if (n.charge) return
  if (n.reboot > 0) {
    n.reboot = Math.max(0, n.reboot - dt)
    if (n.reboot > 1e-8) return
    n.reboot = 0
    for (const p of n.relays) p.hp = 30
  }
  const list = n.relays
  let best = -1,
    d = C.shotRange
  list.forEach((p, i) => {
    const gap = distance(p, g.p)
    if (p.hp && gap <= d) {
      best = i
      d = gap
    }
  })
  if (best !== n.target) g.shots = []
  n.target = best
  if (best < 0) {
    g.gun = Math.max(0, g.gun - dt)
    return
  }
  const p = list[best]
  p.hp = Math.max(0, p.hp - shoot(g, p, dt))
  if (!p.hp) {
    n.charge = true
    n.target = -1
    g.shots = []
    tell(g, '중계기 정지 · 충격파 차단', 'block')
  }
}
export function capture(g: Game, dt: number) {
  const n = g.north,
    p = pads[n.count]
  if (!p || !n.inside || !g.hp || g.mode !== 'drive') return
  if (distance(g.p, p) > 16) {
    const prev = n.outside
    n.outside += dt
    n.progress = Math.max(
      0,
      n.progress - 0.5 * Math.max(0, n.outside - Math.max(2, prev)),
    )
    return
  }
  n.outside = 0
  n.progress += dt
  n.seconds[n.count] += dt
  if (n.progress + 1e-8 < p.need) return
  n.count++
  n.progress = 0
  if (n.count === 3) {
    silence(g)
    n.unseal = 3
  }
  tell(
    g,
    { key: 'beacons', params: { count: n.count, locks: 3 - n.count } },
    'collect',
  )
}
export function finish(g: Game) {
  if (g.mode !== 'ending') return
  g.north.rewards = ['온실용 집수 장치', '온실 호송형 설계도']
  g.mode = 'won'
}
export function finalTick(g: Game, dt: number) {
  const n = g.north
  rotate(g, dt)
  if (n.inside && n.count < 3 && g.hp > 0) {
    relay(g, dt)
    n.left -= dt
    if (n.left <= 1e-8) {
      if (n.phase === 1 || n.phase === 3) hazard(g, ++g.waveSeq)
      n.phase = n.phase === 4 ? 1 : n.phase + 1
      n.left = duration[n.phase]
      if (n.phase === 1 || n.phase === 3) g.cue = 'drop'
    }
  }
  if (g.hp <= 0) {
    g.mode = 'lost'
    silence(g)
    stopService(g)
    closeCargo(g)
    return
  }
  capture(g, dt)
  if (arrived(g)) {
    g.mode = 'ending'
    silence(g)
    stopService(g)
    closeCargo(g)
    g.speed = g.actual = g.omega = g.turnRate = 0
  }
}
export function report(g: Game) {
  const n = g.north,
    s = slot(g)
  const rows = [
    ...g.history,
    { time: g.time, hp: g.hp, cost: g.cost, blocks: g.blocks },
  ]
  return [
    ...rows.map(
      (r, i) =>
        ['소금 평원', '공업지대', '북부 집수탑'][i] +
        '　' +
        r.time.toFixed(1) +
        '초 · 코어 ' +
        Math.ceil(r.hp) +
        ' · 정비비 ' +
        r.cost +
        ' · 방어 ' +
        r.blocks +
        '회',
    ),
    levels[g.difficulty].name +
      ' · 원정 합계　' +
      rows.reduce((v, r) => v + r.time, 0).toFixed(1) +
      '초 · 정비비 ' +
      rows.reduce((v, r) => v + r.cost, 0) +
      ' 고철',
    n.route +
      '　/　' +
      drives[g.kind].name +
      ' · ' +
      (s ? specials[s.kind].name : '빈 슬롯'),
    '점유 체류　' +
      n.seconds.map((v, i) => i + 1 + '번 ' + v.toFixed(1) + '초').join(' · '),
    '최종전　방어 ' +
      g.blocks +
      ' · 엄폐 ' +
      n.shelters +
      ' · 중계기 차단 ' +
      n.denied,
    n.rewards.length
      ? '획득　' + n.rewards.join(' · ')
      : '온실 코어 파괴 · 승강장 보급 직후부터 재도전',
  ].join('\n')
}
