import { localize, source } from './i18n.ts'
import { guidance, diagnostics } from './guidance.ts'
import { radio } from './northUI.ts'
import { signals } from './signals.ts'
import './style.css'
import { C } from './config.ts'
import { fixedClock } from './motion.ts'
import { openDeck } from './assembly.ts'
import { fresh } from './state.ts'
import { tick, action } from './mission.ts'
import { renderer } from './render.ts'
import { input } from './input.ts'
import { ui } from './ui.ts'
import { audio } from './audio.ts'

import { mount } from './garage.ts'
import { persistence } from './persistence.ts'
async function boot() {
  const announce = radio(),
    g = fresh(),
    sound = audio(),
    events = signals(),
    stats = {
      particles: 0,
      voices: 0,
      starts: 0,
      alarms: 0,
      hits: 0,
      deaths: 0,
      frames: 0,
      ms: 0,
      cpu: 0,
      sim: 0,
    }
  let scene: ReturnType<typeof renderer>
  try {
    scene = renderer(document.querySelector('canvas')!)
  } catch (error) {
    console.error(error)
    failure(
      '3D 화면을 시작할 수 없습니다. WebGL 2를 지원하는 브라우저에서 하드웨어 가속을 켜고 다시 시도하세요.',
    )
    return
  }
  let last = 0
  const control = input(
    g,
    (key) => action(g, key),
    () => {
      last = 0
      clock.reset()
    },
  )
  const hud = ui(
    g,
    (practice = false, training = false) => {
      const kind = g.mode === 'lost' || g.mode === 'won' ? g.kind : 'track'
      Object.assign(g, fresh())
      mount(g, kind)
      g.mode = practice ? 'preview' : 'drive'
      if (practice) {
        g.practice = true
        g.scrap = C.practiceScrap
        g.circuits = C.practiceCircuits
        openDeck(g)
      }
      control.reset()
      if (training) control.view.zoom = control.view.distance = 52
      sound.start()
    },
    () => {
      control.reset()
      if (g.north.active) control.view.zoom = control.view.distance = 48
      if (g.port.active) control.view.zoom = control.view.distance = 54
    },
    control.clear,
    scene.prepare,
    scene.prepareNorth,
  )
  const saves = persistence(
    g,
    hud.prefs,
    control.clear,
    () => {
      control.reset()
      if (g.north.active) control.view.zoom = control.view.distance = 48
      if (g.port.active) control.view.zoom = control.view.distance = 54
      sound.start()
    },
    scene.prepare,
    scene.prepareNorth,
  )
  const diag =
    import.meta.env.DEV && location.search === '?diagnose'
      ? diagnostics(g)
      : null
  const coach = diag ?? guidance(g)
  const tip = document.getElementById('coach')!
  const sample = () => coach.sample(0)
  document.addEventListener('click', sample)
  window.addEventListener('keydown', sample)
  const clock = fixedClock(() => {
    const begin = performance.now()
    tick(g, control.keys, C.step)
    stats.sim += performance.now() - begin
    coach.sample(C.step)
    saves.afterTick()
    if (g.mode === 'ending') control.keys.clear()
  })
  function advance(dt: number) {
    if (document.hidden) return
    while (dt > 0.1) {
      clock.advance(0.1)
      dt -= 0.1
    }
    clock.advance(dt)
  }
  // Development-only deterministic clock for browser integration tests.
  const testing =
    (import.meta.env.DEV || import.meta.env.MODE === 'benchmark') &&
    location.search === '?test'
  await saves.ready
  if (testing)
    Object.assign(window, {
      simulation: {
        prepare: scene.prepare,
        prepareNorth: scene.prepareNorth,
        mount,
        prefs: hud.prefs,
        fresh,
        info: scene.info,
        stats,
        vault: saves.vault,
        g,
        advance,
        view: control.view,
        camera: scene.camera,
      },
    })
  const alert = document.getElementById('alert')!
  let charge = -1
  function frame(now: number) {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    if (!testing) advance(dt)
    const submission = performance.now()
    const e = events(g)
    stats.frames++
    stats.ms = now
    stats.alarms += +e.alarm
    stats.hits += +e.hit
    stats.deaths += +e.death
    stats.particles = scene.draw(g, control, dt, hud.prefs, e) ?? 0
    const percent = Math.round(e.progress * 100)
    if (charge !== percent) {
      charge = percent
      alert.style.setProperty('--charge', percent + '%')
    }
    stats.cpu = performance.now() - submission
    hud.update(scene.marker)
    saves.update()
    diag?.frame(dt)
    const hint = hud.prefs.help ? coach.hint() : ''
    if (source(tip) !== hint) {
      tip.textContent = hint
      tip.hidden = !hint
    }
    announce(
      g,
      hud.prefs.sound ? (hud.prefs.master * hud.prefs.warning) / 10000 : 0,
    )
    sound.update(g, hud.prefs, e)
    stats.voices = sound.active
    stats.starts = sound.starts
    g.landed = false
    g.cue = ''
    g.bus.tone = ''
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
function failure(message: string) {
  const panel = document.createElement('main')
  panel.className = 'overlay'
  const box = document.createElement('section')
  box.className = 'box'
  box.innerText = message + '\n'
  const retry = document.createElement('button')
  retry.textContent = '다시 시도'
  retry.onclick = () => location.reload()
  box.append(retry)
  panel.append(box)
  const nav = document.createElement('nav')
  nav.id = 'languages'
  document.body.replaceChildren(panel, nav)
  localize('en', () => {})
}
boot().catch((error) => {
  console.error(error)
  failure(
    '게임 자료를 불러오지 못했습니다. 파일을 다시 풀거나 브라우저를 새로고침하세요.',
  )
})
