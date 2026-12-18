/**
 * Statistiche del girone UISP, ricavate dalle classifiche dei comunicati (una per
 * settimana) e dai risultati che ogni comunicato riporta.
 */
import type { RigaClassifica } from './classificaCache'
import type { RisultatoUisp } from './uisp'
import { chiaveSquadra } from './loghi.ts'

export interface Istantanea { comunicato: string; righe: RigaClassifica[]; risultati: RisultatoUisp[]; manuale?: boolean }
export type Esito = 'V' | 'N' | 'P'

/** Storico ordinato dal comunicato più vecchio, uno per data (vince quello letto dal sito). */
export function unisciStorico(...liste: Array<Istantanea[] | Istantanea | undefined>): Istantanea[] {
  const perData = new Map<string, Istantanea>()
  for (const x of liste.flat()) {
    if (!x?.comunicato || !x.righe?.length) continue
    const c = perData.get(x.comunicato)
    if (!c || (c.manuale && !x.manuale)) perData.set(x.comunicato, x)
  }
  return [...perData.values()].sort((a, b) => a.comunicato.localeCompare(b.comunicato))
}

/** Posizione e punti di ogni squadra a ogni comunicato. */
export function andamento(storico: Istantanea[]) {
  return storico.map((s) => ({
    comunicato: s.comunicato,
    squadre: new Map(s.righe.map((r, i) => [r.squadra, { posizione: i + 1, punti: r.punti, giocate: r.giocate }])),
  }))
}

/** Tutti i risultati letti, senza doppioni, dal più vecchio. */
export function tuttiRisultati(storico: Istantanea[]): RisultatoUisp[] {
  const perId = new Map<string, RisultatoUisp>()
  for (const s of storico) for (const r of s.risultati ?? []) perId.set(r.id, r)
  return [...perId.values()].sort((a, b) => (a.data + a.ora).localeCompare(b.data + b.ora))
}

export const puntiEsito = (e: Esito) => (e === 'V' ? 3 : e === 'N' ? 1 : 0)
function esito(fatti: number, subiti: number): Esito { return fatti > subiti ? 'V' : fatti < subiti ? 'P' : 'N' }

export interface Rendimento { partite: number; punti: number; vinte: number; pari: number; perse: number }
export interface Forma {
  /** esiti dal più vecchio al più recente */
  esiti: Esito[]
  casa: Rendimento
  trasferta: Rendimento
}
const vuoto = (): Rendimento => ({ partite: 0, punti: 0, vinte: 0, pari: 0, perse: 0 })
function somma(r: Rendimento, e: Esito) {
  r.partite++
  r.punti += puntiEsito(e)
  if (e === 'V') r.vinte++; else if (e === 'N') r.pari++; else r.perse++
}

/** Esiti e rendimento in casa e in trasferta di ogni squadra, dai risultati letti. */
export function formaSquadre(risultati: RisultatoUisp[]): Map<string, Forma> {
  const out = new Map<string, Forma>()
  const di = (s: string) => {
    let f = out.get(s)
    if (!f) out.set(s, (f = { esiti: [], casa: vuoto(), trasferta: vuoto() }))
    return f
  }
  for (const r of risultati) {
    const casa = esito(r.golCasa, r.golOspite), ospite = esito(r.golOspite, r.golCasa)
    di(r.casa).esiti.push(casa); somma(di(r.casa).casa, casa)
    di(r.ospite).esiti.push(ospite); somma(di(r.ospite).trasferta, ospite)
  }
  return out
}

/** Gli scontri diretti tra due squadre fra i risultati letti. */
export function precedenti(risultati: RisultatoUisp[], a: string, b: string): RisultatoUisp[] {
  return risultati.filter((r) => (r.casa === a && r.ospite === b) || (r.casa === b && r.ospite === a))
}

/**
 * La squadra del girone che corrisponde a un nome scritto a mano (es. «Samone» →
 * «SAMONE U.S.»): stesso nome senza punteggiatura, oppure un nome contenuto
 * nell'altro, purché la corrispondenza sia una sola. Gli alias sono gli altri nomi
 * della stessa squadra (dalla scheda dei loghi).
 */
export function trovaSquadra(squadre: string[], nome: string, alias: string[] = []): string | undefined {
  const chiavi = [nome, ...alias].map(chiaveSquadra).filter((k) => k.length >= 3)
  if (!chiavi.length) return
  const esatta = squadre.find((s) => chiavi.includes(chiaveSquadra(s)))
  if (esatta) return esatta
  const simili = squadre.filter((s) => {
    const k = chiaveSquadra(s)
    return chiavi.some((c) => Math.min(c.length, k.length) >= 4 && (k.includes(c) || c.includes(k)))
  })
  return simili.length === 1 ? simili[0] : undefined
}
