import type {
  Allenamento,
  Appuntamento,
  Articolo,
  Avversario,
  CalciPiazzati,
  Distinta,
  Divisa,
  Documento,
  Giocatore,
  LogoSquadra,
  Movimento,
  Partita,
  Promemoria,
  RegoleDisciplina,
  SpesaCondivisa,
  Torneo,
  VoceMagazzino,
} from './types'
import type { ListaPersonalizzata, RigaLista } from './features/liste/model'
import type { Partecipante, Servizio } from './lib/incassiServizi'
import type { ManutenzionePeriodica } from './lib/manutenzioni'

/**
 * Le raccolte di dati del gestionale. Sul Drive: giocatori, allenamenti,
 * partite, distinte, divise (tute da gara), tornei e i magazzini extra
 * (materiale, manutenzione, borsaMedica) sono un foglio ciascuna dentro la
 * cartella della stagione; conti ("Bilancio") e magazzino (bar) sono un
 * unico foglio nella cartella madre, con una scheda per stagione. Elencarle
 * qui serve per caricarle, copiarle o eliminarle quando si gestiscono le
 * stagioni. Anche speseCondivise (i conti in sospeso con le altre società)
 * e avversari (le schede delle squadre affrontate) stanno fuori dalle
 * stagioni, come i conti. Lo script sul Drive crea il foglio di una collezione nuova al
 * primo salvataggio, quindi aggiungerne una qui è sicuro.
 */
export const CONFERME_COMPLEANNI = 'confermeCompleanni'

export const COLLECTIONS = [
  'giocatori',
  'allenamenti',
  'partite',
  'appuntamenti',
  'promemoria',
  'distinte',
  'calciPiazzati',
  'magazzino',
  'materiale',
  'manutenzione',
  'manutenzioniPeriodiche',
  'borsaMedica',
  'divise',
  'tornei',
  'disciplina',
  'conti',
  'serviziIncasso',
  'partecipantiIncasso',
  'speseCondivise',
  'avversari',
  'loghi',
  'documenti',
  'liste',
  'righeLista',
  CONFERME_COMPLEANNI,
] as const

export type CollectionName = (typeof COLLECTIONS)[number]

export interface CollectionMap {
  allenamenti: Allenamento
  appuntamenti: Appuntamento
  avversari: Avversario
  borsaMedica: VoceMagazzino
  calciPiazzati: CalciPiazzati
  conti: Movimento
  distinte: Distinta
  disciplina: RegoleDisciplina
  divise: Divisa
  documenti: Documento
  giocatori: Giocatore
  liste: ListaPersonalizzata
  loghi: LogoSquadra
  magazzino: Articolo & VoceMagazzino
  manutenzione: VoceMagazzino
  manutenzioniPeriodiche: ManutenzionePeriodica
  materiale: VoceMagazzino
  partecipantiIncasso: Partecipante
  partite: Partita
  promemoria: Promemoria
  righeLista: RigaLista
  serviziIncasso: Servizio
  speseCondivise: SpesaCondivisa
  tornei: Torneo
  confermeCompleanni: { id: string }
}
