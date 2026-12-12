import { config } from '../../config'
import { loadValue } from './storage'
import { COLLECTIONS } from '../../collections'

type Row = { id: string }
export interface Change {
  action: 'putChecked' | 'deleteChecked'
  collection: string
  season: string
  requestId: string
  record?: Row
  id?: string
  atteso: Row | null
}
type Table = { collection: string; season: string }
type Entry = Change & { created: number; issue?: string }
const dbName = 'gestionale-v2:' + config.clubId + ':' + config.drive.url
const key = (t: Table) => JSON.stringify([t.season, t.collection])
const signal = () => window.dispatchEvent(new Event('us-sync'))
let connection: Promise<IDBDatabase> | undefined
let generation = 0

function open() {
  if (!connection) connection = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(dbName, 2)
    req.onupgradeneeded = e => {
      const db = req.result
      if (e.oldVersion < 1) db.createObjectStore('tables')
      if (e.oldVersion < 2) {
        for (const name of ['pending', 'history']) {
          const store = db.createObjectStore(name, { autoIncrement: true })
          store.createIndex('request', 'requestId', { unique: true })
        }
      }
    }
    req.onerror = () => { connection = undefined; reject(req.error) }
    req.onsuccess = () => {
      req.result.onversionchange = () => { req.result.close(); connection = undefined }
      resolve(req.result)
    }
  })
  return connection
}

async function transaction<T>(names: string[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => () => T) {
  const gen = generation
  const db = await open()
  if (generation !== gen) throw Error('Sessione cambiata')
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(names, mode)
    tx.onabort = () => reject(tx.error ?? Error('Archivio locale non disponibile'))
    try {
      const result = work(tx)
      tx.oncomplete = () => resolve(result())
    } catch (e) { tx.abort(); reject(e) }
  })
}

export async function clearOffline() {
  generation++
  await transaction(['tables','pending','history'], 'readwrite', tx => {
    for (const name of ['tables','pending','history']) tx.objectStore(name).clear()
    return () => undefined
  })
  signal()
}

export function records(name: 'pending' | 'history') {
  return transaction([name], 'readonly', tx => {
    const req = tx.objectStore(name).getAll()
    return () => req.result as Entry[]
  })
}

export async function cacheTables(tables: Table[], result: Record<string, unknown[]>) {
  if (!loadValue('__secret') || !tables.length || !tables.every(t => Array.isArray(result[t.collection]))) return
  await transaction(['tables'], 'readwrite', tx => {
    for (const t of tables) tx.objectStore('tables').put({ rows: result[t.collection], date: Date.now() }, key(t))
    return () => undefined
  })
}

function apply(rows: Row[], e: Change) {
  const id = e.record?.id ?? e.id
  const index = rows.findIndex(x => x.id === id)
  if (e.action === 'deleteChecked') {
    if (index >= 0) rows.splice(index, 1)
  } else if (e.record) {
    if (index < 0) rows.push(e.record)
    else rows[index] = e.record
  }
}

export async function cachedTables(tables: Table[]) {
  const result = await transaction(['tables'], 'readonly', tx => {
    const reads = tables.map(t => tx.objectStore('tables').get(key(t)))
    return () => reads.map(r => r.result)
  })
  if (!result.every(x => Array.isArray(x?.rows))) throw Error('Copia offline incompleta')
  return overlay(tables, Object.fromEntries(tables.map((t, i) => [t.collection, result[i].rows])))
}

export async function overlay(tables: Table[], lists: Record<string, unknown[]>) {
  for (const e of await records('pending')) {
    if (tables.some(t => key(e) === key(t)) && lists[e.collection]) apply(lists[e.collection] as Row[], e)
  }
  return lists
}

export async function enqueue(change: Change) {
  if (!loadValue('__secret')) throw Error('Sessione terminata')
  await transaction(['pending'], 'readwrite', tx => {
    const pending = tx.objectStore('pending')
    const req = pending.index('request').getKey(change.requestId)
    req.onsuccess = () => {
      if (req.result === undefined) pending.add({ ...change, created: Date.now() })
    }
    return () => undefined
  })
  signal()
}

async function acknowledge(e: Entry) {
  await transaction(['pending','history','tables'], 'readwrite', tx => {
    const pending = tx.objectStore('pending')
    const req = pending.index('request').getKey(e.requestId)
    req.onsuccess = () => {
      if (req.result === undefined) return
      pending.delete(req.result)
      const table = tx.objectStore('tables')
      const current = table.get(key(e))
      current.onsuccess = () => {
        if (!current.result) return
        apply(current.result.rows, e)
        table.put(current.result, key(e))
      }
      const history = tx.objectStore('history')
      history.add(e)
      const keys = history.getAllKeys()
      keys.onsuccess = () => keys.result.slice(0, -100).forEach(k => history.delete(k))
    }
    return () => undefined
  })
  signal()
}

export async function discard(requestId: string) {
  await transaction(['pending'], 'readwrite', tx => {
    const pending = tx.objectStore('pending')
    const req = pending.index('request').getKey(requestId)
    req.onsuccess = () => { if (req.result !== undefined) pending.delete(req.result) }
    return () => undefined
  })
  signal()
}

export function inverse(e: Change): Change {
  const base = { season: e.season, collection: e.collection, requestId: crypto.randomUUID(), atteso: e.record ?? null }
  return e.atteso ? { ...base, action: 'putChecked', record: e.atteso } :
    { ...base, action: 'deleteChecked', id: e.record?.id }
}

// Per ogni riga conserva l'ordine anche se la prima operazione è in conflitto.
export async function flush(send: (change: Change) => Promise<void>, retry = false) {
  const gen = generation
  const run = async () => {
    const blocked = new Set<string>()
    for (const e of await records('pending')) {
      if (!navigator.onLine || generation !== gen || !loadValue('__secret')) break
      const row = key(e) + '/' + (e.record?.id ?? e.id)
      if (blocked.has(row)) continue
      if (e.issue && !retry) { blocked.add(row); continue }
      if (!['putChecked','deleteChecked'].includes(e.action) || !COLLECTIONS.some(c => c === e.collection) || e.collection === 'documenti') throw Error('Richiesta locale non valida')
      try {
        const { action, collection, season, requestId, record, id, atteso } = e
        await send({ action, collection, season, requestId, record, id, atteso })
      } catch (err) {
        if (err instanceof TypeError || (err instanceof Error && err.name === 'TimeoutError')) break
        blocked.add(row)
        await transaction(['pending'], 'readwrite', tx => {
          const store = tx.objectStore('pending')
          const req = store.index('request').getKey(e.requestId)
          req.onsuccess = () => {
            if (req.result !== undefined) store.put({ ...e, issue: String(err).slice(0,300) }, req.result)
          }
          return () => undefined
        })
        signal()
        continue
      }
      if (generation !== gen) return
      await acknowledge(e)
    }
  }
  if (navigator.locks) await navigator.locks.request('gestionale-sync-' + config.clubId, run)
  else await run()
}
