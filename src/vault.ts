import { locale } from './i18n.ts'
import { encodeSave } from './wire.ts'
import { blank, type Data } from './checkpoint.ts'
import { validate, type Save } from './validation.ts'
export const databaseName = 'colossal-engine'
const conflict = '다른 탭에서 기록이 변경됐습니다'
function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => request.result.createObjectStore('records')
    request.onblocked = () =>
      reject(Error('기록을 사용하는 다른 창을 닫아 주세요'))
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}
function valid(value: unknown) {
  try {
    return validate(value)
  } catch {
    return null
  }
}
export class Vault {
  data: Data = blank()
  saved: Save | null = null
  backup: Save | null = null
  private db?: IDBDatabase
  private revision = 0
  private corruptRevision: unknown
  recoverable = false
  private pending = 0
  private tail = Promise.resolve(true)
  error = ''
  locked = false
  ready = false
  get busy() {
    return this.pending > 0
  }
  get status() {
    return this.busy
      ? '저장 중…'
      : this.error
        ? '저장 실패 · ' + this.error
        : this.saved
          ? '저장 완료 · ' +
            new Date(this.saved.savedAt).toLocaleString(locale())
          : '저장 기록 없음'
  }
  async open() {
    try {
      this.db = await connect()
      const tx = this.db.transaction('records'),
        store = tx.objectStore('records')
      const head = store.get('main'),
        last = store.get('backup')
      await new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
      })
      this.corruptRevision = head.result?.revision
      this.revision =
        Number.isSafeInteger(this.corruptRevision) && head.result.revision >= 0
          ? head.result.revision
          : 0
      if (head.result?.schemaVersion > 1) {
        this.locked = true
        throw Error('더 최신 버전의 기록은 덮어쓸 수 없습니다')
      }
      this.backup = valid(last.result)
      if (head.result !== undefined || this.backup) {
        this.locked = true
        this.recoverable = true
        this.saved = validate(head.result)
        this.recoverable = false
        this.data = structuredClone({
          profile: this.saved.profile,
          run: this.saved.run,
        })
        this.locked = false
      }
    } catch (e) {
      this.error = this.db
        ? '저장본을 열 수 없습니다 · ' + (e as Error).message
        : '브라우저 저장소에 접근할 수 없습니다'
      this.db?.close()
      this.db = undefined
    }
    this.ready = true
  }
  exportFile() {
    return validate({
      ...this.data,
      schemaVersion: 1,
      revision: this.revision,
      savedAt: this.saved?.savedAt ?? 0,
    })
  }
  flush() {
    return this.tail
  }
  write(replacement?: Save, recover = false) {
    const copy = structuredClone(
      replacement
        ? { run: replacement.run, profile: replacement.profile }
        : this.data,
    )
    this.pending++
    this.tail = this.tail.then(async () => {
      try {
        if (this.locked && !(recover && this.recoverable && replacement))
          return false
        const next = validate({
          ...copy,
          schemaVersion: 1,
          revision: Math.max(this.revision, this.backup?.revision ?? 0) + 1,
          savedAt: Date.now(),
        })
        const db = (this.db ??= await connect())
        await new Promise<void>((resolve, reject) => {
          const tx = db.transaction('records', 'readwrite'),
            store = tx.objectStore('records'),
            head = store.get('main')
          let changed = false
          head.onsuccess = () => {
            const current = head.result
            if (
              (recover
                ? current?.revision !== this.corruptRevision || !!valid(current)
                : (current?.revision ?? 0) !== this.revision) ||
              current?.schemaVersion > 1 ||
              (!recover && current !== undefined && !valid(current))
            ) {
              changed = true
              tx.abort()
              return
            }
            try {
              if (current && !recover) store.put(current, 'backup')
              store.put(encodeSave(next), 'main')
            } catch {
              tx.abort()
            }
          }
          tx.oncomplete = () => resolve()
          tx.onabort = () => reject(changed ? Error(conflict) : tx.error)
        })
        if (this.saved) this.backup = this.saved
        this.saved = next
        this.revision = next.revision
        if (replacement) this.data = copy
        this.recoverable = false
        this.locked = false
        this.error = ''
        return true
      } catch (e) {
        const msg = (e as Error)?.message
        if (msg === conflict) {
          this.locked = true
          this.recoverable = false
        }
        this.error =
          msg === conflict
            ? conflict
            : '기록을 쓰지 못했습니다. 저장 공간과 권한을 확인하세요'
        return false
      } finally {
        this.pending--
      }
    })
    return this.tail
  }
}
