import { damage, absorbed } from './difficulty.ts'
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
  target = selectImpact(g, g.enemy.x - g.p.x, g.enemy.z - g.p.z, d)
  return { outside: false, blocked: false, target }
}
export function selectImpact(g: Game, dx: number, dz: number, d: number) {
  const c = Math.cos(g.yaw),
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
  return scores[0]?.p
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
    g.hp -= damage(g, C.blocked)
    g.blocks++
    g.ai.success++
    tell(
      g,
      {
        key: 'block',
        params: { side: g.side < 0 ? '좌현' : '우현', amount: absorbed(g) },
      },
      'block',
    )
  } else {
    g.ai.fail++
    g.hp -= damage(g, C.hit)
    if (target) change(g, target, target.hp - C.moduleHit)
    tell(
      g,
      '코어 손상 −' +
        damage(g, C.hit) +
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
    g.hp = Math.max(0, g.hp - damage(g, f.hit))
    g.flash = 0.32
    g.deck.find((p) => p.kind === 'core')!.hp = g.hp
    tell(
      g,
      (echo ? '공명 원 안' : '정지 유지 부족 · 다시 이동 가능') +
        ' · 코어 −' +
        damage(g, f.hit),
      'hit',
    )
    if (!g.hp) {
      g.mode = 'lost'
      disarm(g)
      stopService(g)
    }
  }
}
export const halfBand = 9
export function safeSide(g: Game) {
  const x = g.port.band
  return x > 58
    ? -1
    : x < -58
      ? 1
      : g.p.x > x
        ? 1
        : g.p.x < x
          ? -1
          : x > 0
            ? -1
            : 1
}
function keeper(g: Game, dt: number) {
  const a = g.ai,
    h = g.port
  const goal = Math.max(-60, Math.min(60, g.p.x + Math.sin(g.time * 0.6) * 18))
  g.enemy.x += Math.max(-dt * 7, Math.min(dt * 7, goal - g.enemy.x))
  g.wave -= dt
  if (a.phase !== 'warn' && (a.phase !== 'recover' || g.wave <= 1e-8)) {
    const lanes = [-72, -36, 0, 36, 72]
    h.lane = lanes.reduce((a, b) =>
      Math.abs(a - g.p.x) <= Math.abs(b - g.p.x) ? a : b,
    )
    h.band = h.lane + Math.max(-18, Math.min(18, g.p.x - h.lane))
    a.phase = 'warn'
    g.wave = 6
    g.cue = 'drop'
  }
  return a.phase === 'warn' && g.wave <= 1e-8
}
export function release(g: Game, id: number) {
  if (
    !g.port.active ||
    !fighting(g) ||
    g.mode !== 'drive' ||
    g.ai.phase !== 'warn' ||
    g.processed.includes(id)
  )
    return
  g.processed.push(id)
  g.ai.phase = 'recover'
  g.wave = 3
  if (Math.abs(g.p.x - g.port.band) > halfBand) {
    g.port.evaded++
    return tell(g, '방류 회피 · 배수 중', 'block')
  }
  const p = selectImpact(g, 0, -1, 1)
  if (p) change(g, p, p.hp - 10)
  g.flash = 0.32
  g.hp = Math.max(0, g.hp - damage(g, 12))
  g.deck.find((p) => p.kind === 'core')!.hp = g.hp
  tell(
    g,
    '방류 · 코어 −' + damage(g, 12) + (p ? ' · ' + p.cell + ' −10' : ''),
    'hit',
  )
  if (!g.hp) {
    g.mode = 'lost'
    disarm(g)
    stopService(g)
  }
}
export function combat(g: Game, dt: number) {
  const e = g.enemy,
    p = g.p,
    d = distance(p, e)
  if (g.port.active) {
    if (!g.engaged && g.port.merged && !g.port.demo && d <= 75) g.engaged = true
  } else if (!g.engaged && g.side && d <= C.engage) {
    g.engaged = true
    tell(g, foes.saw.hint)
  }
  if (fighting(g)) {
    if (!g.port.active) updateFault(g, dt)
    const due = g.port.active ? keeper(g, dt) : advanceEnemy(g, dt)
    const damage = shoot(g, e, dt)
    if (due && (g.training || g.armor > damage)) {
      if (g.port.active) release(g, ++g.waveSeq)
      else {
        resolveAttack(g, ++g.waveSeq)
        if (g.hp > 0) recover(g)
      }
    }
    g.armor = Math.max(0, g.armor - damage)
    if (!g.armor) {
      endFault(g)
      disarm(g)
      if (g.training) {
        g.mode = g.hp ? 'won' : 'lost'
        stopService(g)
      } else
        tell(
          g,
          g.port.active
            ? '수문장 정지 · 30m 안에서 E로 부력판 회수'
            : '톱니 정지 · 잔해로 접근하세요',
          'collect',
        )
    }
  }
}

export function shoot(g: Game, e: { x: number; z: number }, dt: number) {
  const p = g.p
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
  return damage
}
