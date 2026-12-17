import type { Game } from './state.ts'
import { foes } from './opponents.ts'
export function warning(g: Game) {
  const n = g.north
  if (!g.armor || g.mode !== 'drive') return 0
  if (n.active)
    return n.inside && n.count < 3 && (n.phase === 1 || n.phase === 3)
      ? n.left
      : 0
  return g.ai.phase === 'warn' ? g.wave : 0
}
export function signals() {
  let gear: Game['gear'] | undefined,
    last = -1,
    impact = -1,
    steps = 0,
    alive = false,
    gate = false,
    count = 0,
    open = false
  return (g: Game) => {
    const reset = gear !== g.gear
    if (reset) {
      gear = g.gear
      last = impact = -1
      steps = 0
      alive = !!g.armor
      gate = false
      count = g.north.count
      open = false
    }
    const left = warning(g),
      n = g.north
    const alarm = left > 0 && last !== g.waveSeq
    if (alarm) last = g.waveSeq
    const hit =
      g.mode === 'drive' &&
      g.waveSeq !== impact &&
      ['hit', 'block'].includes(g.cue)
    if (hit) impact = g.waveSeq
    const event = {
      reset,
      alarm,
      left,
      hit,
      steps,
      death: alive && !g.armor && g.hp > 0,
      lock:
        (!gate && n.opening) ||
        count < n.count ||
        (!open && !!g.port.active && !g.armor),
      progress: left
        ? 1 - left / (n.active ? 5 : g.port.active ? 6 : foes[g.foe].wind)
        : 0,
    }
    steps = g.gear.steps
    alive = !!g.armor
    gate = n.opening
    count = n.count
    open = g.port.active && !g.armor
    return event
  }
}
export type Events = ReturnType<ReturnType<typeof signals>>
