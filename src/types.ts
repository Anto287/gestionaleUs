/**
 * Modelli dei dati del gestionale.
 * Ogni raccolta diventerà un foglio/file sul Drive quando sarà collegato.
 */

/** Categoria del tesserato: chi manca del campo (dati esistenti) è giocatore.
 *  'extra' = giocatore una tantum: utile tenerlo in lista, ma non c'è sempre. */
export type CategoriaAttiva = 'giocatore' | 'dirigente' | 'entrambi' | 'extra'
export type Categoria = CategoriaAttiva | 'archiviato'
export interface PeriodoArchiviazione { dal: string; al?: string }

/**
 * Un giocatore della rosa. Presenze (dagli allenamenti) e statistiche
 * (gol, assist, ammonizioni, espulsioni — dalle partite) si calcolano
 * automaticamente, non si salvano sul giocatore.
 */
export interface Giocatore {
  id: string
  nome: string
  cognome: string
  /** Ospite della rosa, disponibile solo per le presenze agli allenamenti. */
  soloAllenamento?: true
  categoria?: Categoria
  /** Categoria archiviato impedisce anche l’accesso tesserato nel backend già distribuito. */
  categoriaPrimaArchivio?: CategoriaAttiva
  /** Intervalli di inattività: il giorno di riattivazione è incluso nella rosa attiva. */
  archiviazioni?: PeriodoArchiviazione[]
  /** incarico in dirigenza, testo libero (es. "Presidente"); solo per dirigenti */
  ruoloDirigenza?: string
  /** codice ruolo stile FIFA (vedi src/ruoli.ts), es. 'DC', 'COC' */
  ruoloPreferito?: string
  /** ruoli in cui è adattabile */
  ruoliAdattati?: string[]
  /** bravura/qualità su scala 1–5 (facoltativa); usata dal generatore di formazione */
  bravura?: number
  /** numero di maglia abituale; precompila distinta e grafica formazione */
  numeroMaglia?: number
  /** dati per la distinta */
  nascita?: string
  tessera?: string
  dataRilascio?: string
  /** numero del documento d'identità (es. carta d'identità), stampato in distinta */
  documento?: string
  /** fine validità del documento d'identità ('YYYY-MM-DD'): il documento vero sta nell'archivio */
  scadenzaDocumento?: string
  /** certificato medico (non riguarda chi è solo dirigente) */
  certificatoMedico?: boolean
  scadenzaCertificato?: string
  /** esente dalla quota (es. allenatore che gioca, accordi): non deve niente, non conta fra le quote da incassare */
  quotaEsente?: boolean
  /** quota associativa pagata: riparte da false a ogni nuova stagione (non riguarda chi è solo dirigente) */
  quotaPagata?: boolean
  /** importo della quota stagionale in euro; se impostato, lo stato quota deriva dai versamenti */
  quotaImporto?: number
  /** versamenti della quota (acconti/saldo): restano qui, non entrano nei Conti */
  versamentiQuota?: VersamentoQuota[]
  /** attualmente infortunato: escluso dal generatore di formazione */
  infortunato?: boolean
  /** data prevista di rientro dall'infortunio (informativa) */
  rientroInfortunio?: string
  /** annotazioni libere (taglia maglia, recapiti, ecc.) */
  note?: string
}

/** Un versamento della quota associativa. */
export interface VersamentoQuota {
  id: string
  data: string
  importo: number
  note?: string
  /** solo nei versamenti vecchi, di quando ognuno creava il movimento gemello nei Conti */
  movimentoId?: string
}

/** Una cosa da fare inserita a mano nel pannello della dashboard. */
export interface Promemoria {
  id: string
  /** cosa c'è da fare, es. "chiudere le buche delle talpe" */
  testo: string
  /** entro quando ('YYYY-MM-DD', facoltativa) */
  entro?: string
  urgente?: boolean
  /** chi se ne sta occupando (facoltativo) */
  assegnatoA?: string
  fatto?: boolean
  /** data di inserimento ('YYYY-MM-DD') */
  creato?: string
}

/** Una partita in programma inserita a mano (calendario e grafiche del mese). */
export interface Appuntamento {
  id: string
  /** data in formato ISO 'YYYY-MM-DD' */
  data: string
  /** orario di inizio, es. "15:30" */
  ora?: string
  avversario: string
  inCasa: boolean
  /** campo/luogo (facoltativo), es. "Comunale di Riolunato" */
  luogo?: string
}

/** Gol o assist attribuiti a un giocatore in una partita. */
export interface EventoGol {
  giocatoreId: string
  quantita: number
}

export interface RinvioPartita {
  dataPrecedente: string
  oraPrecedente?: string
  motivo?: string
  dataRecupero?: string
  oraRecupero?: string
}

/** Il risultato e gli eventi di una partita. Da qui derivano le statistiche. */
/**
 * Regole di diffida e squalifica della stagione (raccolta `disciplina`, un solo
 * record). 0 = regola non applicata.
 */
export interface RegoleDisciplina {
  id: string
  /** gialli che fanno scattare la diffida */
  diffidaGialli: number
  /** gialli che fanno scattare la squalifica (poi il conto riparte da zero) */
  squalificaGialli: number
  /** partite di squalifica per somma di ammonizioni */
  giornateGialli: number
  /** partite di squalifica predefinite per un'espulsione */
  giornateRosso: number
}

export interface Partita {
  id: string
  data: string
  /** orario di inizio, es. "15:30" (facoltativo; usato per calendario e annunci) */
  ora?: string
  avversario: string
  inCasa: boolean
  /** id del torneo/competizione (vedi Torneo); assente = non assegnata */
  torneoId?: string
  /** true = amichevole (non ufficiale); assente = partita ufficiale */
  amichevole?: boolean
  /**
   * true = già giocata (ha un risultato); false = in programma (nessun
   * risultato ancora). Assente vale già giocata, per i dati precedenti.
   */
  giocata?: boolean
  rinvii?: RinvioPartita[]
  /**
   * Risultato deciso dal giudice sportivo: 'vinta' o 'persa' a tavolino.
   * golFatti/golSubiti contengono il punteggio assegnato (di solito 3-0 o 0-3).
   * Assente = risultato del campo.
   */
  tavolino?: 'vinta' | 'persa'
  golFatti: number
  golSubiti: number
  marcatori: EventoGol[]
  assist: EventoGol[]
  /** id tesserati ammoniti (un giallo a testa) */
  ammoniti: string[]
  /** id tesserati espulsi */
  espulsi: string[]
  /**
   * Giornate di squalifica decise per ogni espulso (id tesserato → giornate).
   * Assente = quelle predefinite in Impostazioni → Squalifiche e diffide.
   */
  giornateSqualifica?: Record<string, number>
  /** id giocatori scesi in campo dal 1' (per le presenze partita) */
  titolari?: string[]
  /** id giocatori subentrati dalla panchina */
  subentrati?: string[]
  /**
   * Come si è giocato: modulo, chi occupava ogni posto e i cambi. Quando c'è,
   * titolari e subentrati si ricavano da qui (restano salvati per le statistiche).
   */
  formazione?: FormazionePartita
  note?: string
}

/** Un cambio: chi esce, chi entra e (se lo si sa) al minuto. */
export interface Cambio {
  esce: string
  entra: string
  minuto?: number
}

export interface FormazionePartita {
  /** id del modulo (vedi MODULI in lib/formazione) */
  modulo: string
  /** per ogni posto del modulo l'id del titolare, o null se non segnato */
  posti: (string | null)[]
  cambi: Cambio[]
}

/** Un giocatore di una squadra avversaria, per come l'abbiamo visto giocare. */
export interface GiocatoreAvversario {
  id: string
  nome: string
  numero?: number
  /** codice ruolo stile FIFA, come per i nostri */
  ruolo?: string
  /** posto nel modulo abituale della squadra (indice dello slot) */
  posto?: number
  /** es. mancino, veloce, forte di testa */
  caratteristiche?: string[]
  /** da tenere d'occhio */
  pericoloso?: boolean
  note?: string
}

/**
 * Scheda di una squadra affrontata. Vale per tutte le stagioni (raccolta
 * globale): si aggancia alle partite per nome dell'avversario.
 */
export interface Avversario {
  id: string
  nome: string
  /** modulo abituale (id di MODULI) */
  modulo?: string
  /** come giocano: impostazione, pressing, palle lunghe… */
  stile?: string
  puntiForza?: string
  puntiDeboli?: string
  giocatori: GiocatoreAvversario[]
}

/** Una seduta di allenamento, con le presenze dei giocatori. */
export interface Allenamento {
  id: string
  data: string
  note?: string
  programma?: string
  svolto?: string
  /** id giocatore → presente */
  presenze: Record<string, boolean>
  presenzeOspiti?: Record<string, true>
}

/** Una riga di dati tesserato usata dentro la distinta (Nome, Cognome, ecc.). */
export type RigaConvocato = Record<string, unknown>

/**
 * Un convocato nella distinta: il numero di maglia (amount), gli eventuali
 * ruoli (C/VC/Allen/…) e i dati del tesserato in `raw`.
 */
export interface Convocato {
  id: string
  label: string
  raw: RigaConvocato
  amount: number | null
  [k: string]: unknown
}

/**
 * Una distinta salvata. Si può riprenderla dall'elenco, ricompilarne i campi,
 * modificarli e ristamparla. La testata e i convocati sono l'istantanea usata
 * per il PDF; `data` e `avversario` sono copiati dalla testata per l'elenco.
 */
export interface Distinta {
  id: string
  /** quando è stata salvata l'ultima volta (ISO con ora) */
  creata: string
  /** data della gara (ISO 'YYYY-MM-DD'), copia dalla testata */
  data?: string
  /** avversario, copia dalla testata */
  avversario?: string
  testata: TestataDistinta
  convocati: Convocato[]
}

/**
 * Una tuta/divisa da gara, definita nel Magazzino. I colori finiscono
 * nella testata della distinta quando la si sceglie.
 */
export interface Divisa {
  id: string
  nome: string
  coloreMaglia?: string
  colorePantaloncini?: string
  coloreCalzettoni?: string
  note?: string
}

/**
 * Un torneo/competizione col suo girone (es. Campionato, Coppa), definito
 * nelle Impostazioni. Nella distinta si sceglie da un elenco a tendina.
 */
export interface Torneo {
  id: string
  nome: string
  girone?: string
}

/**
 * I valori di testata da stampare in cima alla distinta. Tutti facoltativi:
 * se restano vuoti, la distinta si stampa con le righe da compilare a mano.
 */
export interface TestataDistinta {
  coloreMaglia?: string
  colorePantaloncini?: string
  coloreCalzettoni?: string
  torneo?: string
  girone?: string
  /** data della gara in formato ISO 'YYYY-MM-DD' */
  dataGara?: string
  /** orario di inizio gara, es. "15:30" */
  oraGara?: string
  /** orario di ritrovo/presentazione o note libere */
  orarioRitrovo?: string
  /** squadra avversaria */
  avversario?: string
  /** campo di gioco */
  campo?: string
  /** addetto al defibrillatore: può essere chiunque, anche fuori dalla rosa */
  defibrillatore?: string
  tesseraDefibrillatore?: string
}

/** Un articolo del magazzino del bar. Possono esserci più articoli con lo stesso nome. */
export interface Articolo {
  id: string
  nome: string
  categoria: string
  quantita: number
  /** data di scadenza (facoltativa); si ordina per questa */
  scadenza?: string
}

/**
 * Una voce di un magazzino generico (bar, materiale allenamento, manutenzione
 * campo, borsa medica). Ogni sezione usa solo i campi che le servono; per
 * questo, oltre al nome, sono tutti facoltativi. `Articolo` ne è un caso.
 */
export interface VoceMagazzino {
  id: string
  nome: string
  categoria?: string
  quantita?: number
  /** sotto questa quantità l'articolo va riordinato (facoltativa) */
  scortaMinima?: number
  /** data di scadenza (per il bar e la borsa medica) */
  scadenza?: string
  note?: string
}

/** Un movimento di cassa: entrata o uscita, saldato o ancora aperto. */
export interface Movimento {
  /** Metadati incorporati: il collegamento resta valido anche cambiando stagione. */
  allegati?: Documento[]
  id: string
  data: string
  descrizione: string
  tipo: 'entrata' | 'uscita'
  importo: number
  /** false = ancora da incassare (entrata) o da pagare (uscita) */
  saldato: boolean
  controparte?: string
  /** categoria di spesa/incasso (es. Quote, Bar, Arbitri…), testo libero */
  categoria?: string
}

/** Un documento della società. Il file vero vive nella cartella Documenti sul Drive. */
export interface Documento {
  id: string
  nome: string
  tipo: string
  dimensione: number
  caricatoIl: string
  /** link al file sul Drive (modalità Drive) */
  url?: string
  /** contenuto del file per download locale (modalità senza Drive) */
  dataUrl?: string
}

/**
 * Una spesa divisa con un'altra società (campo, manutenzione, pulmino…).
 *
 * Si segna quanto è costata in tutto, chi l'ha anticipata e la percentuale a
 * carico nostro: da lì l'app calcola chi deve dare quanto a chi. Finché non è
 * saldata resta un credito (o un debito) verso quella società; al saldo può
 * nascere il movimento gemello nei Conti.
 */
export interface SpesaCondivisa {
  id: string
  /** data della spesa ('YYYY-MM-DD') */
  data: string
  descrizione: string
  /** l'altra società con cui è divisa */
  societa: string
  /** quanto è costata in tutto */
  importo: number
  /** chi ha tirato fuori i soldi: noi o l'altra società */
  anticipataDa: 'noi' | 'loro'
  /** percentuale a carico nostro (0–100); il resto è a carico loro */
  percentuale: number
  categoria?: string
  note?: string
  /** conto chiuso: nessuno deve più niente all'altro */
  saldata?: boolean
  /** quando è stato chiuso il conto ('YYYY-MM-DD') */
  dataSaldo?: string
  /** id del movimento creato nei Conti al saldo, per toglierlo insieme */
  movimentoId?: string
  /** al saldo si è scelto di registrarla nei Conti (il movimento segue il conguaglio) */
  neiConti?: boolean
  /** scontrino o fattura, caricato nella cartella Documenti della stagione */
  scontrino?: Documento
}

/**
 * Calci piazzati: chi batte e chi va dove sulle palle ferme. È una scheda
 * sola per stagione (non un elenco): gli incarichi sono quelli di
 * `src/lib/piazzati.ts`, e per ognuno si tengono gli id dei giocatori in
 * ordine (di scelta, o di posizione nella barriera).
 */
export interface CalciPiazzati {
  id: string
  /** chiave dell'incarico → id dei giocatori, in ordine */
  incarichi: Record<string, string[]>
  /** appunti liberi, stampati in fondo al foglio */
  note?: string
  /** ultima modifica ('YYYY-MM-DD') */
  aggiornato?: string
}

/** Logo condiviso tra tutte le stagioni, con alias per le fonti esterne. */
export interface LogoSquadra {
  id: string
  nome: string
  alias: string[]
  dataUrl: string
  rapporto: number
}
