import './style.css'
import { C } from './config.ts'
import { fresh } from './state.ts'
import { tick, action } from './mission.ts'
import { renderer } from './render.ts'
import { input } from './input.ts'
import { ui } from './ui.ts'
import { audio } from './audio.ts'

function boot() {
  const g = fresh(),
    sound = audio()
  let scene: ReturnType<typeof renderer>
  try {
    scene = renderer(document.querySelector('canvas')!)
  } catch (error) {
    console.error(error)
    document.body.innerText =
      '3D 화면을 시작할 수 없습니다. WebGL 2를 지원하는 브라우저에서 하드웨어 가속을 켜고 다시 시도하세요.'
    return
  }
  let last = 0,
    acc = 0
  const control = input(
    g,
    (key) => action(g, key),
    () => {
      last = 0
      acc = 0
    },
  )
  const hud = ui(g, () => {
    Object.assign(g, fresh())
    g.mode = 'drive'
    control.reset()
    sound.start()
  })
  function advance(dt: number) {
    acc += dt
    while (acc >= C.step) {
      tick(g, control.keys, C.step)
      acc -= C.step
    }
  }
  // Development-only deterministic clock for browser integration tests.
  const testing = import.meta.env.DEV && location.search === '?test'
  if (testing) Object.assign(window, { simulation: { g, advance } })
  function frame(now: number) {
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0
    last = now
    if (!testing && !document.hidden) advance(dt)
    scene.draw(g, control, dt, hud.prefs.hover || g.choice, hud.prefs.shake)
    hud.update(scene.marker)
    sound.update(hud.prefs.sound && g.mode === 'drive', g.speed, g.cue)
    g.cue = ''
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}
boot()
