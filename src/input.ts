import { C, clamp } from './config.ts'
import type { Game } from './state.ts'
export function input(
  g: Game,
  act: (key: string) => void,
  resetTime: () => void,
) {
  const keys = new Set<string>()
  const initial = {
    delay: 0,
    distance: C.zoom,
    follow: 0,
    lift: 0,
    focus: 0,
    angle: 0,
    pitch: 0,
    zoom: C.zoom,
    drag: false,
  }
  const view = { ...initial }
  const clear = () => {
    keys.clear()
    view.drag = false
    view.delay = C.returnDelay
    resetTime()
  }
  window.addEventListener('blur', clear)
  document.addEventListener('visibilitychange', clear)
  window.addEventListener('keydown', (e) => {
    if (
      ![
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'Space',
        'KeyB',
        'KeyE',
        'KeyR',
        'Escape',
      ].includes(e.code)
    )
      return
    e.preventDefault()
    if (e.repeat || keys.has(e.code)) return
    keys.add(e.code)
    act(e.code)
    if (g.mode !== 'drive') view.drag = false
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  window.addEventListener('contextmenu', (e) => e.preventDefault())
  window.addEventListener('mousedown', (e) => {
    if (e.button === 2 && g.mode === 'drive') view.drag = true
  })
  const release = () => {
    if (view.drag) view.delay = C.returnDelay
    view.drag = false
  }
  window.addEventListener('mouseup', release)
  document.addEventListener('mouseleave', release)
  window.addEventListener('mousemove', (e) => {
    if (view.drag && g.mode === 'drive') {
      view.angle -= e.movementX * 0.005
      view.angle = Math.atan2(Math.sin(view.angle), Math.cos(view.angle))
      view.pitch = clamp(view.pitch + e.movementY * 0.004, -0.27, 0.72)
    }
  })
  window.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      if (g.mode === 'drive')
        view.zoom = clamp(view.zoom + e.deltaY * 0.035, C.zoomMin, C.zoomMax)
    },
    { passive: false },
  )
  return {
    keys,
    view,
    reset() {
      clear()
      Object.assign(view, initial)
    },
  }
}
