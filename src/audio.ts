import type { Game } from './state.ts'
import { foes } from './opponents.ts'
import { slot } from './inventory.ts'
import { surface } from './port.ts'
import type { Options, Channel } from './options.ts'
import type { Events } from './signals.ts'
type Bus = Exclude<Channel, 'master'>
export function audio() {
  let ctx: AudioContext | undefined,
    motor: OscillatorNode,
    volume: GainNode,
    master: GainNode
  const buses = {} as Record<Bus, GainNode>
  const voices = new Map<AudioScheduledSourceNode, Bus>()
  const samples = new Map<string, AudioBuffer>()
  let beat = -1,
    lastLeft = 0,
    lastRight = 0,
    gear = '',
    prev = 'idle',
    starts = 0
  function cut(bus?: Bus) {
    for (const [source, b] of voices)
      if (!bus || bus === b) {
        source.stop()
        source.disconnect()
        voices.delete(source)
      }
  }
  function stop() {
    if (!ctx) return
    cut()
    master.gain.value = 0
    volume.gain.cancelScheduledValues(ctx.currentTime)
    volume.gain.value = 0
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop()
  })
  function start() {
    try {
      if (!ctx) {
        const c = (ctx = new AudioContext())
        master = c.createGain()
        master.gain.value = 0
        master.connect(c.destination)
        for (const key of ['music', 'effects', 'ambient', 'warning'] as const) {
          const gain = (buses[key] = c.createGain())
          gain.connect(master)
        }
        motor = c.createOscillator()
        motor.type = 'triangle'
        motor.frequency.value = 42
        volume = c.createGain()
        volume.gain.value = 0
        motor.connect(volume).connect(buses.effects)
        motor.start()
      }
      stop()
      void ctx.resume().catch(() => {})
    } catch {
      ctx = undefined
    }
  }
  function update(g: Game, p: Options, e: Events) {
    if (!ctx) return
    const c = ctx,
      t = c.currentTime,
      n = g.north,
      ending = g.mode === 'ending',
      time = ending ? n.ending : g.time
    const equipped = slot(g)?.kind ?? ''
    if (e.reset || prev !== g.mode || gear !== equipped) {
      cut()
      gear = equipped
      beat = -1
      lastLeft = lastRight = 0
      prev = g.mode
    }
    if (
      document.hidden ||
      !p.sound ||
      !p.master ||
      g.cargo.panel === 'manage' ||
      !['drive', 'preview', 'ending'].includes(g.mode)
    ) {
      stop()
      return
    }
    if (!e.left) cut('warning')
    master.gain.value = p.master / 100
    for (const k of Object.keys(buses) as Bus[])
      buses[k].gain.value = (p[k] / 100) * (k === 'music' && e.left ? 0.27 : 1)
    const speed = Math.abs(g.actual) + Math.abs(g.turnRate) * 4
    volume.gain.setTargetAtTime(
      (ending
        ? Math.max(0, 1 - time / 3) * 0.05
        : g.mode === 'preview'
          ? 0
          : 0.045 + speed * 0.005) * (e.left ? 0.3 : 1),
      t,
      0.06,
    )
    motor.frequency.setTargetAtTime(
      (g.kind === 'wheel' ? 70 : g.kind === 'leg' ? 28 : 42) +
        speed * 4 +
        Math.abs(g.speed - g.actual) * 2,
      t,
      0.09,
    )
    function play(
      bus: Bus,
      f: number,
      d: number,
      level: number,
      noise = 0,
      end = f,
    ) {
      if (!p[bus]) return
      if (voices.size >= 15) {
        if (bus === 'ambient') return
        const first =
          [...voices].find(([, b]) => b === 'ambient') ??
          [...voices].find(([, b]) => b !== 'warning')
        if (!first) return
        first[0].stop()
        first[0].disconnect()
        voices.delete(first[0])
      }
      let node: AudioScheduledSourceNode
      if (bus === 'music' || noise) {
        const key = [f, d, noise].join('/')
        let buffer = samples.get(key)
        if (!buffer) {
          buffer = c.createBuffer(1, Math.ceil(c.sampleRate * d), c.sampleRate)
          const a = buffer.getChannelData(0)
          let wind = 0
          for (let i = 0; i < a.length; i++) {
            const x = i / c.sampleRate,
              u = 2 * Math.PI * x * f
            wind = 0.82 * wind + 0.18 * (Math.random() * 2 - 1)
            a[i] =
              ((Math.sin(u) +
                0.26 * Math.sin(2.006 * u) +
                0.15 * Math.sin(3 * u)) *
                (1 - noise) +
                wind * noise * 2) *
              Math.min(1, x * 80) *
              Math.exp((-4 * x) / d)
          }
          if (samples.size > 64) samples.clear()
          samples.set(key, buffer)
        }
        const s = c.createBufferSource()
        s.buffer = buffer
        node = s
      } else {
        const o = c.createOscillator()
        o.frequency.setValueAtTime(f, t)
        o.frequency.exponentialRampToValueAtTime(end, t + d)
        node = o
      }
      const levelNode = c.createGain()
      levelNode.gain.setValueAtTime(level, t)
      levelNode.gain.exponentialRampToValueAtTime(0.0001, t + d)
      node.connect(levelNode).connect(buses[bus])
      voices.set(node, bus)
      starts++
      node.onended = () => {
        voices.delete(node)
        node.disconnect()
        levelNode.disconnect()
      }
      node.start()
      node.stop(t + d)
    }
    if (e.alarm)
      play(
        'warning',
        foes[g.foe].tone,
        Math.min(e.left, g.foe === 'echo' ? 2 : 0.85),
        0.24,
        0,
        foes[g.foe].tone * 1.75,
      )
    if (g.port.active && e.hit) play('ambient', 110, 0.97, 0.27, 0.83)
    if (e.death) play('effects', 73, 1.35, 0.38, 0.7)
    if (e.lock)
      play(
        'effects',
        60,
        0.85,
        g.port.active
          ? 0.42 / (1 + Math.hypot(g.p.x - g.enemy.x, g.p.z - g.enemy.z) / 75)
          : 0.33,
        0.42,
      )
    const cue = g.cue || g.bus.tone
    if (e.hit)
      play(
        'effects',
        cue === 'block' ? 880 : 151,
        0.7,
        0.28,
        0,
        cue === 'block' ? 520 : 33,
      )
    else if (
      (cue === 'collect' && (!e.alarm || !e.lock)) ||
      cue === 'restore' ||
      (cue === 'drop' && !e.left)
    )
      play(
        'effects',
        cue === 'drop' ? 460 : 392,
        0.42,
        0.19,
        0,
        cue === 'drop' ? 90 : 784,
      )
    if (g.mode === 'preview') return
    for (const foot of g.gear.feet)
      if (foot.stamp > e.steps) {
        const wet = g.port.active && surface(foot.x, foot.z) === 3
        play(
          'effects',
          wet ? 332 : g.port.active || n.active ? 185 : 73,
          0.38,
          0.23,
          wet ? 0.9 : 0.4,
        )
      }
    const travel = Math.abs(g.left - lastLeft) + Math.abs(g.right - lastRight)
    if (travel > 1.7 && speed > 0.1) {
      lastLeft = g.left
      lastRight = g.right
      if (g.kind === 'track') play('effects', 135, 0.18, 0.11, 0.65)
      if (g.kind === 'wheel' && Math.abs(g.gear.slide) > 0.025)
        play('effects', 525, 0.25, 0.12, 0.87)
    }
    const b = Math.floor(time / (n.active && !ending ? 0.45 : 0.78))
    if (b === beat) return
    beat = b
    const note = [110, 165, 220, 196, 165, 147, 123.47, 165][b % 8]
    play(
      'music',
      note * (ending ? 3 : 1),
      ending ? 1.9 : 1.4,
      0.13,
      ending ? 0 : 0.09,
    )
    if (n.active && !ending)
      for (let i = 0; i <= n.count; i++)
        if ((b + i) % 2 === 0) play('music', 55 + 55 * i, 0.38, 0.095, 0.28)
    if (g.port.active) play('music', 330, 0.34, 0.08, 0.39)
    if (equipped && speed > 0.2 && !ending)
      play(
        'effects',
        { boost: 95, damper: 52, brake: 205, float: 340 }[equipped],
        0.5,
        0.045,
        0.17,
      )
    const near = 1 / (1 + Math.hypot(g.p.x - g.enemy.x, g.p.z - g.enemy.z) / 75)
    play('ambient', 48, 1.55, ending ? 0.17 : 0.085, 1)
    if (g.port.active) play('ambient', b % 3 ? 610 : 86, 0.8, 0.22 * near, 0.32)
    else if (b % 4 === 1) play('ambient', ending ? 710 : 258, 0.32, 0.07, 0.35)
  }
  return {
    start,
    update,
    get active() {
      return voices.size + (volume?.gain.value ? 1 : 0)
    },
    get starts() {
      return starts
    },
  }
}
