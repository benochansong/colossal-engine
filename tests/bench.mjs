import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { writeFileSync, mkdirSync } from 'node:fs'
const folder = process.argv[2] || '.tools/bench'
const browser = await chromium.launch({
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
})
const output = { version: browser.version(), runs: [] }
mkdirSync('reports', { recursive: true })
try {
  for (const width of [1280, 1920]) {
    const p = await browser.newPage({
      viewport: { width, height: (width * 9) / 16 },
    })
    p.on('pageerror', (e) => {
      console.error(e)
      process.exitCode = 1
    })
    await p.goto(pathToFileURL(folder + '/index.html').href + '?test')
    await p.waitForFunction(() => window.simulation)
    await p.click('#start')
    output.gpu = await p.evaluate(() => {
      const gl = document.querySelector('canvas').getContext('webgl2')
      return gl.getParameter(
        gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL,
      )
    })
    for (const area of ['salt', 'port', 'north'])
      for (let rep = 1; rep <= Number(process.argv[4] || 3); rep++) {
        const row = await p.evaluate(
          async ({ area, rep, width }) => {
            const {
              g,
              fresh,
              mount,
              prefs,
              view,
              advance,
              stats,
              prepare,
              prepareNorth,
              info,
            } = simulation
            const transition = performance.now()
            Object.assign(g, fresh(), { mode: 'drive' })
            prefs.low = width === 1280
            prefs.quality = prefs.low ? 0 : 1
            if (area === 'port') {
              prepare()
              Object.assign(g.port, {
                active: true,
                merged: true,
                route: 'bridge',
                closed: true,
              })
              Object.assign(g, {
                engaged: true,
                p: { x: 0, z: -235 },
                enemy: { x: 0, z: -300 },
                armor: 180,
              })
            }
            if (area === 'north') {
              prepareNorth()
              Object.assign(g.north, {
                active: true,
                inside: true,
                phase: 3,
                left: 5,
              })
              Object.assign(g, {
                engaged: true,
                p: { x: -56, z: 42 },
                enemy: { x: 0, z: 18 },
                armor: 1,
              })
            }
            mount(g, area === 'salt' ? 'leg' : 'track')
            view.zoom = view.distance = 52
            view.angle = view.pitch = 0
            const frame = () =>
              new Promise((resolve) => requestAnimationFrame(resolve))
            const key = (type) =>
              window.dispatchEvent(new KeyboardEvent(type, { code: 'KeyW' }))
            if (area === 'salt') key('keydown')
            const initial = await frame(),
              load = performance.now() - transition
            let times = [],
              prev = initial,
              t = initial,
              peak = 0,
              audio = 0,
              cpu = 0,
              calls = 0,
              tris = 0
            const step = () => {
              if (area === 'north' && g.north.left < 0.15) g.north.left = 5
              advance(1 / 240)
            }
            while (t - initial < 5000) {
              step()
              t = await frame()
            }
            prev = t
            const start = t,
              sim = stats.sim
            while (t - start < 20000) {
              if (document.hidden) throw Error('inactive')
              step()
              t = await frame()
              times.push(t - prev)
              prev = t
              peak = Math.max(peak, stats.particles)
              audio = Math.max(audio, stats.voices)
              calls += info.render.calls
              tris += info.render.triangles
              cpu += stats.cpu
            }
            key('keyup')
            if (g.mode !== 'drive' || (area === 'salt' && g.actual < 1))
              throw Error(
                'scene stopped ' +
                  JSON.stringify([g.p, g.hp, g.mode, g.actual]),
              )
            const n = times.length
            times.sort((a, b) => a - b)
            const q = (f) => times[Math.ceil(n * f) - 1],
              canvas = document.querySelector('canvas')
            return {
              width,
              area,
              rep,
              scale: devicePixelRatio,
              buffer: canvas.width + 'x' + canvas.height,
              quality: prefs.quality,
              load,
              ms: t - start,
              fps: (1000 * n) / (t - start),
              p50: q(0.5),
              p95: q(0.95),
              p99: q(0.99),
              slow: times.filter((x) => x > 50).length,
              peak,
              audio,
              calls: calls / n,
              tris: tris / n,
              cpu: cpu / n,
              sim: (stats.sim - sim) / n,
            }
          },
          { width, area, rep },
        )
        output.runs.push(row)
        console.log(
          width,
          area,
          rep,
          row.fps.toFixed(2),
          row.p95,
          row.peak,
          row.audio,
        )
        writeFileSync(
          'reports/' + process.argv[3] + '.json',
          JSON.stringify(
            output,
            (_, v) => (typeof v === 'number' ? +v.toFixed(3) : v),
            2,
          ) + '\n',
        )
      }
    await p.close()
  }
} finally {
  await browser.close()
}
