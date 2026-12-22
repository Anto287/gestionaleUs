import { useScritture } from './useScritture'
import { SyncQueue } from './SyncQueue'
import { config } from '../config'
import type { CollectionMap, CollectionName } from '../collections'
import { Aggiornamento, DriveSplash } from './SyncStatus'
import { seasonDi, TABELLE, SEASON_GLOBALE, copiaLocale } from './snapshot'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { Alert, Button } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import { SyncGuard } from '../lib/syncGuard'
import { riusaLista } from '../lib/riusaLista'
import { isArchiviato, puoPassareSoloAllenamento } from '../lib/categoria'
import { useSeason } from '../season/SeasonContext'
import { COLLECTIONS, CONFERME_COMPLEANNI } from '../collections'
import * as store from '../core/api/driveStore'
import { preparaCaricamento, preparaScontrino } from '../lib/immagine'
import { useChiudiUndoAlloSmontaggio } from '../shared/hooks/useEliminaUndo'

import { archiviaGiocatore, riattivaGiocatore, haStoricoGiocatore } from '../lib/archiviazioneRosa'
import { oggiIso } from '../lib/format'
import type { Giocatore, Allenamento, Partita, Distinta } from '../types'

export type VistaRosa = 'tesserati' | 'ospiti' | 'storico' | 'tutti' | 'archiviati'

type Store = Record<string, Array<{ id: string }>>

interface DataValue {
  documentiInCaricamento: boolean
  confermaCompleanno: (id: string) => Promise<void>
  attendiConti: () => Promise<void>
  applicaContiConfermati: (items: { id: string }[]) => void

  getItems: <K extends CollectionName>(collection: K, vistaRosa?: VistaRosa) => CollectionMap[K][]
  add: <K extends CollectionName>(collection: K, item: Omit<CollectionMap[K], 'id'>) => string
  update: <K extends CollectionName>(collection: K, id: string, patch: Partial<CollectionMap[K]>) => boolean
  remove: (collection: CollectionName, id: string) => boolean
  restore: <K extends CollectionName>(collection: K, item: CollectionMap[K]) => void
  replaceAll: <K extends CollectionName>(collection: K, items: CollectionMap[K][]) => void
  /** Carica un file nella cartella Documenti della stagione (vedi sotto). */
  uploadDoc: (
    file: File,
    nomeBase?: string,
    profilo?: 'scontrino',
  ) => Promise<store.DocMeta | undefined>
  /** Crea un Documento o Foglio Google nella cartella Documenti. */
  createDoc: (
    nome: string,
    tipo: 'documento' | 'foglio',
  ) => Promise<store.DocMeta>
  /** Rinomina un documento: il registro subito, e anche il file vero sul Drive. */
  renameDoc: (doc: store.DocMeta, nome: string) => void
}

const DataContext = createContext<DataValue | null>(null)
const FeedbackContext = createContext<ReactNode>(null)
export function DataFeedback() { return <>{useContext(FeedbackContext)}</> }
// Solo l’archivio ha bisogno del segnale di refresh: i cambi di stato del Drive
// non devono invalidare tutti i consumatori dei dati nelle pagine.
const SyncVersionContext = createContext(0)
export function useDataSyncVersion(): number {
  return useContext(SyncVersionContext)
}

function leggiBase64(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const reader = new FileReader()
    reader.onload = () => res(String(reader.result).split(',')[1] ?? '')
    reader.onerror = rej
    reader.readAsDataURL(file)
  })
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { attiva } = useSeason()
  const [copia] = useState(() => copiaLocale(attiva))
  const [data, setData] = useState<Store>(copia.data)
  const [stato, setStato] = useState<'loading' | 'ready' | 'error'>(
    'loading',
  )
  const [erroreCaricamento, setErroreCaricamento] = useState('')
  const [lette, setLette] = useState(0)
  const [documentiInCaricamento, setDocumentiInCaricamento] = useState(true)
  const [erroreDocumenti, setErroreDocumenti] = useState('')
  const [aggiornando, setAggiornando] = useState(true)
  const [tentativo, setTentativo] = useState(0)
  const [versioneSync, setVersioneSync] = useState(0)
  const [ultimoAggiornamento, setUltimoAggiornamento] = useState<Date | null>(
    null,
  )
  const [daCache, setDaCache] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const refreshRef = useRef<() => void>(() => {})
  // cambiando stagione il provider si smonta: niente «Annulla» verso quello vecchio
  useChiudiUndoAlloSmontaggio()

  const dataRef = useRef<Store>(copia.data)
  useEffect(() => {
    dataRef.current = data
  }, [data])

  // raccolte toccate qui dentro mentre si rilegge: la risposta del Drive
  // (partita prima della modifica) non deve ributtarci sopra la versione vecchia
  const guard = useRef(new SyncGuard())
  const segnaModifica = useCallback((c: string) => guard.current.changed(c), [])

  // copie locali già salvate, per riscrivere solo quello che cambia
  const salvate = useRef<Store>({ ...copia.data })

  useEffect(() => {
    let annullato = false
    let inCorso = false
    let ultimoAvvio = 0
    let timer: ReturnType<typeof setTimeout>

    async function aggiorna(forza = false) {
      if (annullato || inCorso) return
      if (
        !forza &&
        (document.visibilityState === 'hidden' ||
          Date.now() - ultimoAvvio < 5000)
      )
        return
      clearTimeout(timer)
      if (!config.offline && !navigator.onLine && store.driveAttivo()) {
        setAggiornando(false)
        setErroreCaricamento('Connessione assente')
        setStato((st) => (st === 'ready' ? st : 'error'))
        return
      }
      inCorso = true
      ultimoAvvio = Date.now()
      const snapshot = guard.current.snapshot()
      setAggiornando(true)
      setLette(0)
      setStato((st) => (st === 'error' ? 'loading' : st))
      const posa = (c: string, items: { id: string }[]) => {
        if (!annullato && guard.current.canApply(c, snapshot)) {
          const condivisi = riusaLista(dataRef.current[c], items)
          if (condivisi === dataRef.current[c]) return
          dataRef.current = { ...dataRef.current, [c]: condivisi }
          setData((s) => ({ ...s, [c]: condivisi }))
        }
      }
      try {
        let locale = false
        let tutte: Record<string, unknown[]> | null = null
        try {
          tutte = await store.listAll(
            TABELLE.map((c) => ({
              collection: c,
              season: seasonDi(c, attiva),
            })),
            () => { locale = true },
          )
        } catch {
          /* riprova le singole raccolte, come con lo script precedente */
        }
        if (annullato) return
        const esiti = await Promise.all(
          TABELLE.map(async (c) => {
            try {
              const items =
                tutte?.[c] ??
                (await store.list<{ id: string }>(c, seasonDi(c, attiva)))
              if (!Array.isArray(items)) throw new Error(`Risposta non valida: ${c}`)
              posa(c, items as { id: string }[])
              if (!annullato) setLette((n) => n + 1)
              return null
            } catch (e) {
              return { collection: c, errore: e }
            }
          }),
        )
        if (annullato) return
        const errori = esiti.filter(Boolean)
        setErroreCaricamento(
          errori.length
            ? `Non riesco a leggere ${errori.length} ${errori.length === 1 ? 'tabella' : 'tabelle'} su ${TABELLE.length}. Verifica la connessione e riprova.`
            : '',
        )
        if (!errori.length) {
          setDaCache(locale)
          if (!locale && navigator.onLine) setUltimoAggiornamento(new Date())
        }
        setVersioneSync((v) => v + 1)
        setStato((st) =>
          errori.length > 0 && st !== 'ready'
            ? 'error'
            : 'ready',
        )
      } finally {
        inCorso = false
        if (!annullato) {
          setAggiornando(false)
          // Una sola richiesta alla volta. I tab nascosti non interrogano Drive.
          timer = setTimeout(() => {
            void aggiorna()
          }, 60_000)
        }
      }
    }
    const rientro = () => {
      void aggiorna()
    }
    const connessione = () => {
      setOnline(navigator.onLine)
      if (navigator.onLine) void aggiorna(true)
    }
    refreshRef.current = () => {
      void aggiorna(true)
    }
    void aggiorna(true)
    window.addEventListener('focus', rientro)
    document.addEventListener('visibilitychange', rientro)
    window.addEventListener('online', connessione)
    window.addEventListener('offline', connessione)
    return () => {
      annullato = true
      clearTimeout(timer)
      window.removeEventListener('focus', rientro)
      document.removeEventListener('visibilitychange', rientro)
      window.removeEventListener('online', connessione)
      window.removeEventListener('offline', connessione)
    }
  }, [attiva, tentativo])

  // Solo dopo l'apertura: un catalogo Drive lento o guasto non blocca le tabelle.
  useEffect(() => {
    if (stato !== 'ready') return
    let annullato = false
    const snapshot = guard.current.snapshot()
    setDocumentiInCaricamento(true)
    setErroreDocumenti('')
    if (config.offline && (daCache || !navigator.onLine)) {
      setDocumentiInCaricamento(false)
      return
    }
    void store.list<{ id: string }>('documenti', attiva).then((items) => {
      if (annullato || !guard.current.canApply('documenti', snapshot)) return
      const condivisi = riusaLista(dataRef.current.documenti, items)
      dataRef.current = { ...dataRef.current, documenti: condivisi }
      setData((s) => ({ ...s, documenti: condivisi }))
    }).catch(() => {
      if (!annullato) setErroreDocumenti('Elenco documenti non aggiornato. Le tabelle sono disponibili; premi Aggiorna per riprovare.')
    }).finally(() => {
      if (!annullato) setDocumentiInCaricamento(false)
    })
    return () => { annullato = true }
  }, [stato, attiva, versioneSync, daCache])

  // la copia locale segue quello che si vede: scritta poco dopo ogni
  // cambiamento, così la prossima apertura parte da qui
  useEffect(() => {
    if (stato !== 'ready') return
    const t = setTimeout(() => {
      for (const c of COLLECTIONS) {
        const items = data[c]
        if (items && items !== salvate.current[c]) {
          store.salvaCacheLista(c, seasonDi(c, attiva), items)
          salvate.current[c] = items
        }
      }
    }, 500)
    return () => clearTimeout(t)
  }, [data, stato, attiva])

  const { scrivi, scritture, riprovaScritture, riprovando, fallita, erroreSync, setErroreSync } = useScritture(guard)

  const rosa = data.giocatori as Giocatore[] | undefined
  const visteRosa = useMemo(() => ({
    tesserati: (rosa ?? []).filter((g) => !g.soloAllenamento && !isArchiviato(g)),
    ospiti: (rosa ?? []).filter((g) => g.soloAllenamento && !isArchiviato(g)),
    storico: (rosa ?? []).filter((g) => !g.soloAllenamento),
    tutti: rosa ?? [],
    archiviati: (rosa ?? []).filter(isArchiviato),
  }), [rosa])
  const getItems = useCallback(
    <T,>(c: string, vistaRosa: VistaRosa = 'tesserati'): T[] =>
      (c === 'giocatori' ? visteRosa[vistaRosa] : data[c] ?? []) as T[],
    [data, visteRosa],
  )

  // applica una modifica a una raccolta: allo stato e SUBITO anche a dataRef,
  // così due chiamate di fila nello stesso gestore vedono l'una l'effetto dell'altra
  const cambia = useCallback(
    (c: string, f: (items: Array<{ id: string }>) => Array<{ id: string }>) => {
      dataRef.current = { ...dataRef.current, [c]: f(dataRef.current[c] ?? []) }
      setData((s) => ({ ...s, [c]: f(s[c] ?? []) }))
    },
    [],
  )

  const add = useCallback(
    <T,>(c: string, item: Omit<T, 'id'>): string => {
      const id = crypto.randomUUID()
      const record = { ...item, id } as { id: string }
      segnaModifica(c)
      cambia(c, (items) => [...items, record])
      void scrivi(c, id, (requestId) => store.put(c, seasonDi(c, attiva), record, requestId, null))
      return id
    },
    [attiva, scrivi, segnaModifica, cambia],
  )

  const update = useCallback(
    <T,>(c: string, id: string, patch: Partial<T>) => {
      const precedente = dataRef.current[c]?.find(i => i.id === id) ?? null
      if (!precedente) return false
      if (c === 'giocatori') {
        const g = precedente as Giocatore
        const modifica = patch as Partial<Giocatore>
        if (modifica.categoria === 'archiviato' && !isArchiviato(g)) {
          if (!Array.isArray(modifica.archiviazioni)) return false
          patch = archiviaGiocatore(g, oggiIso()) as Partial<T>
        } else if (isArchiviato(g) && modifica.categoria && modifica.categoria !== 'archiviato') {
          if (!Array.isArray(modifica.archiviazioni)) return false
          patch = riattivaGiocatore(g, oggiIso()) as Partial<T>
        } else if (Array.isArray(modifica.archiviazioni)) return false // conferma ormai obsoleta

      }
      // Ricontrollo il dato corrente prima di scrivere: una tessera potrebbe
      // essere stata aggiunta dopo l'apertura della conferma.
      if (c === 'giocatori' && (patch as Partial<Giocatore>).soloAllenamento === true) {
        const g = precedente as Giocatore
        if (!g.soloAllenamento && (
          !puoPassareSoloAllenamento(g) ||
          !puoPassareSoloAllenamento({ ...g, ...patch as Partial<Giocatore>, soloAllenamento: undefined })
        )) return false
      }
      const applica = (items: Array<{ id: string }>) =>
        items.map((i) => (i.id === id ? { ...i, ...patch } : i))
      segnaModifica(c)
      cambia(c, applica)
      const aggiornato = (dataRef.current[c] ?? []).find((i) => i.id === id)
      if (aggiornato)
        void scrivi(c, id, (requestId) => store.put(c, seasonDi(c, attiva), aggiornato, requestId, precedente))
      return Boolean(aggiornato)
    },
    [attiva, scrivi, segnaModifica, cambia],
  )

  const remove = useCallback(
    (c: string, id: string) => {
      const precedente = dataRef.current[c]?.find(i => i.id === id) ?? null
      if (!precedente) return false
      if (c === 'giocatori' && haStoricoGiocatore(precedente as Giocatore,
        (dataRef.current.allenamenti ?? []) as Allenamento[], (dataRef.current.partite ?? []) as Partita[],
        (dataRef.current.distinte ?? []) as Distinta[])) return false
      segnaModifica(c)
      cambia(c, (items) => items.filter((i) => i.id !== id))
      void scrivi(c, id, (requestId) => store.remove(c, seasonDi(c, attiva), id, requestId, precedente))
      return true
    },
    [attiva, scrivi, segnaModifica, cambia],
  )

  const restore = useCallback(
    (c: string, item: { id: string }) => {
      // il put del Drive fa upsert per id, quindi basta riaggiungerlo com'era
      segnaModifica(c)
      cambia(c, (items) =>
        items.some((i) => i.id === item.id) ? items : [...items, item],
      )
      void scrivi(c, item.id, (requestId) => store.put(c, seasonDi(c, attiva), item, requestId, null))
    },
    [attiva, scrivi, segnaModifica, cambia],
  )

  const replaceAll = useCallback(
    <T extends { id: string }>(c: string, items: T[]) => {
      segnaModifica(c)
      cambia(c, () => items)
      for (const [key, voce] of scritture.current)
        if (voce.c === c) scritture.current.delete(key)
      const records = dataRef.current[c] ?? []
      void scrivi(c, '*', (requestId) =>
        store.replaceAll(c, seasonDi(c, attiva), records, requestId),
      )
    },
    [attiva, scritture, scrivi, segnaModifica, cambia],
  )

  /**
   * Carica un file nella cartella Documenti della stagione.
   *
   * Con `nomeBase` il file prende quel nome (l'estensione la mette l'app) e,
   * se è un'immagine, viene rimpicciolita prima di partire: è il caso degli
   * allegati fotografati col telefono, come gli scontrini delle spese
   * condivise. Senza, il file sale com'è e col suo nome.
   */
  const uploadDoc = useCallback(
    async (
      file: File,
      nomeBase?: string,
      profilo?: 'scontrino',
    ): Promise<store.DocMeta | undefined> => {
      try {
        const pronto = profilo === 'scontrino'
          ? await preparaScontrino(file)
          : nomeBase
          ? await preparaCaricamento(file)
          : {
              dataBase64: await leggiBase64(file),
              tipo: file.type || 'application/octet-stream',
              estensione: '',
            }
        const nome = nomeBase ? nomeBase + pronto.estensione : file.name
        const meta = await store.uploadDoc(
          attiva,
          nome,
          pronto.tipo,
          pronto.dataBase64,
        )
        segnaModifica('documenti')
        cambia('documenti', (items) => [...items, meta])
        return meta
      } catch (e) {
        fallita(e)
        return undefined
      }
    },
    [attiva, fallita, segnaModifica, cambia],
  )

  const createDoc = useCallback(
    async (nome: string, tipo: 'documento' | 'foglio') => {
      const meta = await store.createDoc(attiva, nome, tipo)
      segnaModifica('documenti')
      cambia('documenti', (items) => [...items, meta])
      return meta
    },
    [attiva, segnaModifica, cambia],
  )

  const renameDoc = useCallback(
    (doc: store.DocMeta, nome: string) => {
      update('documenti', doc.id, { nome })
      // il file vero: nel link del Drive c'è l'id del file, più affidabile dell'id del record
      const fileId = doc.url?.match(/\/d\/([\w-]+)/)?.[1] ?? doc.id
      store.renameDoc(fileId, nome).catch(fallita)
    },
    [update, fallita],
  )

  const confermaCompleanno = useCallback(async (id: string) => {
    const record = await store.put(CONFERME_COMPLEANNI, SEASON_GLOBALE, { id })
    segnaModifica(CONFERME_COMPLEANNI)
    cambia(CONFERME_COMPLEANNI, (items) =>
      items.some((item) => item.id === id) ? items : [...items, record],
    )
  }, [cambia, segnaModifica])

  const attendiConti = useCallback(async () => {
    await store.attendiScritture()
    if ([...scritture.current.values()].some((v) => v.c === 'conti')) {
      throw new Error('Ci sono modifiche ai Conti in attesa. Completa il salvataggio e riprova.')
    }
  }, [scritture])

  const applicaContiConfermati = useCallback((items: { id: string }[]) => {
    segnaModifica('conti')
    if ([...scritture.current.values()].some((v) => v.c === 'conti')) return
    cambia('conti', () => items)
  }, [scritture, cambia, segnaModifica])

  const valore = useMemo<DataValue>(
    () => ({
      documentiInCaricamento,
      confermaCompleanno,
      attendiConti,
      applicaContiConfermati,
      getItems,
      add,
      update,
      remove,
      restore,
      replaceAll,
      uploadDoc,
      createDoc,
      renameDoc,
    }),
    [
      documentiInCaricamento,
      confermaCompleanno,
      attendiConti,
      applicaContiConfermati,
      getItems,
      add,
      update,
      remove,
      restore,
      replaceAll,
      uploadDoc,
      createDoc,
      renameDoc,
    ],
  )

  if (stato === 'loading') return <DriveSplash lette={lette} />
  if (stato === 'error')
    return (
      <DriveSplash
        errore={erroreCaricamento}
        onRiprova={() => setTentativo((t) => t + 1)}
      />
    )

  const feedback = (
    <>
        {config.offline && <SyncQueue />}
        {config.offline && (!online || daCache) && <Alert type="warning" showIcon message="Offline · Copia locale. Le modifiche alle righe saranno sincronizzate al ritorno della rete." />}
        {erroreDocumenti && <Alert type="warning" showIcon message={erroreDocumenti} />}
        {erroreSync && (
          <Alert
            type="warning"
            showIcon
            message="Una modifica non è stata salvata sul Drive"
            description={<><p className="errore-dettaglio">{erroreSync}</p><p>{scritture.current.size ? 'Le modifiche locali restano visibili. Riprova il salvataggio prima di chiudere l’app.' : 'Riprova il caricamento dalla sua finestra.'}</p></>}
            closable={!scritture.current.size}
            onClose={() => setErroreSync(null)}
            action={
              scritture.current.size ? (
                <Button
                  size="small"
                  loading={riprovando}
                  disabled={!online}
                  onClick={riprovaScritture}
                >
                  Riprova salvataggio
                </Button>
              ) : undefined
            }
            style={{ marginBottom: 16 }}
          />
        )}
        {erroreCaricamento && !aggiornando && (
          <Alert
            type="warning"
            showIcon
            message="Alcuni dati potrebbero non essere aggiornati: mostro l’ultima copia disponibile."
            action={
              <Button size="small" onClick={() => setTentativo((t) => t + 1)}>
                Riprova
              </Button>
            }
            style={{ marginBottom: 16 }}
          />
        )}
        <div className="sync-status" role="status" aria-live="polite">
          <span>
            {!store.driveAttivo()
              ? 'Modalità locale'
              : !online || daCache
                ? 'Offline'
                : aggiornando
                  ? 'Aggiornamento dal Drive…'
                  : erroreCaricamento
                    ? 'Aggiornamento incompleto'
                    : ultimoAggiornamento
                      ? `Aggiornato alle ${ultimoAggiornamento.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' })}`
                      : 'Dati locali'}
          </span>
          <Button
            size="small"
            icon={<ReloadOutlined />}
            loading={aggiornando}
            disabled={!online}
            onClick={() => refreshRef.current()}
          >
            Aggiorna
          </Button>
        </div>
        <Aggiornamento attivo={aggiornando} />
    </>
  )
  return <DataContext.Provider value={valore}>
    <SyncVersionContext.Provider value={versioneSync}>
      <FeedbackContext.Provider value={feedback}>{children}</FeedbackContext.Provider>
    </SyncVersionContext.Provider>
  </DataContext.Provider>
}

export function useData(): DataValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData deve stare dentro DataProvider')
  return ctx
}
