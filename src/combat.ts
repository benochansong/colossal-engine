import { advanceEnemy, disarm, recover } from './behavior.ts'
import { foes } from './opponents.ts'
import { local, parts, type Item } from './deck.ts'
import { change, stopService } from './service.ts'
import { online, updateFault, endFault, waveFired } from './power.ts'
import { C, distance } from './config.ts'
import { fighting, tell, type Game } from './state.ts'
export function covered(g: Game) {
  const dx = g.enemy.x - g.p.x,
    dz = g.enemy.z - g.p.z
  return (
    (g.side * (dx * Math.cos(g.yaw) + dz * Math.sin(g.yaw))) /
      Math.hypot(dx, dz) >=
    C.threshold - 1e-10
  )
}
export function impact(g: Game) {
  const d = distance(g.p, g.enemy)
  const blocked = online(g, 'shield') && covered(g)
  let target: Item | undefined
  if (d > C.waveRange || blocked)
    return { outside: d > C.waveRange, blocked, target: undefined }
  const dx = g.enemy.x - g.p.x,
    dz = g.enemy.z - g.p.z,
    c = Math.cos(g.yaw),
    s = Math.sin(g.yaw)
  const x = d ? (dx * c + dz * s) / d : 0,
    z = d ? (dz * c - dx * s) / d : -1
  const scores = g.deck
    .filter((p) => p.hp > 0 && p.kind !== 'core')
    .map((p) => {
      const v = local(p.cell)
      return { p, score: x * v.x + z * v.z, r: v.x * v.x + v.z * v.z }
    })
  scores.sort(
    (a, b) =>
      (Math.abs(a.score - b.score) > 1e-8 ? b.score - a.score : 0) ||
      a.r - b.r ||
      Number(a.p.cell[1]) - Number(b.p.cell[1]) ||
      a.p.cell.localeCompare(b.p.cell),
  )
  target = scores[0]?.p
  return { outside: false, blocked: false, target }
}
export function strike(g: Game, id: number) {
  if (!fighting(g) || g.mode !== 'drive' || g.processed.includes(id)) return
  g.processed.push(id)
  const { outside, blocked, target } = impact(g)
  if (outside) {
    g.ai.miss++
    return tell(g, '범위 이탈 · 피해 없음')
  }
  g.pulse = 1
  g.flash = 0.32
  if (blocked) {
    g.hp -= C.blocked
    g.blocks++
    g.ai.success++
    tell(
      g,
      g.training
        ? (g.side < 0 ? '좌현' : '우현') + ' 방어 · 12 흡수'
        : '방어 성공 · 12 흡수',
      'block',
    )
  } else {
    g.ai.fail++
    g.hp -= C.hit
    if (target) change(g, target, target.hp - C.moduleHit)
    tell(
      g,
      '코어 손상 −16' +
        (target
          ? ' · ' +
            target.cell +
            ' ' +
            parts[target.kind].name +
            (target.hp ? ' −20' : ' 파손')
          : ''),
      'hit',
    )
  }
  g.hp = Math.max(0, g.hp)
  g.deck.find((p) => p.kind === 'core')!.hp = g.hp
  if (!g.hp) {
    g.mode = 'lost'
    disarm(g)
    stopService(g)
    return
  }
  waveFired(g)
}
export function resolveAttack(g: Game, id: number) {
  if (g.foe === 'saw') return strike(g, id)
  if (
    !fighting(g) ||
    g.mode !== 'drive' ||
    g.processed.includes(id) ||
    g.ai.phase !== 'resolve'
  )
    return
  g.processed.push(id)
  const a = g.ai,
    f = foes[g.foe],
    echo = g.foe === 'echo'
  if (!echo && distance(g.enemy, g.p) > f.range) {
    a.miss++
    tell(g, '범위 이탈 · 다시 이동 가능')
    return
  }
  const ok = echo ? !!a.marked && distance(a.marked, g.p) > f.range : a.still
  if (ok) {
    a.success++
    tell(
      g,
      echo ? '원 밖 이동 성공' : '정지 유지 성공 · 다시 이동 가능',
      'block',
    )
  } else {
    a.fail++
    g.hp = Math.max(0, g.hp - f.hit)
    g.flash = 0.32
    g.deck.find((p) => p.kind === 'core')!.hp = g.hp
    tell(
      g,
      (echo ? '공명 원 안' : '정지 유지 부족 · 다시 이동 가능') +
        ' · 코어 −' +
        f.hit,
      'hit',
    )
    if (!g.hp) {
      g.mode = 'lost'
      disarm(g)
      stopService(g)
    }
  }
}
export function combat(g: Game, dt: number) {
  const e = g.enemy,
    p = g.p,
    d = distance(p, e)
  if (!g.engaged && g.side && d <= C.engage) {
    g.engaged = true
    tell(g, foes.saw.hint)
  }
  if (fighting(g)) {
    updateFault(g, dt)
    const due = advanceEnemy(g, dt)
    const range = distance(p, e)
    const active = online(g, 'turret')
    if (active) g.gun = Math.max(0, g.gun - dt)
    if (
      active &&
      range <= C.shotRange &&
      g.gun < 1e-8 &&
      g.shots.length < C.maxShots
    ) {
      g.shots.push({
        x: p.x + 8 * Math.sin(g.yaw),
        z: p.z - 8 * Math.cos(g.yaw),
      })
      g.gun = C.shotDelay
    }
    let damage = 0
    g.shots = g.shots.filter((b) => {
      const gap = distance(b, e),
        step = C.projectile * dt
      if (gap <= step + 5) {
        if (!g.ai.veil) damage += C.damage
        return false
      }
      b.x += ((e.x - b.x) * step) / gap
      b.z += ((e.z - b.z) * step) / gap
      return true
    })
    if (due && (g.training || g.armor > damage)) {
      resolveAttack(g, ++g.waveSeq)
      if (g.hp > 0) recover(g)
    }
    g.armor = Math.max(0, g.armor - damage)
    if (!g.armor) {
      endFault(g)
      disarm(g)
      if (g.training) {
        g.mode = g.hp ? 'won' : 'lost'
        stopService(g)
      } else tell(g, '톱니 정지 · 잔해로 접근하세요', 'collect')
    }
  }
}
