import { type Key, type Params, t } from './i18n.ts'
import type { Difficulty } from './difficulty.ts'
import { north } from './ring.ts'
import { port } from './port.ts'
import { initial, totals, type Editor } from './deck.ts'
import { C, type Point } from './config.ts'
import { trial } from './course.ts'
import { gear } from './runningGear.ts'
import type { Drive } from './config.ts'
import { brain, type Foe } from './opponents.ts'
import { inventory } from './inventory.ts'
export type Side = -1 | 0 | 1
export type Mode =
  | 'match'
  | 'garage'
  | 'preview'
  | 'title'
  | 'drive'
  | 'build'
  | 'pause'
  | 'ending'
  | 'won'
  | 'lost'
import { createPower } from './power.ts'
export function fresh() {
  const deck = initial()
  return {
    difficulty: 'standard' as Difficulty,
    garden: false,
    departed: false,
    port: port(),
    north: north(),
    cost: 0,
    history: [] as { time: number; hp: number; cost: number; blocks: number }[],
    mode: 'title' as Mode,
    training: false,
    ready: 0,
    foe: 'saw' as Foe,
    ai: brain(),
    p: { ...C.start },
    enemy: { ...C.enemy },
    yaw: 0,
    kind: 'track' as Drive,
    choice: 'track' as Drive,
    gear: gear(),
    landed: false,
    trial: trial(),
    garageError: '',
    wheelHint: false,
    speed: 0,
    left: 0,
    right: 0,
    omega: 0,
    actual: 0,
    turnRate: 0,
    braking: false,
    nod: 0,
    nodRate: 0,
    lean: 0,
    leanRate: 0,
    hp: C.hp,
    armor: C.enemyHp,
    scrap: 0,
    circuits: 0,
    collected: [] as string[],
    manual: 0,
    auto: 0,
    foundCircuits: 0,
    crafted: [] as string[],
    restores: 0,
    craneTarget: '',
    craneClock: 0,
    haul: 0,
    haulFrom: { x: 0, z: 0 },
    droneClock: 0,
    flight: 0,
    reward: '',
    rewardTime: 0,
    salvaged: false,
    side: 0 as Side,
    deck,
    bus: createPower(deck),
    editor: undefined as Editor | undefined,
    practice: false,
    engaged: false,
    cargo: inventory(),
    repair: 0,
    repairs: 0,
    service: false,
    selected: 'B2',
    manualId: '',
    droneId: '',
    automatic: false,
    flightCell: 'B3',
    emergencyId: '',
    emergencyClock: 0,
    broken: 0,
    moduleRepairs: 0,
    dispatches: 0,
    emergencies: 0,
    waveSeq: 0,
    processed: [] as number[],
    blink: '',
    blinkUntil: 0,
    blocks: 0,
    time: 0,
    wave: C.period,
    gun: 0,
    shots: [] as Point[],
    pulse: 0,
    flash: 0,
    message: '',
    noticeKey: null as Key | null,
    noticeParams: {} as Params,
    notice: 0,
    cue: '',
  }
}
export type Game = ReturnType<typeof fresh>
export function tell(
  g: Game,
  message: string | { key: Key; params: Params },
  cue = '',
) {
  g.noticeKey = typeof message === 'string' ? null : message.key
  g.noticeParams = typeof message === 'string' ? {} : message.params
  g.message =
    typeof message === 'string' ? message : t(message.key, message.params, 'ko')
  g.notice = 2
  g.cue = cue
}
export const power = (g: Game) => totals(g.deck).use
export const fighting = (g: Game) => g.engaged && g.armor > 0
export const sideName = (s: Side) =>
  s === 1 ? '우현' : s === -1 ? '좌현' : '미장착'
