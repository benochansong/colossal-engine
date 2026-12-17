import { height, penetration } from '../src/motion.ts'
import { mount } from '../src/garage.ts'
import { gait } from '../src/runningGear.ts'
import { fresh } from '../src/state.ts'
const g = fresh()
mount(g, 'leg')
g.speed = g.actual = 7
const rows = []
for (const [name, fn] of [
  ['terrain', (i) => height(Math.sin(i) * 80, (i % 500) - 250)],
  [
    'obstacles',
    (i) =>
      penetration({ x: 12 * Math.sin(i), z: 220 - (i % 400) }, i / 60, g.enemy),
  ],
  [
    'feet',
    (i) => {
      g.p.z -= 0.06
      gait(g, 1 / 60)
      if (i % 500 === 499) {
        g.p.z = 220
        mount(g, 'leg')
        g.actual = g.speed = 7
      }
    },
  ],
]) {
  const values = []
  let sink = 0
  for (let r = 0; r < 6; r++) {
    const start = performance.now()
    for (let i = 0; i < 30000; i++) sink += Number(!!fn(i))
    values.push((performance.now() - start) / 30)
  }
  rows.push({
    name,
    medianMicroseconds: values.slice(1).sort((a, b) => a - b)[2],
    sink,
  })
}
console.table(rows)
