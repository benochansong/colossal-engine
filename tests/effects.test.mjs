import test from 'node:test'
import assert from 'node:assert/strict'
import { signals } from '../src/signals.ts'
import { duel } from '../src/training.ts'
import { tick } from '../src/mission.ts'
import { validate } from '../src/validation.ts'
import { blank } from '../src/checkpoint.ts'
import { defaults } from '../src/options.ts'
test('행동당 경고와 결과 한 번, 취소와 재시도 분리', () => {
  const g = duel('saw', 'leg', -1),
    read = signals()
  g.ai.phase = 'warn'
  g.wave = 2
  assert.ok(read(g).alarm)
  assert.ok(!read(g).alarm)
  g.ai.phase = 'recover'
  assert.equal(read(g).left, 0)
  g.waveSeq++
  g.cue = 'hit'
  assert.ok(read(g).hit)
  assert.ok(!read(g).hit)
  g.armor = 0
  assert.ok(read(g).death)
  assert.ok(!read(g).death)
  Object.assign(g, duel('saw', 'leg', 1))
  assert.ok(read(g).reset)
  assert.equal(read(g).death, false)
})
test('기존 설정은 유지하고 새 항목만 보충', () => {
  const v = { ...blank(), schemaVersion: 1, revision: 1, savedAt: 1 }
  v.profile.settings = { sound: false, shake: false, low: true, garden: false }
  assert.deepEqual(validate(v).profile.settings, {
    ...defaults(),
    ...v.profile.settings,
    quality: 0,
  })
  assert.equal(v.profile.settings.quality, undefined)
  for (const invalid of [
    { quality: 4 },
    { reduce: 0 },
    { music: 101 },
    { master: -1 },
    { warning: '0' },
  ])
    assert.throws(() =>
      validate({
        ...v,
        profile: {
          ...v.profile,
          settings: { ...v.profile.settings, ...invalid },
        },
      }),
    )
})
test('효과 관찰 여부에 따른 모의 교전 판정 일치', () => {
  for (const foe of ['saw', 'bell', 'echo']) {
    const a = duel(foe, 'leg', 1),
      b = structuredClone(a),
      read = signals()
    for (let i = 0; i < 3000; i++) {
      const keys = new Set(i < 300 ? ['KeyW'] : [])
      tick(a, keys, 1 / 60)
      tick(b, keys, 1 / 60)
      read(a)
    }
    assert.deepEqual(a, b)
  }
})

import { audio } from '../src/audio.ts'
test('채널 음소거, 경고 종료와 탭 전환에서 활성 음원 정리', async () => {
  const live = new Set()
  class Source {
    frequency = {
      setValueAtTime() {},
      exponentialRampToValueAtTime() {},
      setTargetAtTime() {},
    }
    start() {
      live.add(this)
    }
    stop(at) {
      if (!at) live.delete(this)
    }
    connect(n) {
      return n
    }
    disconnect() {}
  }
  class Context {
    currentTime = 1
    createGain() {
      return {
        gain: {
          cancelScheduledValues() {},
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
          setTargetAtTime(v) {
            this.value = v
          },
        },
        connect(n) {
          return n
        },
        disconnect() {},
      }
    }
    createOscillator() {
      return new Source()
    }
    createBufferSource() {
      return new Source()
    }
    sampleRate = 8000
    createBuffer() {
      return { getChannelData: () => new Float32Array(512) }
    }
    async resume() {
      throw Error('denied')
    }
  }
  globalThis.document = new EventTarget()
  globalThis.AudioContext = Context
  globalThis.window = { AudioContext: Context }
  const s = audio(),
    g = duel('echo', 'track', 1),
    p = defaults(),
    read = signals()
  s.start()
  s.start()
  g.ai.phase = 'warn'
  g.wave = 2
  p.music = p.ambient = p.effects = 0
  const draw = () => s.update(g, p, read(g))
  draw()
  draw()
  assert.equal(s.starts, 1)
  g.ai.phase = 'recover'
  draw()
  assert.equal(live.size, 1)
  g.waveSeq++
  g.ai.phase = 'warn'
  p.warning = 0
  draw()
  assert.equal(s.starts, 1)
  p.master = 0
  p.warning = 100
  g.waveSeq++
  draw()
  assert.equal(s.active, 0)
  p.master = 100
  p.music = 100
  p.ambient = 100
  for (let i = 0; i < 40; i++) {
    g.time++
    draw()
    assert.ok(s.active <= 16)
  }
  document.hidden = true
  document.dispatchEvent(new Event('visibilitychange'))
  assert.equal(s.active, 0)
  document.hidden = false
  g.mode = 'pause'
  draw()
  assert.equal(s.active, 0)
  delete globalThis.window
  delete globalThis.document
  delete globalThis.AudioContext
})
