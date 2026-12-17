import { localize, source, locale, t } from './i18n.ts'
import { archive } from './archive.ts'
import { Vault } from './vault.ts'
import {
  award,
  describe,
  pack,
  points,
  reason,
  region,
  resume,
  type prefs,
} from './checkpoint.ts'
import { rememberEntrance } from './expedition.ts'
import type { Game } from './state.ts'

const button = (id: string) => document.getElementById(id) as HTMLButtonElement
const date = (ms: number) => new Date(ms).toLocaleString(locale())
function fingerprint(g: Game) {
  return JSON.stringify([
    g.kind,
    g.deck,
    g.collected,
    g.cargo.items,
    g.scrap,
    g.circuits,
    g.bus.settings.attack,
    g.bus.settings.off,
    g.hp,
  ])
}
export function persistence(
  g: Game,
  settings: ReturnType<typeof prefs>,
  clear: () => void,
  reset: () => void,
  prepare: () => void,
  north: () => void,
) {
  const v = new Vault(),
    dialogs = archive(g, v, clear),
    garden = document.getElementById('garden') as HTMLInputElement
  let previous = '',
    seen = -1,
    until = 0
  const launch = button('start').onclick!,
    home = button('exitRun').onclick!
  function startSave() {
    const entry = pack(g)
    v.data.run = { entry, latest: structuredClone(entry) }
    previous = fingerprint(g)
    v.write()
  }
  function watch() {
    if (!v.ready) return
    if (
      (Object.keys(settings) as (keyof typeof settings)[]).some(
        (k) => settings[k] !== v.data.profile.settings[k],
      )
    ) {
      v.data.profile.settings = { ...settings }
      v.write()
    }
    const run = v.data.run
    if (!run || run.latest.runId !== g.cargo.run || g.training || g.practice)
      return
    if (g.mode === 'won' || g.mode === 'ending') {
      if (run.latest.mode !== 'won' && award(v.data, g)) v.write()
      return
    }
    if (reason(g)) return
    const key = fingerprint(g)
    if (previous !== key) {
      previous = key
      run.latest = pack(g)
      v.write()
    }
  }
  function afterTick() {
    if (g.training || g.practice) return
    if (g.north.active && g.p.z < 165) g.departed = true
    if (
      (g.mode === 'ending' || g.mode === 'won') &&
      v.data.run?.latest.mode === 'drive'
    )
      watch()
    if (g.mode === 'drive' && !g.engaged && !g.port.route && !g.departed) {
      const latest = v.data.run?.latest
      if (
        latest &&
        (latest.collected.length !== g.collected.length ||
          latest.scrap !== g.scrap ||
          latest.hp !== g.hp)
      )
        watch()
    }
  }
  for (const id of ['ascend', 'nextRegion', 'retryPort', 'retryNorth']) {
    const b = button(id),
      fn = b.onclick!
    b.onclick = (e) => {
      if (!['won', 'lost'].includes(g.mode)) return
      fn.call(b, e)
      if (g.mode === 'drive') startSave()
    }
  }
  button('retrySalt').onclick = () => {
    const r = v.data.run
    if (!r || g.mode !== 'lost' || region(g)) return
    resume(g, { entry: r.entry, latest: r.entry }, prepare, north)
    reset()
    startSave()
  }
  button('start').onclick = button('restart').onclick = (e) => {
    if (!v.ready || !['title', 'lost', 'won'].includes(g.mode)) return
    const begin = () => {
      launch.call(button('start'), e)
      g.garden = settings.garden
      rememberEntrance(g, g)
      startSave()
    }
    const old = v.data.run
    if (old)
      dialogs.confirm(
        '새 원정으로 교체',
        describe(old.latest) +
          '\n이 원정의 진행 기록이 교체됩니다. 도감과 완료 기록은 유지됩니다.',
        begin,
      )
    else begin()
  }
  button('continueRun').onclick = () => {
    try {
      const run = v.exportFile().run
      if (!run) return
      resume(g, run, prepare, north)
      previous = fingerprint(g)
      reset()
    } catch {
      dialogs.error(
        '기록 또는 지역 준비에 실패했습니다. 저장 관리를 확인하세요.',
      )
    }
  }
  button('book').onclick = () => dialogs.book()
  button('recent').onclick = dialogs.recent
  button('plans').onclick = () => dialogs.book(true)
  button('register').onclick = dialogs.register
  button('saveOptions').onclick = button('storage').onclick = dialogs.storage
  button('saveState').onclick = () => {
    if (g.mode === 'drive') g.mode = 'pause'
    dialogs.storage()
  }
  garden.onchange = () => {
    settings.garden = garden.checked
    watch()
  }
  button('saveNow').onclick = () => {
    if (!reason(g) && v.data.run) {
      v.data.run.latest = pack(g)
      v.write()
    }
  }
  function last() {
    const s = v.saved?.run?.latest
    return s && s.runId === g.cargo.run
      ? '마지막 저장 · ' + points[s.point] + ' · ' + date(s.checkpointAt)
      : '이 원정의 저장 완료 기록 없음'
  }
  button('leave').onclick = (e) =>
    dialogs.confirm(
      '제목으로 돌아가기',
      last() + '\n지금 나가면 마지막 저장 이후 진행한 구간은 사라집니다.',
      () => home.call(button('exitRun'), e),
    )
  button('giveUp').onclick = (e) =>
    dialogs.confirm(
      '원정 포기',
      '현재 원정만 종료합니다. 도감과 완료 기록은 유지됩니다.',
      async () => {
        const file = v.exportFile()
        file.run = null
        if (await v.write(file)) home.call(button('exitRun'), e)
        else dialogs.storage()
      },
    )
  for (const id of ['book', 'storage', 'options', 'free', 'duel'])
    button(id).disabled = true
  const ready = v.open().then(() => {
    Object.assign(settings, v.data.profile.settings)
    if (v.recoverable && v.backup)
      settings.language = v.data.profile.settings.language =
        v.backup.profile.settings.language
    const note = document.createElement('small')
    note.id = 'languageNote'
    note.setAttribute('role', 'status')
    document.body.append(note)
    let change = 0
    localize(settings.language, async (lang) => {
      const ticket = ++change
      settings.language = v.data.profile.settings.language = lang
      const ok = await v.write()
      if (ticket !== change) return
      until = performance.now() + 2200
      note.textContent = ok ? '' : t('blocked', {}, 'ko')
      const inner = document.getElementById('settingsNote')
      if (inner) inner.textContent = note.textContent
    })
    garden.checked = settings.garden
    for (const id of ['book', 'storage', 'options', 'free', 'duel', 'start'])
      button(id).disabled = false
    update()
    if (v.locked) dialogs.storage()
  })
  document.getElementById('archive')!.addEventListener('change', watch)
  document.addEventListener('click', watch)
  window.addEventListener('keydown', watch)
  function update() {
    if (!v.ready) return
    const { profile, run } = v.data
    const label = (id: string, value: string) => {
      if (source(button(id)) !== value) button(id).textContent = value
    }
    if (g.mode === 'title') {
      button('continueRun').hidden = !run
      if (run)
        label(
          'continueRun',
          '이어하기 · ' +
            describe(run.latest) +
            '\n' +
            (v.saved?.run?.latest.checkpointAt === run.latest.checkpointAt
              ? '저장 ' + date(run.latest.checkpointAt)
              : '현재 창의 기록 · 저장 미완료'),
        )
      button('recent').hidden = !profile.completed.length
      button('gardenRow').hidden = !profile.collector
    }
    button('plans').hidden = !g.editor || g.editor.free
    button('register').hidden = g.mode !== 'won' || g.training
    button('retrySalt').hidden = g.mode !== 'lost' || !!region(g) || g.training
    button('saveMenu').hidden = g.practice || g.training
    if (g.mode === 'pause') {
      const why = reason(g)
      label(
        'safePlace',
        last() + '\n' + (why || '현재 정비 상태를 저장할 수 있습니다'),
      )
      button('saveNow').disabled = !!why || v.busy || v.locked
      button('giveUp').disabled = v.busy || v.locked
    }
    if (g.mode === 'won' || g.mode === 'lost')
      label(
        'exitNote',
        v.error ||
          (v.busy
            ? '저장 중…'
            : g.mode === 'won' && g.north.active
              ? '최근 원정 결산에 기록됨'
              : last()),
      )
    if (v.saved && seen !== v.saved.revision) {
      if (seen !== -1 || g.mode !== 'title') until = performance.now() + 2200
      seen = v.saved.revision
    }
    button('saveState').hidden =
      (!v.busy && !v.error && performance.now() > until) ||
      !['title', 'pause', 'drive', 'lost', 'won'].includes(g.mode) ||
      g.training
    if (!button('saveState').hidden)
      label('saveState', v.status + (v.error ? ' · 저장 관리 ↗' : ''))
  }
  return { ready, update, vault: v, afterTick }
}
