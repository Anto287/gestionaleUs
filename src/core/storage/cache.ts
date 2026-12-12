import { config } from '../../config'
import { keysWithPrefix, loadValue, removeValue, saveValue } from './storage'

const DRIVE_URL: string = config.drive.url
export function lsKey(collection: string, season: string): string {
  return `${season}/${collection}`
}
// --- copia locale delle raccolte ---
//
// Ogni lettura riuscita lascia una copia nel browser, usata per confrontare
// gli aggiornamenti e conservare le liste invariate. La cache non sblocca
// l’avvio: prima di accedere si attendono tutte le tabelle dal Drive.

const CACHE_DATI = '__dati/'

function cacheKey(collection: string, season: string): string {
  return `${CACHE_DATI}${season}/${collection}`
}

/** L'ultima copia letta di una raccolta, o null se non c'è. */
export function listCache<T>(collection: string, season: string): T[] | null {
  if (!DRIVE_URL) return null
  try {
    const raw = loadValue(cacheKey(collection, season))
    if (!raw) return null
    const items = JSON.parse(raw)
    return Array.isArray(items) ? (items as T[]) : null
  } catch {
    return null
  }
}

/** Aggiorna la copia locale di una raccolta (dopo una lettura o una modifica). */
export function salvaCacheLista(collection: string, season: string, items: unknown[]): void {
  if (!DRIVE_URL) return
  try {
    saveValue(cacheKey(collection, season), JSON.stringify(items))
  } catch {
    /* spazio finito: pazienza, la prossima volta si legge dal Drive */
  }
}

/**
 * Svuota tutte le copie locali delle raccolte. Si chiama uscendo dall'app:
 * sono dati dei tesserati, non devono restare sul dispositivo di chi ha
 * fatto logout (come per l'archivio).
 */
export function pulisciCacheDati(): void {
  for (const k of keysWithPrefix(CACHE_DATI)) removeValue(k)
}

/**
 * Toglie dal browser tutto quello che resta di una stagione eliminata: le
 * copie locali delle raccolte e, senza Drive, le raccolte stesse.
 */
export function pulisciCacheStagione(season: string): void {
  if (!season) return
  for (const k of keysWithPrefix(cacheKey('', season))) removeValue(k)
  for (const k of keysWithPrefix(lsKey('', season))) removeValue(k)
}
