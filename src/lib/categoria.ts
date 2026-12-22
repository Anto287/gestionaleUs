import type { Categoria, CategoriaAttiva, Giocatore } from '../types'

/** Categoria del tesserato: giocatore, dirigente o entrambe le cose. */

type CategoriaPersona = Pick<Giocatore, 'categoria' | 'categoriaPrimaArchivio'>
export function isArchiviato(g: Pick<Giocatore, 'categoria'>): boolean {
  return g.categoria === 'archiviato'
}
export function categoriaStorica(g: CategoriaPersona): CategoriaAttiva {
  return g.categoria === 'archiviato' ? g.categoriaPrimaArchivio ?? 'giocatore' : g.categoria ?? 'giocatore'
}
export function isGiocatore(g: CategoriaPersona): boolean {
  return categoriaStorica(g) !== 'dirigente'
}

/** Il numero di tessera UISP impedisce il ritorno tra gli ospiti. */
export function puoPassareSoloAllenamento(g: Pick<Giocatore, 'categoria' | 'tessera' | 'soloAllenamento'>): boolean {
  return !isArchiviato(g) && isGiocatore(g) && !g.soloAllenamento && String(g.tessera ?? '').trim() === ''
}

export function isDirigente(g: CategoriaPersona): boolean {
  return categoriaStorica(g) === 'dirigente' || categoriaStorica(g) === 'entrambi'
}

/** Giocatore "extra": viene una tantum, va tenuto in lista ma non è sempre presente. */
export function isExtra(g: CategoriaPersona): boolean {
  return categoriaStorica(g) === 'extra'
}

export const LABEL_CATEGORIA: Record<Categoria, string> = {
  giocatore: 'Giocatore',
  dirigente: 'Dirigente',
  entrambi: 'Giocatore e dirigente',
  extra: 'Giocatore Extra',
  archiviato: 'Archiviato',
}

/** L'archiviazione passa dal comando dedicato, mai dal selettore categoria. */
export const OPZIONI_CATEGORIA = (
  Object.entries(LABEL_CATEGORIA) as [Categoria, string][]
).filter(([value]) => value !== 'archiviato').map(([value, label]) => ({ value, label }))

/** Incarichi tipici della dirigenza: suggerimenti per il campo (testo libero). */
export const RUOLI_DIRIGENZA = [
  'Presidente',
  'Vicepresidente',
  'Segretario',
  'Direttore sportivo',
  'Team manager',
  'Dirigente accompagnatore',
  'Addetto agli arbitri',
  'Magazziniere',
]

export const OPZIONI_RUOLI_DIRIGENZA = RUOLI_DIRIGENZA.map((r) => ({ value: r }))

/** I campi che valgono solo per chi gioca (via se diventa solo dirigente). */
const SOLO_GIOCATORE = [
  'ruoloPreferito',
  'ruoliAdattati',
  'bravura',
  'numeroMaglia',
  'certificatoMedico',
  'scadenzaCertificato',
  'quotaPagata',
  'quotaImporto',
  'quotaEsente',
  'infortunato',
  'rientroInfortunio',
] as const

/**
 * Ripulisce i valori del modulo di un tesserato prima di salvarli: toglie gli
 * spazi ai testi (nome e cognome agganciano archivio e albo d'oro tra le
 * stagioni: " Rossi" e "Rossi" devono essere la stessa persona), svuota i
 * testi lasciati bianchi e scarta i campi rimasti nascosti da un cambio di
 * categoria.
 */
export function ripulisciTesserato<T extends Partial<Giocatore>>(valori: T): T {
  const out: Record<string, unknown> = { ...valori }
  for (const [k, v] of Object.entries(out)) {
    if (typeof v === 'string') out[k] = v.trim() || undefined
  }
  if (typeof valori.nome === 'string') out.nome = valori.nome.trim()
  if (typeof valori.cognome === 'string') out.cognome = valori.cognome.trim()
  if (out.categoria === 'dirigente') for (const k of SOLO_GIOCATORE) out[k] = undefined
  if (out.categoria === 'giocatore' || out.categoria === 'extra') out.ruoloDirigenza = undefined
  if (!out.infortunato) out.rientroInfortunio = undefined
  // chi è esente non ha quota da seguire: via importo e interruttore (i versamenti già fatti restano)
  if (out.quotaEsente) {
    out.quotaImporto = undefined
    out.quotaPagata = undefined
  } else out.quotaEsente = undefined
  return out as T
}
