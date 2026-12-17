import { en } from './en.ts'
import { ko } from './ko.ts'
export type Language = 'en' | 'ko'
export type Key = keyof typeof en
export type Params = Record<string, string | number>
let current: Language = 'en'
const warnings = new Set<string>()
const report = (id: string) => {
  if (!import.meta.env?.DEV || warnings.has(id) || warnings.size >= 100) return
  warnings.add(id)
  console.warn('Missing translation', id)
}
export const language = () => current
export const locale = () => (current === 'en' ? 'en-US' : 'ko-KR')
export function t(key: Key, params: Params = {}, lang = current): string {
  const value = (lang === 'ko' ? ko : en)[key]
  if (!value) report(key)
  const template = value || en[key] || en.unknown
  return template.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? '—'))
}
// Existing status lines and historic summaries contain multiple independent labels.
// Resolve the longest complete phrase first. Never process user input or save data.
const keys = Object.keys(en) as Key[]
const phrases = new Map<string, Key>()
for (const key of keys) {
  const text = ko[key].replace(/<[^>]*>/g, '').trimStart()
  if (
    text &&
    !text.includes('{') &&
    (!phrases.has(text) || !/^\s/.test(ko[key]))
  )
    phrases.set(text, key)
}
const escape = (v: string) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const pattern = new RegExp(
  [...phrases.keys()]
    .sort((a, b) => b.length - a.length)
    .map(escape)
    .join('|'),
  'gu',
)
export function display(value: string): string {
  if (current === 'ko' || !/[가-힣]/.test(value)) return value
  const result = value
    .replace(/경과 시간　(\d+)분 (\d+)초/g, (_, minutes, seconds) =>
      t('elapsedLine', { minutes, seconds }),
    )
    .replace(/방어 성공　(\d+)회　 \/　흡수량 (\d+)/g, (_, count, amount) =>
      t('blockLine', { count, amount }),
    )
    .replace(/코어 수리　(\d+)회　 \/　파손　(\d+)회/g, (_, repairs, broken) =>
      t('repairLine', { repairs, broken }),
    )
    .replace(
      /모듈 정비　수동 (\d+)회 · 드론 파견 (\d+)회 · 비상 (\d+)회/g,
      (_, manual, drone, emergency) =>
        t('serviceLine', { manual, drone, emergency }),
    )
    .replace(
      /드론 복구　(\d+)회　 \/　잔여 고철 (\d+) · 회로 (\d+)/g,
      (_, count, scrap, circuits) => t('droneLine', { count, scrap, circuits }),
    )
    .replace(
      /방류 회피 (\d+)회　 \/　지역 경과 ([\d.]+)초/g,
      (_, count, seconds) => t('floodLine', { count, seconds }),
    )
    .replace(
      /(보조 구동기|부력판|진동 완충판|제동 보조기) (장착|보관|분해)(?= · (?:보조 구동기|부력판|진동 완충판|제동 보조기)|$|\n)/g,
      (_, part, state) =>
        t(
          state === '장착'
            ? 'fitted'
            : state === '보관'
              ? 'stored'
              : 'scrapped',
          { part: display(part) },
        ),
    )
    .replace(/E ([^│\n]+?) 회수(?=　│|$)/g, (_, site) =>
      t('collectSite', { site: display(site) }),
    )
    .replace(/회수함 · 고철 (\d+)( \/ 회로 1)?/g, (_, scrap, chip) =>
      t(chip ? 'crateChip' : 'crate', { scrap }),
    )
    .replace(
      /(소금 평원|공업지대|북부 집수탑)　([\d.]+)초 · 코어 (\d+) · 정비비 (\d+) · 방어 (\d+)회/g,
      (_, region, time, hp, cost, blocks) =>
        t('routeTotal', { region: display(region), time, hp, cost, blocks }),
    )
    .replace(
      /⚠ 발전기 이상 · ([\d.]+)초 뒤 출력 (\d+) → (\d+)/g,
      (_, seconds, from, to) => t('drop', { seconds, from, to }),
    )
    .replace(/(\d+)번 (\d+\.\d+)초/g, '#$1 $2s')
    .replace(
      /(오전|오후) (\d+:\d+:\d+)/g,
      (_, period, time) => time + (period === '오전' ? ' AM' : ' PM'),
    )
    .replace(/E로 고철 (\d+) 회수/g, (_, amount) =>
      t('first', { key: 'E', amount }),
    )
    .replace(/(좌현|우현) 방어 · (\d+) 흡수/g, (_, s, n) =>
      t('block', { side: s === '좌현' ? t('m138') : t('m139'), amount: n }),
    )
    .replace(/신호기 (\d) 점유 · 남은 잠금 (\d)/g, (_, count, locks) =>
      t('beacons', { count, locks }),
    )
    .replace(/(고철|전력|회로) (\d+) 부족/g, (_, s, amount) =>
      t('shortage', { amount, resource: display(s).toLowerCase() }),
    )
    .replace(pattern, (phrase) =>
      t(phrases.get(phrase)!)
        .replace(/<[^>]*>/g, '')
        .trimStart(),
    )
    .replace(/(\d+) times\b/g, '$1×')
    .replace(/(\d+)번/g, '#$1')
  if (/[가-힣]/.test(result)) report(value)
  return result
}
const originals = new WeakMap<Node, string>()
export function source(el: Element) {
  return el.childNodes.length === 1
    ? (originals.get(el.firstChild!) ?? el.textContent)
    : el.textContent
}
function translate(node: Node) {
  if (!node.isConnected) return
  if (node instanceof Text) {
    if (node.parentElement?.closest('[translate=no],script,style,textarea'))
      return
    const raw = originals.get(node) ?? node.data
    if (!/[가-힣]/.test(raw)) return
    originals.set(node, raw)
    const value = display(raw)
    if (node.data !== value) node.data = value
  } else if (node instanceof HTMLElement) {
    if (node.translate === false || node.matches('script,style')) return
    for (const attr of ['title', 'aria-label']) {
      const a = node.getAttributeNode(attr)
      if (!a) continue
      const raw = originals.get(a) ?? a.value
      originals.set(a, raw)
      const value = display(raw)
      if (value !== a.value) a.value = value
    }
    node.childNodes.forEach(translate)
  }
}
const signs = new Set<() => void>()
export function signText(
  texture: { needsUpdate: boolean },
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  width: number,
) {
  const base = ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height)
  let last = ''
  function draw() {
    const value = display(text)
    if (value === last) return
    last = value
    ctx.putImageData(base, 0, 0)
    ctx.fillText(value, x, y, width)
    texture.needsUpdate = true
  }
  signs.add(draw)
  draw()
}
let save: (v: Language) => void = () => {}
function sync() {
  document.documentElement.lang = current
  document.title = t('menuTitle')
  document
    .querySelectorAll<HTMLElement>('[data-lang]')
    .forEach((b) =>
      b.setAttribute('aria-pressed', String(b.dataset.lang === current)),
    )
  translate(document.body)
  signs.forEach((draw) => draw())
}
export function picker(root: HTMLElement) {
  root.classList.add('languages')
  for (const lang of ['en', 'ko'] as const) {
    const b = document.createElement('button')
    b.translate = false
    b.lang = lang
    b.dataset.lang = lang
    b.textContent = lang === 'ko' ? '한국어' : 'English'
    b.setAttribute('aria-pressed', String(current === lang))
    b.onclick = (event) => {
      event.stopPropagation()
      if (current === lang) return
      current = lang
      sync()
      save(lang)
    }
    root.append(b)
  }
}
export function localize(lang: Language, write: (v: Language) => void) {
  current = lang === 'ko' ? 'ko' : 'en'
  save = write
  const box = document.getElementById('languages')!
  picker(box)
  sync()
  new MutationObserver((records) => {
    for (const r of records) r.addedNodes.forEach(translate)
  }).observe(document.body, { childList: true, subtree: true })
  document.body.classList.add('ready')
}
