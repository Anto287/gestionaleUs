import type { CollectionMap, CollectionName } from '../../collections'
import { useData } from '../../data/DataProvider'

export interface Collection<T> {
  items: T[]
  add: (item: Omit<T, 'id'>) => string
  update: (id: string, patch: Partial<T>) => void
  remove: (id: string) => void
  /** rimette un record eliminato con lo stesso id (per l'«Annulla») */
  ripristina: (item: T) => void
  replace: (next: T[]) => void
}

/**
 * Accesso a una raccolta della stagione attiva. I dati arrivano dal
 * DataProvider (Drive del Riolunato, o browser se il Drive non è
 * configurato). Le pagine non sanno da dove vengono: usano solo questo hook.
 */
export function useCollection<K extends CollectionName>(nome: K, vistaRosa?: 'ospiti'): Collection<CollectionMap[K]> {
  type T = CollectionMap[K]
  const data = useData()
  return {
    items: data.getItems<T>(nome, vistaRosa),
    add: (item) => data.add<T>(nome, item),
    update: (id, patch) => data.update<T>(nome, id, patch),
    remove: (id) => data.remove(nome, id),
    ripristina: (item) => data.restore(nome, item),
    replace: (next) => data.replaceAll(nome, next),
  }
}
