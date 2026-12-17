import { allocate, defaults, parts, type Deck, type Settings } from './deck.ts'
import { C } from './config.ts'
import type { Game } from './state.ts'

export type Grid = ReturnType<typeof allocate>
export function createPower(deck: Deck) {
  return {
    settings: defaults(),
    grid: allocate(deck),
    panel: false,
    waves: 0,
    warning: 0,
    reduced: 0,
    prediction: '',
    notification: '',
    revision: 0,
    tone: '',
  }
}
export function online(g: Game, kind: 'turret' | 'shield' | 'crane' | 'drone') {
  return g.bus.grid.consumers.some(
    (c) => c.kind === kind && c.status === '가동',
  )
}
export function changes(before: Grid, after: Grid) {
  return after.consumers.filter((c) =>
    before.consumers.some((b) => b.id === c.id && b.status !== c.status),
  )
}
export function forecast(g: Game, id: string, output: number) {
  const b = g.bus
  const next = allocate(g.deck, {
    ...b.settings,
    outputs: { ...b.settings.outputs, [id]: output },
  })
  return changes(b.grid, next)
    .map(
      (c) =>
        c.cell +
        ' ' +
        parts[c.kind].name +
        (c.status === '가동' ? ' 복귀' : ' 정지'),
    )
    .join(' · ')
}
export function refresh(g: Game, settings: Settings) {
  const b = g.bus,
    prev = b.grid
  b.settings = settings
  b.grid = allocate(g.deck, settings)
  if (!online(g, 'crane')) {
    g.craneTarget = ''
    g.craneClock = 0
  }
  if (
    !online(g, 'drone') ||
    (g.automatic &&
      (b.grid.generators.find((p) => p.id === 'base-generator')?.hp ?? 0) <=
        C.critical)
  ) {
    g.droneClock = 0
    g.droneId = ''
    g.automatic = false
  }
  const diff = changes(prev, b.grid)
  const gen = b.grid.generators.filter((a) =>
    prev.generators.some((z) => a.id === z.id && z.output !== a.output),
  )
  if (diff.length || gen.length) {
    b.notification = [
      ...gen.map((p) => p.cell + ' 출력 ' + p.output),
      ...diff.map((p) => p.cell + ' ' + parts[p.kind].name + ' ' + p.status),
    ].join(' · ')
    b.revision++
    b.tone =
      b.grid.supply < prev.supply || b.grid.used < prev.used
        ? 'drop'
        : 'restore'
  }
  b.prediction = b.warning ? forecast(g, 'base-generator', C.reduced) : ''
}
export function reconcile(g: Game, reset: boolean) {
  if (reset && g.practice) {
    g.blink = ''
    g.blinkUntil = 0
  }
  if (reset && g.practice)
    for (const p of g.deck) if (p.kind !== 'core') p.hp = C.moduleHP
  const s = g.bus.settings
  const keep = (id: string) => g.deck.some((p) => p.id === id)
  refresh(
    g,
    reset
      ? defaults()
      : {
          attack: s.attack,
          off: s.off.filter(keep),
          outputs: Object.fromEntries(
            Object.entries(s.outputs).filter(([id]) => keep(id)),
          ),
        },
  )
}
function setOutput(g: Game, id: string, value: number) {
  const s = g.bus.settings
  const gen = g.bus.grid.generators.find((p) => p.id === id)
  if (
    !gen ||
    gen.cap === value ||
    ![0, C.reduced, parts.generator.supply].includes(value)
  )
    return
  const outputs = { ...s.outputs }
  if (value === parts.generator.supply) delete outputs[id]
  else outputs[id] = value
  refresh(g, { ...s, outputs })
}
export function manage(
  g: Game,
  cmd: 'attack' | 'defend' | 'all' | 'switch' | 'test' | 'reset',
  id = '',
  output = 0,
) {
  if (g.mode !== 'drive' && g.mode !== 'preview') return
  const s = g.bus.settings
  if (cmd === 'attack' || cmd === 'defend') {
    const attack = cmd === 'attack'
    if (s.attack !== attack) refresh(g, { ...s, attack })
  } else if (
    cmd === 'switch' &&
    g.bus.grid.consumers.some((p) => p.id === id)
  ) {
    refresh(g, {
      ...s,
      off: s.off.includes(id) ? s.off.filter((k) => k !== id) : [...s.off, id],
    })
  } else if (cmd === 'all' && s.off.length) refresh(g, { ...s, off: [] })
  else if (g.practice && cmd === 'test') setOutput(g, id, output)
  else if (g.practice && cmd === 'reset') reconcile(g, true)
}
export function waveFired(g: Game) {
  const b = g.bus
  if (++b.waves === 2) {
    b.warning = C.faultWarning
    b.prediction = forecast(g, 'base-generator', C.reduced)
  }
}
export function updateFault(g: Game, dt: number) {
  const b = g.bus
  if (b.warning > 0) {
    b.warning -= dt
    if (b.warning <= 1e-8) {
      b.warning = 0
      b.reduced = C.faultDuration
      setOutput(g, 'base-generator', C.reduced)
    }
  } else if (b.reduced > 0) {
    b.reduced -= dt
    if (b.reduced <= 1e-8) endFault(g)
  }
}
export function endFault(g: Game) {
  const b = g.bus
  if (g.automatic) {
    g.droneClock = 0
    g.droneId = ''
    g.automatic = false
  }
  b.warning = b.reduced = 0
  b.prediction = ''
  setOutput(g, 'base-generator', parts.generator.supply)
}
