export const levels = {
  explore: { name: '탐험', factor: 0.75, help: '기초 안내' },
  standard: { name: '표준', factor: 1, help: '상황별 안내' },
  challenge: { name: '도전', factor: 1.25, help: '간소 안내' },
}
export type Difficulty = keyof typeof levels
export const damage = (g: { difficulty: Difficulty }, base: number) =>
  Math.round(base * levels[g.difficulty].factor)
export const absorbed = (g: { difficulty: Difficulty }, base = 16) =>
  damage(g, base) - damage(g, 4)
export function selector(id: string) {
  const root = document.getElementById(id)!
  let selected: Difficulty = 'standard'
  for (const key of Object.keys(levels) as Difficulty[]) {
    const b = document.createElement('button'),
      item = levels[key]
    b.id = id === 'level' ? key : 'practice-' + key
    b.textContent =
      item.name + ' · 피해 ×' + item.factor.toFixed(2) + '\n' + item.help
    b.setAttribute('aria-pressed', String(key === selected))
    b.onclick = () => {
      selected = key
      for (const e of root.children)
        e.setAttribute('aria-pressed', String(e === b))
    }
    root.append(b)
  }
  return () => selected
}
