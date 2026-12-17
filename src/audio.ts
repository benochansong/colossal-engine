import { foes, type Foe } from './opponents.ts'
export function audio() {
  let warning: OscillatorNode | undefined
  let ctx: AudioContext | undefined,
    master: GainNode,
    motor: OscillatorNode,
    volume: GainNode
  return {
    start() {
      if (!window.AudioContext) return
      if (!ctx) {
        ctx = new AudioContext()
        master = ctx.createGain()
        master.connect(ctx.destination)
        motor = ctx.createOscillator()
        motor.type = 'triangle'
        const gain = (volume = ctx.createGain())
        gain.gain.value = 0.11
        motor.connect(gain).connect(master)
        motor.start()
      }
      motor.frequency.cancelScheduledValues(ctx.currentTime)
      motor.frequency.value = 42
      volume.gain.cancelScheduledValues(ctx.currentTime)
      volume.gain.value = 0.06
      void ctx.resume()
    },
    update(
      on: boolean,
      speed: number,
      cue: string,
      preview: boolean,
      kind: string,
      foe: Foe,
    ) {
      if (!ctx) return
      const t = ctx.currentTime
      if (!on && warning) {
        warning.stop()
        warning = undefined
      }
      master.gain.setTargetAtTime(on ? 1 : 0, t, 0.025)
      volume.gain.setTargetAtTime(preview ? 0 : 0.06 + speed * 0.006, t, 0.09)
      motor.frequency.setTargetAtTime(
        (kind === 'wheel' ? 78 : kind === 'leg' ? 31 : 42) +
          Math.abs(speed) * (kind === 'wheel' ? 6 : 4),
        t,
        0.06,
      )
      if (!cue || !on) return
      const osc = ctx.createOscillator(),
        gain = ctx.createGain()
      if (cue === 'warn') {
        warning = osc
        osc.onended = () => {
          if (warning === osc) warning = undefined
        }
      }
      osc.type =
        cue === 'splash' ? 'triangle' : cue === 'hit' ? 'sawtooth' : 'sine'
      osc.frequency.setValueAtTime(
        cue === 'warn'
          ? foes[foe].tone
          : cue === 'splash'
            ? 310
            : cue === 'step'
              ? 92
              : cue === 'drop'
                ? 540
                : cue === 'restore'
                  ? 260
                  : cue === 'collect'
                    ? 440
                    : cue === 'block'
                      ? 780
                      : 140,
        t,
      )
      osc.frequency.exponentialRampToValueAtTime(
        cue === 'warn'
          ? foes[foe].tone * 1.5
          : cue === 'drop'
            ? 130
            : cue === 'restore'
              ? 720
              : cue === 'collect'
                ? 880
                : cue === 'block'
                  ? 350
                  : 42,
        t + 0.25,
      )
      gain.gain.setValueAtTime(0.14, t)
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35)
      osc.connect(gain).connect(master)
      osc.start()
      osc.stop(t + 0.36)
    },
  }
}
