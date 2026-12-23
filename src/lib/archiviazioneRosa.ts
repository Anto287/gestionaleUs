import type { Allenamento, Distinta, Giocatore, Partita } from '../types'
import { categoriaStorica, isArchiviato } from './categoria.ts'

import { quotaSaldata } from './quota.ts'

export function archiviaGiocatore(g: Giocatore, oggi: string): Partial<Giocatore> {
  if (isArchiviato(g) || quotaSaldata(g)) return {}
  return { categoria: 'archiviato', categoriaPrimaArchivio: categoriaStorica(g),
    archiviazioni: [...(g.archiviazioni ?? []), { dal: oggi }] }
}
export function riattivaGiocatore(g: Giocatore, oggi: string): Partial<Giocatore> {
  if (!isArchiviato(g)) return {}
  return { categoria: categoriaStorica(g), categoriaPrimaArchivio: undefined,
    archiviazioni: (g.archiviazioni ?? []).map((p) => p.al ? p : { ...p, al: oggi }) }
}
export function attivoAllaData(g: Giocatore, data: string): boolean {
  const periodi = g.archiviazioni ?? []
  if (isArchiviato(g) && !periodi.some(p => !p.al)) return false
  return !periodi.some(p => p.dal <= data && (!p.al || data < p.al))
}
export function riferimentiPartita(p: Partita): Set<string> {
  return new Set([
    ...(p.marcatori ?? []).map(x => x.giocatoreId),
    ...(p.assist ?? []).map(x => x.giocatoreId),
    ...(p.ammoniti ?? []), ...(p.espulsi ?? []), ...(p.titolari ?? []), ...(p.subentrati ?? []),
    ...Object.keys(p.giornateSqualifica ?? {}),
    ...(p.formazione?.posti ?? []).filter((id): id is string => !!id),
    ...(p.formazione?.cambi ?? []).flatMap(c => [c.esce, c.entra]),
  ])
}
/** Protegge anche registri senza gol, squalifiche, convocazioni, quote versate. */
export function haStoricoGiocatore(g: Giocatore, sedute: Allenamento[], partite: Partita[], distinte: Distinta[] = []): boolean {
  return isArchiviato(g) || !!g.archiviazioni?.length || !!g.versamentiQuota?.length || g.quotaPagata === true
    || sedute.some(s => Object.hasOwn(s.presenze ?? {}, g.id) || Object.hasOwn(s.presenzeOspiti ?? {}, g.id))
    || partite.some(p => riferimentiPartita(p).has(g.id))
    || distinte.some(d => d.convocati?.some(c => c.id === g.id))
}
