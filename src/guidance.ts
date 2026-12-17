import { C, distance } from './config.ts'
import { sideName, type Game } from './state.ts'
import { covered } from './combat.ts'
import { returning } from './inventory.ts'
export function obstacle(g: Game) {
  const shield = g.bus.grid.consumers.find((i) => i.kind === 'shield')
  return shield && shield.status !== '가동'
    ? shield.status
    : covered(g)
      ? ''
      : '방어 방향'
}
export function guidance(g: Game, log?: (name: string) => void) {
  let run = '',
    yard = 0,
    build = 0,
    serial = 0,
    miss = 0,
    success = 0,
    failure = 0,
    outside = 0
  const done = new Set<string>()
  function once(name: string) {
    if (!done.has(name)) {
      done.add(name)
      log?.(name)
    }
  }
  function sample(dt: number) {
    if (
      g.training ||
      g.practice ||
      g.port.active ||
      g.north.active ||
      g.mode === 'title'
    )
      return
    if (
      run !== g.cargo.run ||
      (g.time === 0 && !g.salvaged && done.size > 0 && g.mode === 'drive')
    ) {
      run = g.cargo.run
      done.clear()
      yard = build = miss = serial = success = failure = outside = 0
    }
    if (g.mode === 'build') once('B 열기')
    if (g.mode !== 'drive' && g.mode !== 'won' && g.mode !== 'lost') return
    if (g.actual) once('첫 주행')
    if (!g.salvaged && distance(g.p, C.yard) <= C.yardRange) {
      yard += dt
      once('폐차장 도착')
    } else yard = 0
    if (g.salvaged) {
      once('E 회수')
      if (!g.side) build += dt
      else build = 0
    }
    if (g.side) once('방어막 ' + sideName(g.side))
    if (g.engaged) once('첫 교전')
    if (g.waveSeq !== serial) {
      const result =
        g.blocks > success
          ? '방어'
          : g.ai.miss > outside
            ? '범위 밖'
            : obstacle(g) || '피격'
      serial = g.waveSeq
      success = g.blocks
      outside = g.ai.miss
      failure = g.ai.fail
      miss = result === '방어 방향' ? miss + 1 : 0
      if (serial <= 3) once('충격파 ' + serial + ' · ' + result)
    }
    if (g.bus.settings.attack || g.bus.settings.off.length) once('전력 전환')
    if (g.repairs || g.moduleRepairs) once('첫 수리')
    if (!g.armor) once('톱니 격파')
    if (returning(g)) once('구동기 회수')
    if (g.mode === 'won') once('집수탑 도착')
  }
  function hint() {
    if (
      g.training ||
      g.practice ||
      g.port.active ||
      g.north.active ||
      g.mode !== 'drive' ||
      g.bus.panel ||
      g.service ||
      g.cargo.panel !== 'closed'
    )
      return ''
    if (!g.engaged) {
      if (g.difficulty === 'challenge') return ''
      if (yard >= 6 - 1e-8) return 'E로 고철 30 회수'
      if (build >= 12 - 1e-8 && !g.side)
        return 'B → 좌현 또는 우현 선택 → 변경 적용'
      if (g.difficulty === 'explore' && !g.salvaged && !yard)
        return 'W 전진 · A/D 선회 · 폐차장 원 안에서 Space 제동'
      return ''
    }
    if (!g.armor || distance(g.p, g.enemy) > C.waveRange) return ''
    const reason = obstacle(g)
    if (reason === '전력 대기')
      return 'Q 방어 우선 · 전력이 모자라면 P에서 포탑 끄기'
    if (reason === '수동 꺼짐') return 'P 전력 관리 → 방어막 켜기'
    if (reason === '파손') return 'H에서 방어막 선택 → R 수리'
    if (!reason || miss < (g.difficulty === 'explore' ? 1 : 2)) return ''
    if (g.kind === 'wheel' && Math.abs(g.actual) < 0.3)
      return '8륜형은 W로 먼저 움직여야 선회합니다'
    const turn =
      Math.sin(
        Math.atan2(g.enemy.x - g.p.x, g.p.z - g.enemy.z) -
          g.yaw -
          (g.side * Math.PI) / 2,
      ) > 0
    return (
      sideName(g.side) +
      ' 방어막 · ' +
      (turn ? 'D ↷ 오른쪽' : 'A ↶ 왼쪽') +
      '으로 선회'
    )
  }
  return {
    sample,
    hint,
    rate: () => (success + failure ? success / (success + failure) : null),
  }
}
export function diagnostics(g: Game) {
  const entries: { name: string; time: number }[] = []
  const state = {
    entries,
    last: '',
    editorSeconds: 0,
    status: '시작 전',
    rate: null as number | null,
  }
  const key = 'colossal-local-trace'
  function store() {
    try {
      sessionStorage.setItem(key, JSON.stringify(state))
    } catch {}
  }
  function log(name: string) {
    if (entries.length === 64) entries.shift()
    entries.push({ name, time: +g.time.toFixed(2) })
    state.last = name
    state.status = '진행 중 · 종료 원인 미상'
    store()
  }
  const coach = guidance(g, log)
  function finish(status: string) {
    state.status = status
    store()
  }
  const previous = (() => {
    try {
      return sessionStorage.getItem(key)
    } catch {
      return null
    }
  })()
  Object.assign(window, { playTrace: state, previousTrace: previous })
  window.addEventListener('pagehide', store)
  let mode = g.mode,
    run = ''
  return {
    ...coach,
    frame(dt: number) {
      if (
        g.mode === 'drive' &&
        !g.training &&
        !g.practice &&
        run !== g.cargo.run
      ) {
        run = g.cargo.run
        state.editorSeconds = 0
        state.status = '진행 중 · 종료 원인 미상'
        store()
      }
      if (g.mode === 'build' && !document.hidden) state.editorSeconds += dt
      state.rate = coach.rate()
      if (g.mode !== mode && !g.training && !g.practice) {
        if (g.mode === 'title' && mode !== 'match') finish('제목 복귀')
        if (g.mode === 'won' || g.mode === 'lost')
          finish(g.mode === 'won' ? '성공' : '패배')
        mode = g.mode
      }
    },
  }
}
