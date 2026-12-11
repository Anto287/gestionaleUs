// Solo per la demo locale. Il registro conserva le ultime 50 versioni
// delle tabelle, senza credenziali, preferenze o allegati.
type Riga = { id: string }
export interface Versione {
  id: string
  chiave: string
  prima: Riga[]
  dopo: Riga[]
  data: number
}
const coda = 'us-demo:__pending/'
const prefisso = 'us-demo:'
const viste = new Map<string, string | null>()
let db: Promise<IDBDatabase> | undefined

function apri() {
  if (!db)
    db = new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('us-demo-archivio', 1)
      req.onupgradeneeded = () => {
        const store = req.result.createObjectStore('versioni', { keyPath: 'id' })
        store.createIndex('data', 'data')
      }
      req.onerror = () => {
        db = undefined
        reject(req.error)
      }
      req.onsuccess = () => resolve(req.result)
    })
  return db
}

export function osserva(chiave: string) {
  viste.set(chiave, localStorage.getItem(prefisso + chiave))
}

export function registra(chiave: string, dopo: Riga[]) {
  const key = prefisso + chiave
  const raw = localStorage.getItem(key)
  if (viste.has(chiave) && viste.get(chiave) !== raw)
    throw Error('Modifica da un’altra scheda. Ricarica la demo prima di continuare.')
  const prima = JSON.parse(raw ?? '[]')
  const value = JSON.stringify(dopo)
  if (raw === value) return
  const id = crypto.randomUUID()
  const versione: Versione = { id, data: Date.now(), chiave, prima, dopo }
  localStorage.setItem(coda + id, JSON.stringify(versione))
  try {
    localStorage.setItem(key, value)
  } catch (e) {
    localStorage.removeItem(coda + id)
    throw e
  }
  osserva(chiave)
  void sincronizza()
}

export async function cronologia(): Promise<Versione[]> {
  const store = (await apri()).transaction('versioni').objectStore('versioni')
  return new Promise((resolve, reject) => {
    const req = store.index('data').getAll()
    req.onsuccess = () => resolve(req.result.reverse())
    req.onerror = () => reject(req.error)
  })
}

export function inAttesa() {
  return Object.keys(localStorage).filter((k) => k.startsWith(coda))
}

let attivo = false
let retry: number | undefined
export async function sincronizza() {
  if (attivo) return
  attivo = true
  clearTimeout(retry)
  try {
    while (inAttesa().length) {
      const archivio = await apri()
      const keys = inAttesa()
      await new Promise<void>((resolve, reject) => {
        const tx = archivio.transaction('versioni', 'readwrite')
        const store = tx.objectStore('versioni')
        for (const k of keys) {
          const raw = localStorage.getItem(k)
          if (raw) store.put(JSON.parse(raw))
        }
        const cursor = store.index('data').openCursor(null, 'prev')
        let count = 0
        cursor.onsuccess = () => {
          const c = cursor.result
          if (!c) return
          if (++count > 50) c.delete()
          c.continue()
        }
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
      })
      keys.forEach((k) => localStorage.removeItem(k))
    }
  } catch {
    retry = window.setTimeout(sincronizza, 5000)
  } finally {
    attivo = false
    window.dispatchEvent(new Event('demo-archivio'))
  }
}

export function ripristina(v: Versione) {
  const attuale = JSON.parse(localStorage.getItem(prefisso + v.chiave) ?? '[]')
  if (JSON.stringify(attuale) !== JSON.stringify(v.dopo))
    throw Error('La tabella è cambiata. Ripristina prima la versione più recente.')
  registra(v.chiave, v.prima)
}
