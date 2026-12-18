import type { EventoGol, Partita } from '../types'

/** In campo dal 1' vanno al massimo 11 giocatori. */
export const MAX_TITOLARI = 11

/** Formato accettato per l'ora della partita, es. "15:30". */
export const REGEX_ORA = /^([01]?\d|2[0-3]):[0-5]\d$/

export function inAttesaDiRecupero(p: Partita): boolean {
  const ultimo = p.rinvii?.at(-1)
  return p.giocata === false && !!ultimo && !ultimo.dataRecupero
}

export function chiaveGara(data: string, avversario: string): string {
  return `${data}|${avversario.trim().toLowerCase().replace(/\s+/g, ' ')}`
}

/** Include le date annullate per riconoscere gli appuntamenti duplicati. */
export function chiaviGare(partite: Partita[]): Set<string> {
  return new Set(partite.flatMap((p) => [
    chiaveGara(p.data, p.avversario),
    ...(p.rinvii ?? []).map((r) => chiaveGara(r.dataPrecedente, p.avversario)),
  ]))
}

/** Somma dei gol (o assist) attribuiti nei singoli eventi. */
export function sommaEventi(eventi?: EventoGol[]): number {
  return (eventi ?? []).reduce((tot, e) => tot + e.quantita, 0)
}

/**
 * Controlli di coerenza su una partita. La UI impedisce di inserire dati
 * incoerenti nuovi; qui si segnalano quelli già presenti (dati vecchi), così
 * si possono sistemare. `nome` traduce l'id giocatore nel nome da mostrare.
 */
export function problemiPartita(p: Partita, nome: (id: string) => string): string[] {
  const out: string[] = []
  const giocata = p.giocata !== false
  // a tavolino i gol del campo possono superare il punteggio assegnato
  const tavolino = giocata && !!p.tavolino
  const golMarcatori = sommaEventi(p.marcatori)
  const golAssist = sommaEventi(p.assist)
  const titolari = p.titolari ?? []
  const subentrati = p.subentrati ?? []

  if (giocata && !tavolino && golMarcatori > p.golFatti)
    out.push(`I marcatori sommano ${golMarcatori} gol, ma la squadra ne ha fatti ${p.golFatti}.`)
  if (giocata && !tavolino && golAssist > p.golFatti)
    out.push(`Gli assist sommano ${golAssist}, ma i gol fatti sono ${p.golFatti}.`)
  if (
    !giocata &&
    (golMarcatori || golAssist || (p.ammoniti ?? []).length || (p.espulsi ?? []).length)
  )
    out.push('La partita è in programma ma ha già eventi segnati: imposta il risultato o toglili.')

  if (p.tavolino === 'vinta' && giocata && p.golFatti <= p.golSubiti)
    out.push('È segnata come vittoria a tavolino ma i gol fatti non superano quelli subiti.')
  if (p.tavolino === 'persa' && giocata && p.golFatti >= p.golSubiti)
    out.push('È segnata come sconfitta a tavolino ma i gol fatti non sono meno di quelli subiti.')

  if (titolari.length > MAX_TITOLARI)
    out.push(`Ci sono ${titolari.length} titolari: in campo dal 1' vanno al massimo ${MAX_TITOLARI}.`)
  for (const id of subentrati) {
    if (titolari.includes(id)) out.push(`${nome(id)} è segnato sia titolare che subentrato.`)
  }

  // Gol e assist richiedono un ingresso in campo. I cartellini valgono anche in panchina.
  const inCampo = new Set([...titolari, ...subentrati])
  if (inCampo.size > 0) {
    const controlla = (ids: string[], cosa: string) => {
      for (const id of ids)
        if (!inCampo.has(id)) out.push(`${nome(id)} è tra ${cosa} ma non risulta in campo.`)
    }
    controlla((p.marcatori ?? []).map((m) => m.giocatoreId), 'i marcatori')
    controlla((p.assist ?? []).map((m) => m.giocatoreId), 'gli assist')
  }
  return out
}

/** Come si è deciso il risultato: sul campo o dal giudice sportivo. */
export type SceltaRisultato = 'campo' | 'vinta' | 'persa'

/** Punteggio di una gara assegnata a tavolino (3-0 o 0-3). */
export const GOL_TAVOLINO = 3

export function sceltaRisultato(p: Pick<Partita, 'tavolino'>): SceltaRisultato {
  return p.tavolino === 'vinta' || p.tavolino === 'persa' ? p.tavolino : 'campo'
}

/** Risultato da salvare a partire dai campi del modulo. */
export function datiRisultato(
  v: { tavolino?: SceltaRisultato; golFatti?: number; golSubiti?: number },
  giocata: boolean,
): Pick<Partita, 'golFatti' | 'golSubiti' | 'tavolino'> {
  if (!giocata) return { golFatti: 0, golSubiti: 0, tavolino: undefined }
  return {
    golFatti: v.golFatti ?? 0,
    golSubiti: v.golSubiti ?? 0,
    tavolino: v.tavolino === 'vinta' || v.tavolino === 'persa' ? v.tavolino : undefined,
  }
}

/** Testo da affiancare al risultato, es. "Vittoria a tavolino"; vuoto se deciso sul campo. */
export function etichettaTavolino(p: Pick<Partita, 'tavolino' | 'giocata'>): string {
  if (p.giocata === false || !p.tavolino) return ''
  return p.tavolino === 'vinta' ? 'Vittoria a tavolino' : 'Sconfitta a tavolino'
}
