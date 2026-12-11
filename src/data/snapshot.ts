import { COLLECTIONS, CONFERME_COMPLEANNI } from '../collections'
import * as store from '../core/api/driveStore'

type Store = Record<string, Array<{ id: string }>>
// raccolte NON divise per stagione: la cassa è continua nel tempo, e così
// anche i conti in sospeso con le altre società e le schede degli avversari
// (si ritrovano l'anno dopo)
const COLLEZIONI_GLOBALI = new Set(['conti', 'serviziIncasso', 'partecipantiIncasso', 'speseCondivise', 'avversari', 'loghi', 'manutenzioniPeriodiche', CONFERME_COMPLEANNI])
export const SEASON_GLOBALE = 'globale'
// Il catalogo dei file Drive non è una tabella gestionale.
export const TABELLE = COLLECTIONS.filter((c) => c !== 'documenti')
export function seasonDi(collection: string, attiva: string): string {
  return COLLEZIONI_GLOBALI.has(collection) ? SEASON_GLOBALE : attiva
}

/** La cache serve al confronto dei dati, ma non sblocca mai l’avvio. */
export function copiaLocale(attiva: string): { data: Store; completa: boolean } {
  const data: Store = {}
  let trovate = 0
  for (const c of COLLECTIONS) {
    const items = store.listCache<{ id: string }>(c, seasonDi(c, attiva))
    if (items) {
      data[c] = items
      trovate++
    }
  }
  return { data, completa: trovate === COLLECTIONS.length }
}

