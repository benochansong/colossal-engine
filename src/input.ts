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
      (e.code === 'Space' &&
        e.target instanceof HTMLButtonElement &&
        e.target.matches(':focus-visible') &&
        e.target.getClientRects().length > 0) ||
      document.getElementById('archive')?.hasAttribute('open') ||
      (e.target instanceof HTMLElement &&
        e.target.closest('input, textarea, select, [contenteditable]')) ||
      e.isComposing ||
      (e.code === 'Escape' && document.fullscreenElement) ||
      !['drive', 'preview', 'pause', 'ending', 'build', 'garage'].includes(
        g.mode,
      )
    )
      return
    if (g.mode === 'ending') {
      e.preventDefault()
      if (!e.repeat) act(e.code)
      return
    }
    if (g.cargo.panel === 'manage') {
      keys.clear()
      view.drag = false
      if (e.code === 'Escape' || e.code === 'KeyI') {
        e.preventDefault()
        if (!e.repeat) act(e.code)
      }
      return
    }
    if (g.training && g.ready > 0 && e.code !== 'Escape') {
      e.preventDefault()
      return
    }
    if (g.mode === 'garage') {
      e.preventDefault()
      keys.clear()
      if (e.code === 'Escape' && !e.repeat) act('Escape')
      return
    }
    if (g.mode === 'build') {
      if (e.ctrlKey && e.code === 'KeyZ') {
        e.preventDefault()
        if (!e.repeat) act('Undo')
      }
      if (e.code === 'Escape' && !e.repeat) act('Escape')
      if (e.code === 'Space') e.preventDefault()
      keys.clear()
      view.drag = false
      return
    }
    if (
      ![
        'KeyW',
        'KeyA',
        'KeyS',
        'KeyD',
        'Space',
        'KeyB',
        'KeyG',
        'KeyI',
        'KeyP',
        'KeyH',
        'KeyQ',
        'KeyE',
        'KeyR',
        'Escape',
      ].includes(e.code)
    )
      return
    e.preventDefault()
    if (e.repeat || keys.has(e.code)) return
    const opened = g.cargo.panel === 'read'
    keys.add(e.code)
    act(e.code)
    if (
      (e.code === 'KeyI' && (opened || String(g.cargo.panel) === 'manage')) ||
      (opened && e.code === 'Escape')
    )
      clear()
    if (g.editor || (e.code === 'KeyG' && String(g.mode) === 'garage')) {
      keys.clear()
      view.drag = false
    }
  })
  window.addEventListener('keyup', (e) => keys.delete(e.code))
  const cameraActive = () =>
    (g.mode === 'drive' || g.mode === 'preview') &&
    g.cargo.panel !== 'manage' &&
    !document.querySelector('#archive[open]')
  window.addEventListener('contextmenu', (e) => {
    if (cameraActive()) e.preventDefault()
  })
  window.addEventListener('mousedown', (e) => {
    if (
      (e.target as HTMLElement)?.closest?.('button, #panel, #service, #cargo')
    )
      return
    if (e.button === 2 && cameraActive()) view.drag = true
  })
  const release = () => {
    if (view.drag) view.delay = C.returnDelay
    view.drag = false
  }
  window.addEventListener('mouseup', release)
  document.addEventListener('mouseleave', release)
  window.addEventListener('mousemove', (e) => {
    if (view.drag && (g.mode === 'drive' || g.mode === 'preview')) {
      view.angle -= e.movementX * 0.005
      view.angle = Math.atan2(Math.sin(view.angle), Math.cos(view.angle))
      view.pitch = clamp(view.pitch + e.movementY * 0.004, -0.27, 0.72)
    }
  })
  window.addEventListener(
    'wheel',
    (e) => {
      if (
        !cameraActive() ||
        !document.hasFocus() ||
        e.ctrlKey ||
        (e.target as HTMLElement)?.closest?.('#panel,#service,#cargo,#archive')
      )
        return
      e.preventDefault()
      if (g.mode === 'drive' || g.mode === 'preview')
        view.zoom = clamp(view.zoom + e.deltaY * 0.035, C.zoomMin, C.zoomMax)
    },
    { passive: false },
  )
  return {
    keys,
    view,
    clear,
    reset() {
      clear()
      Object.assign(view, initial)
    },
  }
}
