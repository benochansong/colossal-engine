import { decodePoint } from './wire.ts'
import { C, kinds, wrecks } from './config.ts'
import { begin, evaluate, initial, parts } from './deck.ts'
import { sites } from './salvage.ts'
import { specials } from './inventory.ts'
import { paths } from './port.ts'
import { validLayout } from './blueprints.ts'
import type { PointSave, Data } from './checkpoint.ts'
export type Save = Data & {
  schemaVersion: 1
  revision: number
  savedAt: number
}
function check(ok: unknown): asserts ok {
  if (!ok) throw Error('저장 데이터 형식이나 원정 기록이 잘못되었습니다')
}
function shape(o: object, fields: string) {
  const keys = fields.split(' ')
  check(
    o &&
      typeof o === 'object' &&
      !Array.isArray(o) &&
      keys.length === Object.keys(o).length &&
      keys.every((k) => Object.hasOwn(o, k)),
  )
}
const validID = (s: string) => typeof s === 'string' && /^[a-f0-9]{32}$/.test(s)
const num = (n: number, max = 1e10) => Number.isFinite(n) && n >= 0 && n <= max
const int = (n: number, max = 1e8) => num(n, max) && Number.isSafeInteger(n)
const text = (s: string, max = 10000) =>
  typeof s === 'string' && s.length <= max
const bool = (b: boolean) => typeof b === 'boolean'
const unique = (list: unknown[]) =>
  Array.isArray(list) && new Set(list).size === list.length
const sources = [
  { id: 'saw', reward: 'boost', name: '톱니' },
  ...wrecks,
  { id: 'keeper', reward: 'float', name: '수문장' },
]
function validatePoint(s: PointSave) {
  if (!Object.hasOwn(s, 'difficulty')) s.difficulty = 'standard'
  check(['explore', 'standard', 'challenge'].includes(s.difficulty))
  check(int(s.checkpointAt, 8640000000000000))
  shape(
    s,
    'difficulty checkpointAt runId area point mode time history kind garden hp deck scrap circuits off attack collected cargo supply port north metrics',
  )
  const { area, point, mode, runId, deck, cargo, port, north, metrics } = s
  const won = mode === 'won',
    boost = area > 0 || won,
    plate = area === 2 || (area === 1 && won)
  check(
    validID(runId) &&
      int(area, 2) &&
      s.supply === [0, 15, 20][area] &&
      kinds.includes(s.kind) &&
      bool(s.garden),
  )
  check(
    won
      ? point === 'result' && area < 2
      : mode === 'drive' &&
          (area === 0
            ? point === 'yard' || point === 'start'
            : point === (area === 1 ? 'port' : 'north')),
  )
  check(
    num(s.time) &&
      int(s.scrap, 150) &&
      int(s.circuits, 3) &&
      num(s.hp, 100) &&
      s.hp > 0 &&
      bool(s.attack),
  )
  check(Array.isArray(s.history) && s.history.length === area)
  for (const r of s.history) {
    shape(r, 'time hp cost blocks')
    check(
      num(r.hp, 100) && r.hp > 0 && num(r.time) && int(r.cost) && int(r.blocks),
    )
  }
  shape(
    metrics,
    'manual auto foundCircuits crafted restores cost repairs broken moduleRepairs dispatches emergencies blocks',
  )
  for (const [k, v] of Object.entries(metrics))
    if (k !== 'crafted') check(typeof v === 'number' && int(v))
  check(
    Array.isArray(metrics.crafted) &&
      metrics.crafted.every((v) =>
        Object.values(parts).some((p) => p.name === v),
      ),
  )
  check(Array.isArray(deck) && deck.length <= 9)
  for (const p of deck) {
    shape(
      p,
      'id kind cell paid hp' +
        (Object.hasOwn(p, 'paidCircuits') ? ' paidCircuits' : ''),
    )
    check(
      typeof p.id === 'string' &&
        typeof p.kind === 'string' &&
        Object.hasOwn(parts, p.kind),
    )
    check(
      initial().some((i) => p.id === i.id) || /^extra-[1-9]\d{0,9}$/.test(p.id),
    )
    check(p.kind === 'core' ? p.hp === s.hp : int(p.hp, C.moduleHP))
  }
  check(!evaluate(begin(initial(), 90, false, 1), deck).reason)
  if (boost) check(deck.some((i) => i.kind === 'shield'))
  if (point === 'start')
    check(
      !s.scrap &&
        !s.circuits &&
        s.hp === 100 &&
        deck.length === 3 &&
        s.collected.length === 0,
    )
  check(
    unique(s.off) &&
      s.off.every((id) =>
        deck.some((p) => p.id === id && parts[p.kind].use > 0),
      ),
  )
  check(
    unique(s.collected) &&
      s.collected.includes('salt:yard') === (point !== 'start'),
  )
  const allowed = ['salt:yard', ...sites.map((p) => 'salt:' + p.id)]
  shape(port, 'route meters elapsed evaded first')
  shape(north, 'previous route')
  check(
    text(port.first) &&
      text(north.previous) &&
      num(port.meters) &&
      num(port.elapsed) &&
      int(port.evaded),
  )
  check(
    area === 1 && won
      ? port.route === 'bridge' || port.route === 'canal'
      : port.route === '',
  )
  check(
    area === 2
      ? Object.values(paths).some((p) => p.name === north.route)
      : north.route === '',
  )
  if (plate)
    allowed.push(
      ...Object.values(paths)
        .filter(
          (p) =>
            p.name === north.route ||
            p.name === (port.route ? paths[port.route].name : ''),
        )
        .map((p) => p.id),
    )
  check(s.collected.every((id) => allowed.includes(id)))
  shape(cargo, 'keys items scrap circuits')
  check(
    unique(cargo.keys) &&
      Array.isArray(cargo.items) &&
      cargo.items.length === cargo.keys.length &&
      cargo.items.length <= 4,
  )
  const items = cargo.items
  check(
    items.some((p) => p.kind === 'boost') === boost &&
      items.some((p) => p.kind === 'float') === plate,
  )
  check(
    (boost || !items.length) &&
      items.filter((p) => p.state === '장착').length <= 1,
  )
  let scrap = 0,
    circuits = 0
  for (const [i, p] of items.entries()) {
    shape(p, 'key id source kind state')
    const src = sources.find((w) => w.reward === p.kind)
    check(
      src && src.name === p.source && p.id === 'part-' + runId + '-' + (i + 1),
    )
    check(
      p.key ===
        [runId, p.kind === 'float' ? 'port' : 'salt', src.id, p.kind].join(
          ':',
        ) && cargo.keys[i] === p.key,
    )
    check(['보관', '장착', '분해'].includes(p.state))
    if (p.state === '분해') {
      const d = specials[p.kind]
      check(!d.locked)
      scrap += d.scrap
      circuits += d.circuits
    }
  }
  check(scrap === cargo.scrap && circuits === cargo.circuits)
}
import { defaults, volumes, type Channel } from './options.ts'
export function validate(raw: unknown): Save {
  const v = structuredClone(raw) as Save
  if (v?.schemaVersion > 1)
    throw Error('더 최신 버전의 기록입니다. 덮어쓸 수 없습니다')
  shape(v, 'schemaVersion revision savedAt profile run')
  check(
    v.schemaVersion === 1 &&
      int(v.revision, Number.MAX_SAFE_INTEGER) &&
      int(v.savedAt, 8640000000000000),
  )
  const p = v.profile
  shape(p, 'settings unlocked first collector plans completed')
  const s = p.settings
  for (const k of ['sound', 'shake', 'low', 'garden'] as const)
    check(bool(s[k]))
  check(Object.keys(s).every((k) => Object.hasOwn(defaults(), k)))
  s.language = s.language === 'ko' ? 'ko' : 'en'
  p.settings = Object.assign(defaults(), { quality: s.low ? 0 : 1 }, s)
  shape(p.settings, Object.keys(defaults()).join(' '))
  check(
    int(p.settings.quality, 2) &&
      p.settings.low === (p.settings.quality === 0) &&
      bool(p.settings.help) &&
      bool(p.settings.reduce),
  )
  for (const k of Object.keys(volumes) as Channel[])
    check(int(p.settings[k], 100))
  check(bool(p.collector) && (!p.settings.garden || p.collector))
  check(
    unique(p.unlocked) &&
      p.unlocked.length <= 3 &&
      p.unlocked.every((k, i) => k === i),
  )
  check(
    Array.isArray(p.first) &&
      p.first.length === p.unlocked.length &&
      p.first.every(validID),
  )
  check(Array.isArray(p.plans) && p.plans.length <= 3)
  for (const a of p.plans) {
    shape(a, 'name layout')
    check(text(a.name, 32) && a.name.trim() && validLayout(a.layout))
  }
  check(Array.isArray(p.completed) && unique(p.completed.map((r) => r.runId)))
  for (const r of p.completed) {
    shape(r, 'runId report layout')
    check(
      validID(r.runId) && text(r.report) && r.report && validLayout(r.layout),
    )
  }
  check(
    p.collector === !!p.completed.length &&
      p.collector === p.unlocked.includes(2) &&
      (!p.collector || p.completed[0].runId === p.first[2]),
  )
  if (v.run !== null) {
    shape(v.run, 'entry latest')
    const { entry, latest } = v.run
    decodePoint(entry)
    decodePoint(latest)
    validatePoint(entry)
    validatePoint(latest)
    check(
      !p.completed.some((r) => r.runId === entry.runId) &&
        entry.area === latest.area &&
        entry.runId === latest.runId &&
        entry.mode === 'drive' &&
        entry.point !== 'yard' &&
        entry.time === 0 &&
        entry.difficulty === latest.difficulty &&
        entry.garden === latest.garden &&
        (!latest.garden || p.collector),
    )
    check(p.unlocked.length >= latest.area + Number(latest.mode === 'won'))
    check(entry.collected.every((k) => latest.collected.includes(k)))
    check(
      entry.cargo.items.every((item, i) => {
        const now = latest.cargo.items[i]
        return (
          now?.key === item.key &&
          (item.state !== '분해' || now.state === '분해')
        )
      }),
    )
    check(
      entry.history.every((r, i) =>
        Object.entries(r).every(
          ([k, n]) => latest.history[i][k as keyof typeof r] === n,
        ),
      ),
    )
  }
  return v
}
