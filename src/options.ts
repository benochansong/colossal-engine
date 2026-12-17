import { picker, t, type Language } from './i18n.ts'
export const volumes = {
  master: '전체',
  music: '음악',
  effects: '기계·전투',
  ambient: '환경음',
  warning: '경고음',
}
export type Channel = keyof typeof volumes
export const defaults = () => ({
  language: 'en' as Language,
  sound: true,
  shake: true,
  low: false,
  garden: false,
  quality: 1,
  help: true,
  reduce: false,
  master: 80,
  music: 34,
  effects: 85,
  ambient: 50,
  warning: 95,
})
export type Options = ReturnType<typeof defaults>
export function settings(p: Options) {
  const dialog = document.getElementById('archive') as HTMLDialogElement
  function show() {
    dialog.replaceChildren()
    const title = document.createElement('h2')
    title.textContent = '설정'
    dialog.append(title)
    function row(name: string, control: HTMLElement) {
      const label = document.createElement('label')
      label.className = 'option'
      label.append(name, control)
      dialog.append(label)
    }
    const langs = document.createElement('div')
    picker(langs)
    const languageRow = document.createElement('div')
    languageRow.className = 'option'
    const caption = document.createElement('span')
    caption.id = 'settingsLanguage'
    caption.textContent = t('language', {}, 'ko')
    langs.setAttribute('role', 'group')
    langs.setAttribute('aria-labelledby', caption.id)
    languageRow.append(caption, langs)
    dialog.append(languageRow)
    const note = document.createElement('small')
    note.id = 'settingsNote'
    dialog.append(note)
    const quality = document.createElement('select')
    ;['낮음', '보통', '높음'].forEach((x, i) =>
      quality.add(new Option(x, String(i))),
    )
    quality.value = String(p.quality)
    quality.onchange = () => {
      p.quality = +quality.value
      p.low = !p.quality
    }
    row('그래픽 품질', quality)
    for (const [key, label] of [
      ['help', '첫 출격 도움말'],
      ['shake', '화면 흔들림'],
      ['reduce', '섬광 줄이기'],
      ['sound', '음소거'],
    ] as const) {
      const input = document.createElement('input')
      input.type = 'checkbox'
      input.checked = key === 'sound' ? !p.sound : p[key]
      input.onchange = () =>
        (p[key] = key === 'sound' ? !input.checked : input.checked)
      row(label, input)
    }
    for (const key of Object.keys(volumes) as Channel[]) {
      const slider = document.createElement('input')
      slider.type = 'range'
      slider.value = String(p[key])
      slider.setAttribute('aria-label', volumes[key])
      const read = document.createElement('output')
      read.textContent = p[key] + '%'
      slider.oninput = () => {
        p[key] = +slider.value
        read.textContent = slider.value + '%'
      }
      const wrap = document.createElement('span')
      wrap.append(slider, read)
      row(volumes[key], wrap)
    }
    const credits = document.createElement('p')
    credits.textContent =
      t('credits', {}, 'ko') +
      ' · COLOSSAL ENGINE / Three.js / Anton / Noto Sans KR'
    dialog.append(credits)
    const voice = document.createElement('p')
    voice.textContent = t('controlsVoice', {}, 'ko')
    dialog.append(voice)
    const close = document.createElement('button')
    close.textContent = '닫기'
    close.onclick = () => dialog.close()
    dialog.append(close)
    dialog.showModal()
  }
  for (const id of ['options', 'pauseOptions'])
    document.getElementById(id)!.onclick = show
}
