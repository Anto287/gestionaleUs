import type { CollectionMap, CollectionName } from '../../collections'
import { useData, type VistaRosa } from '../../data/DataProvider'

export interface Collection<T> {
  items: T[]
  add: (item: Omit<T, 'id'>) => string
  update: (id: string, patch: Partial<T>) => boolean
  remove: (id: string) => boolean
  /** rimette un record eliminato con lo stesso id (per l'«Annulla») */
  ripristina: (item: T) => void
  replace: (next: T[]) => void
}

/**
 * Accesso a una raccolta della stagione attiva. I dati arrivano dal
 * DataProvider (Drive del Riolunato, o browser se il Drive non è
 * configurato). Le pagine non sanno da dove vengono: usano solo questo hook.
 */
export function useCollection<K extends CollectionName>(nome: K, vistaRosa?: VistaRosa): Collection<CollectionMap[K]> {
  const data = useData()
  return {
    items: data.getItems(nome, vistaRosa),
    add: (item) => data.add(nome, item),
    update: (id, patch) => data.update(nome, id, patch),
    remove: (id) => data.remove(nome, id),
    ripristina: (item) => data.restore(nome, item),
    replace: (next) => data.replaceAll(nome, next),
  }
}
