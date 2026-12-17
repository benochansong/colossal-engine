import type { Save } from './validation.ts'
import type { PointSave } from './checkpoint.ts'
import { parts } from './deck.ts'
// Only these fields used names as identifiers in schema 1. Leave player text untouched.
const routes = { bridge: '녹슨 고가도로', canal: '침수 지름길' }
const states = { equipped: '장착', stored: '보관', dismantled: '분해' } as const
const sources = {
  saw: '톱니',
  keeper: '수문장',
  'west-echo': '메아리',
  'west-bell': '종지기',
}
const crafted = Object.fromEntries(
  Object.entries(parts).map(([id, v]) => [id, v.name]),
)
const convert = (
  table: Record<string, string>,
  raw: string,
  encode: boolean,
) => {
  if (typeof raw !== 'string')
    throw Error('저장 데이터 형식이나 원정 기록이 잘못되었습니다')
  return encode
    ? (Object.keys(table).find((k) => table[k] === raw) ?? raw)
    : Object.hasOwn(table, raw)
      ? table[raw]
      : raw
}
function map(s: PointSave, encode: boolean) {
  s.north.route = convert(routes, s.north.route, encode)
  s.metrics.crafted = s.metrics.crafted.map((name) =>
    convert(crafted, name, encode),
  )
  for (const item of s.cargo.items) {
    const target: { state: string; source: string } = item
    target.state = convert(states, item.state, encode)
    target.source = convert(sources, item.source, encode)
  }
}
export function decodePoint(point: PointSave) {
  map(point, false)
}
export function encodeSave(data: Save): unknown {
  const copy = structuredClone(data)
  if (copy.run) for (const s of [copy.run.latest, copy.run.entry]) map(s, true)
  return copy
}
