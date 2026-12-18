/**
 * Diffide e squalifiche, ricavate dai cartellini segnati nelle partite.
 *
 * Regole (impostabili in Impostazioni → Squalifiche e diffide):
 * - contano solo le partite ufficiali giocate (non le amichevoli né quelle rinviate),
 *   separatamente per competizione (campionato, coppa…);
 * - a `diffidaGialli` ammonizioni il giocatore è diffidato, a `squalificaGialli` è
 *   squalificato per `giornateGialli` partite e il conto dei gialli riparte da zero;
 * - un'espulsione squalifica per le giornate indicate nella partita (predefinite:
 *   `giornateRosso`); il giallo preso nella stessa partita non si somma;
 * - la squalifica si sconta nelle partite ufficiali successive della stessa competizione
 *   (anche quelle decise a tavolino).
 */
import type { Partita, RegoleDisciplina } from '../types'

export type Regole = Omit<RegoleDisciplina, 'id'>
export const REGOLE_BASE: Regole = { diffidaGialli: 2, squalificaGialli: 3, giornateGialli: 1, giornateRosso: 1 }

const intero = (v: unknown, min: number, base: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= 99 ? v : base

/** Le regole salvate per la stagione, completate con quelle predefinite. */
export function regoleDi(items: RegoleDisciplina[]): Regole {
  const r = items[0]
  return {
    diffidaGialli: intero(r?.diffidaGialli, 0, REGOLE_BASE.diffidaGialli),
    squalificaGialli: intero(r?.squalificaGialli, 0, REGOLE_BASE.squalificaGialli),
    giornateGialli: intero(r?.giornateGialli, 0, REGOLE_BASE.giornateGialli),
    giornateRosso: intero(r?.giornateRosso, 0, REGOLE_BASE.giornateRosso),
  }
}

/** Giornate di squalifica per l'espulsione di un giocatore in una partita. */
export function giornateEspulsione(p: Partita, giocatoreId: string, regole: Regole): number {
  return intero(p.giornateSqualifica?.[giocatoreId], 0, regole.giornateRosso)
}

export interface Squalifica {
  motivo: 'rosso' | 'gialli'
  giornate: number
  /** partite ancora da scontare */
  rimanenti: number
  /** la partita in cui è nata */
  partitaId: string
  data: string
  avversario: string
}

export interface StatoDisciplina {
  giocatoreId: string
  /** id del torneo ('' = partite senza competizione) */
  competizione: string
  /** gialli che contano per la prossima squalifica */
  gialli: number
  diffidato: boolean
  /** squalifiche non ancora scontate, in ordine */
  squalifiche: Squalifica[]
  /** totale delle partite ancora da saltare */
  rimanenti: number
}

const ufficiale = (p: Partita) => !p.amichevole && p.giocata !== false
const ordine = (a: Partita, b: Partita) => (a.data + (a.ora ?? '')).localeCompare(b.data + (b.ora ?? '')) || a.id.localeCompare(b.id)

/** Lo stato di ogni giocatore con una diffida o una squalifica ancora da scontare. */
export function calcolaDisciplina(partite: Partita[], regole: Regole): StatoDisciplina[] {
  const stati = new Map<string, StatoDisciplina>()
  const stato = (competizione: string, id: string) => {
    const k = competizione + '|' + id
    let s = stati.get(k)
    if (!s) stati.set(k, (s = { giocatoreId: id, competizione, gialli: 0, diffidato: false, squalifiche: [], rimanenti: 0 }))
    return s
  }
  for (const p of partite.filter(ufficiale).sort(ordine)) {
    const competizione = p.torneoId ?? ''
    // Prima si sconta: chi era squalificato salta questa partita.
    for (const s of stati.values()) {
      if (s.competizione !== competizione) continue
      const attiva = s.squalifiche.find((q) => q.rimanenti > 0)
      if (attiva) attiva.rimanenti--
    }
    const espulsi = new Set(p.espulsi ?? [])
    const nuova = (id: string, motivo: Squalifica['motivo'], giornate: number) => {
      if (giornate > 0) stato(competizione, id).squalifiche.push({ motivo, giornate, rimanenti: giornate, partitaId: p.id, data: p.data, avversario: p.avversario })
    }
    for (const id of espulsi) nuova(id, 'rosso', giornateEspulsione(p, id, regole))
    for (const id of new Set(p.ammoniti ?? [])) {
      if (espulsi.has(id)) continue
      const s = stato(competizione, id)
      s.gialli++
      if (regole.squalificaGialli > 0 && s.gialli >= regole.squalificaGialli) {
        s.gialli = 0
        nuova(id, 'gialli', regole.giornateGialli)
      }
    }
  }
  const out: StatoDisciplina[] = []
  for (const s of stati.values()) {
    s.squalifiche = s.squalifiche.filter((q) => q.rimanenti > 0)
    s.rimanenti = s.squalifiche.reduce((n, q) => n + q.rimanenti, 0)
    s.diffidato = regole.diffidaGialli > 0 && s.gialli >= regole.diffidaGialli
    if (s.rimanenti > 0 || s.diffidato) out.push(s)
  }
  return out.sort((a, b) => b.rimanenti - a.rimanenti || b.gialli - a.gialli)
}

/** I giocatori che non possono giocare la prossima partita (in qualunque competizione). */
export function squalificati(stati: StatoDisciplina[]): Set<string> {
  return new Set(stati.filter((s) => s.rimanenti > 0).map((s) => s.giocatoreId))
}

const giornate = (n: number) => `${n} ${n === 1 ? 'giornata' : 'giornate'}`

/** Testo breve per una riga: «Squalificato · ancora 2 giornate» o «Diffidato · 2 gialli». */
export function descriviStato(s: StatoDisciplina, regole: Regole): { etichetta: string; dettaglio: string } {
  if (s.rimanenti > 0) {
    const q = s.squalifiche[0]
    const data = q.data.split('-').reverse().join('/')
    const perche = q.motivo === 'rosso' ? `espulso contro ${q.avversario} il ${data}` : `somma di ammonizioni (${data}, contro ${q.avversario})`
    return {
      etichetta: `Squalificato · ${s.rimanenti === 1 ? 'salta la prossima' : `ancora ${giornate(s.rimanenti)}`}`,
      dettaglio: perche + (s.diffidato ? ` · anche diffidato (${s.gialli} gialli)` : ''),
    }
  }
  const mancano = regole.squalificaGialli - s.gialli
  return {
    etichetta: `Diffidato · ${s.gialli} ${s.gialli === 1 ? 'giallo' : 'gialli'}`,
    dettaglio: regole.squalificaGialli <= 0 || mancano <= 0
      ? 'ammonizioni oltre la soglia di diffida'
      : mancano === 1 ? 'al prossimo giallo è squalificato' : `squalificato tra ${mancano} gialli`,
  }
}
