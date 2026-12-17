import { C, distance, drives, wrecks, type Drive } from './config.ts'
import { tell, type Game } from './state.ts'

export const specials = {
  float: {
    name: '부력판',
    effect: '얕은 침수 전후진 계수 +0.35 (최대 1)',
    scrap: 0,
    circuits: 0,
    locked: true,
  },
  boost: {
    name: '보조 구동기',
    effect: '전진 상한 +3m/s',
    scrap: 0,
    circuits: 0,
    locked: true,
  },
  damper: {
    name: '진동 완충판',
    effect: '부서진 노면 전후진 계수 +0.25 (최대 1)',
    scrap: 10,
    circuits: 1,
    locked: false,
  },
  brake: {
    name: '제동 보조기',
    effect: 'Space 제동 감속도 ×1.5',
    scrap: 15,
    circuits: 0,
    locked: false,
  },
}
export type Special = keyof typeof specials
export type Prize = {
  id: string
  key: string
  source: string
  kind: Special
  state: '장착' | '보관' | '분해'
}

export function inventory() {
  return {
    run: Array.from(crypto.getRandomValues(new Uint8Array(16)), (v) =>
      v.toString(16).padStart(2, '0'),
    ).join(''),
    items: [] as Prize[],
    keys: [] as string[],
    scrap: 0,
    circuits: 0,
    panel: 'closed' as 'closed' | 'read' | 'manage',
    selected: '',
    pending: '',
  }
}
const key = (g: Game, id: string, kind: Special) =>
  [g.cargo.run, g.port.active ? 'port' : 'salt', id, kind].join(':')
const live = (g: Game) => g.mode === 'drive' && !g.training && !g.practice
export const slot = (g: Game) => g.cargo.items.find((i) => i.state === '장착')
export const owned = (g: Game, id: string) =>
  g.cargo.items.find(
    (i) =>
      i.id === id && i.state !== '분해' && i.key.startsWith(g.cargo.run + ':'),
  )
export function returning(g: Game) {
  if (g.north.active) return false
  const kind = g.port.active ? 'float' : 'boost'
  const k = key(g, g.port.active ? 'keeper' : 'saw', kind)
  return (
    g.engaged &&
    g.foe === 'saw' &&
    !g.armor &&
    !g.training &&
    !g.practice &&
    g.cargo.keys.includes(k) &&
    g.cargo.items.some(
      (i) => i.key === k && i.kind === kind && i.state !== '분해',
    )
  )
}
export function available(g: Game) {
  if (
    g.north.active ||
    !live(g) ||
    !g.engaged ||
    g.foe !== 'saw' ||
    g.armor ||
    g.trial.next
  )
    return []
  const sources = g.port.active
    ? [
        {
          ...g.enemy,
          id: 'keeper',
          name: '수문장',
          radius: 30,
          reward: 'float' as const,
        },
      ]
    : [
        {
          ...g.enemy,
          id: 'saw',
          name: '톱니',
          radius: C.lootRange,
          reward: 'boost' as const,
        },
        ...(returning(g) ? wrecks : []),
      ]
  return sources
    .filter((w) => !g.cargo.keys.includes(key(g, w.id, w.reward)))
    .sort(
      (a, b) =>
        Number(b.id === 'saw') - Number(a.id === 'saw') ||
        distance(g.p, a) - distance(g.p, b) ||
        a.id.localeCompare(b.id),
    )
}
export function recoverPart(g: Game, id: string) {
  const w = available(g).find((w) => w.id === id)
  if (!w || distance(g.p, w) > w.radius || g.cargo.panel === 'manage')
    return false
  const c = g.cargo,
    k = key(g, w.id, w.reward),
    required = id === 'saw'
  const item: Prize = {
    id: 'part-' + c.run + '-' + (c.items.length + 1),
    key: k,
    kind: w.reward,
    source: w.name,
    state: required ? '장착' : '보관',
  }
  c.items.push(item)
  c.keys.push(k)
  c.selected = item.id
  const info = specials[item.kind]
  tell(
    g,
    required
      ? '보조 구동기 장착 · 전진 상한 +3m/s · I로 관리'
      : info.name + ' 보관 · I로 관리',
    'collect',
  )
  return true
}
export function stopped(g: Game) {
  return (
    Math.abs(g.actual) < 0.3 &&
    Math.abs(g.turnRate) + Math.abs(g.omega) < 0.0001
  )
}
export const canManage = (g: Game) =>
  live(g) &&
  (returning(g) || ((g.port.active || g.north.active) && !g.engaged)) &&
  stopped(g)
export function closeCargo(g: Game) {
  g.cargo.panel = 'closed'
  g.cargo.pending = ''
}
export function toggleCargo(g: Game) {
  if (!live(g)) return
  const c = g.cargo
  if (c.panel !== 'closed') return closeCargo(g)
  g.service = g.bus.panel = false
  c.panel = canManage(g) ? 'manage' : 'read'
  c.selected = slot(g)?.id ?? c.items.find((p) => p.state === '보관')?.id ?? ''
}
export function startManagement(g: Game) {
  if (g.cargo.panel === 'read' && canManage(g)) g.cargo.panel = 'manage'
}
export function install(g: Game, id: string, remove = false) {
  const c = g.cargo,
    p = owned(g, id)
  if (
    !canManage(g) ||
    c.panel !== 'manage' ||
    c.pending ||
    !p ||
    p.state !== (remove ? '장착' : '보관')
  )
    return false
  const old = slot(g)
  if (old) old.state = '보관'
  if (!remove) p.state = '장착'
  c.selected = id
  return true
}
function recyclable(g: Game, id: string) {
  const p = owned(g, id)
  if (
    canManage(g) &&
    g.cargo.panel === 'manage' &&
    p?.state === '보관' &&
    !specials[p.kind].locked
  )
    return p
}
export function askRecycle(g: Game, id: string) {
  if (!g.cargo.pending && recyclable(g, id)) g.cargo.pending = id
}
export function recycle(g: Game, id: string) {
  const c = g.cargo,
    p = recyclable(g, id)
  if (!p || c.pending !== id) return false
  const { scrap, circuits } = specials[p.kind]
  p.state = '분해'
  c.pending = ''
  c.scrap += scrap
  c.circuits += circuits
  g.scrap += scrap
  g.circuits += circuits
  c.selected = slot(g)?.id ?? c.items.find((i) => i.state === '보관')?.id ?? ''
  return true
}
export function performanceOf(kind: Drive, item?: Special) {
  const d = drives[kind],
    speed = d.speed + (item === 'boost' ? C.boost - C.speed : 0)
  const rough = Math.min(1, d.grip[2] + (item === 'damper' ? 0.25 : 0))
  const brake = (kind === 'leg' ? 32 : C.brake) * (item === 'brake' ? 1.5 : 1)
  const water = Math.min(
    1,
    { track: 0.65, wheel: 0.4, leg: 0.85 }[kind] +
      (item === 'float' ? 0.35 : 0),
  )
  return { water, speed, rough, broken: speed * rough, brake }
}
export function summary(g: Game) {
  const c = g.cargo,
    e = slot(g)
  return [
    '회수 부품　' +
      (c.items.map((i) => specials[i.kind].name + ' ' + i.state).join(' · ') ||
        '없음'),
    '분해 수익　고철 ' + c.scrap + ' · 회로 ' + c.circuits,
    '최종 장비　' + (e ? specials[e.kind].name : '빈 슬롯'),
  ].join('\n')
}
