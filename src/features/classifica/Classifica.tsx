import { ListaSezione } from '../../shared/ui/ListaSezione'
import { useManagement } from '../../management/useManagement'
import { App, Popconfirm } from 'antd'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Alert, Button, Empty, Skeleton, Table, Tabs, Space, Switch, Upload } from 'antd'
import { useSearchParams } from 'react-router-dom'
import { useFiltro } from '../../shared/hooks/useFiltro'
import { useCollection } from '../../shared/hooks/useCollection'
import { logoSquadra } from '../../lib/loghi'
import { PageHeader } from '../../shared/ui/PageHeader'
import { useSeason } from '../../season/SeasonContext'
import { ReloadOutlined, ShareAltOutlined, UploadOutlined } from '@ant-design/icons'
import { oggiIso } from '../../lib/format'
import { EsportaClassifica } from './EsportaClassifica'
import { nostraSquadra } from './esporta'
import type { RisultatoUisp } from '../../lib/uisp'
import { callDrive, getSecret } from '../../core/api/driveStore'
import {
  leggiClassificaCache,
  salvaClassificaCache,
  stessoComunicato,
  richiestaClassifica,
  type RigaClassifica as Riga,
  type DatiClassifica as Risposta,
} from '../../lib/classificaCache'
// Grafici e statistiche si scaricano solo aprendo la scheda.
const StatisticheGirone = lazy(() => import('./StatisticheGirone').then((m) => ({ default: m.StatisticheGirone })))
/** Errore della fonte UISP: porta categoria e girone per il caricamento a mano del PDF. */
class ErroreUisp extends Error {
  fonte?: { categoria: string; girone: string }
  constructor(messaggio: string, fonte?: { categoria: string; girone: string }) { super(messaggio); this.fonte = fonte }
}
const leggiBase64 = (file: File) => new Promise<string>((ok, ko) => {
  const fr = new FileReader()
  fr.onload = () => ok(String(fr.result).split(',')[1] ?? '')
  fr.onerror = () => ko(fr.error)
  fr.readAsDataURL(file)
})
// Letture già condivise col server in questa sessione: niente invii ripetuti ogni 5 minuti.
const condivisi = new Set<string>()
export function Classifica() {
  const { attiva } = useSeason()
  return <ClassificaStagione key={attiva} stagione={attiva} />
}
function ClassificaStagione({ stagione }: { stagione: string }) {
  const { sbloccato, request } = useManagement()
  const { message } = App.useApp()
  const { items: loghi } = useCollection('loghi')
  const [data, setData] = useState<Risposta | undefined>(() => leggiClassificaCache(stagione))
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const [refresh, setRefresh] = useState(0)
  const [dettagli, setDettagli] = useState(() => window.matchMedia('(min-width: 768px)').matches)
  const [searchParams] = useSearchParams()
  const [esporta, setEsporta] = useState(() => searchParams.get('esporta') === '1')
  const [fonteErrore, setFonteErrore] = useState<{ categoria: string; girone: string }>()
  const [caricando, setCaricando] = useState(false)
  const [scheda, setScheda] = useFiltro('classifica.scheda', 'classifica')
  const copia = useRef(data)
  const forza = useRef(false)
  useEffect(() => {
    let active = true, loading = false
    async function carica() {
      if (loading) return
      loading = true
      setBusy(true)
      try {
        const force = forza.current
        forza.current = false
        const secret = getSecret()
        const r = await richiestaClassifica(`${stagione}|${secret}|${force}`, async () => {
          const r = await callDrive({ action: 'standings', season: stagione, secret })
          if (!r.ok) throw new ErroreUisp(r.error || 'Classifica non disponibile', r.tipo === 'uisp' && r.categoria && r.girone ? { categoria: r.categoria, girone: r.girone } : undefined)
          // UISP: il server restituisce già classifica e risultati del comunicato
          // quando un dispositivo li ha letti. Il PDF si apre solo per un comunicato
          // nuovo (una volta a settimana) o con «Rileggi PDF».
          if (r.tipo === 'uisp' && (force || !r.righe?.length)) {
            const cached = copia.current
            if (!force && stessoComunicato(cached, r)) {
              Object.assign(r, { righe: cached!.righe, risultati: cached!.risultati, avvisoRisultati: cached!.avvisoRisultati })
            } else {
              const [file, reader] = await Promise.all([
                callDrive({ action: 'standingsPdf', season: stagione, secret }),
                import('../../lib/uispPdf'),
              ])
              if (!file.ok) throw new Error(file.error || 'Comunicato UISP non disponibile')
              if (file.pdfUrl !== r.pdfUrl) throw new Error('È disponibile un nuovo comunicato. Premi Aggiorna per rileggerlo.')
              Object.assign(r, await reader.leggiPdfUisp(file.dataBase64, r.categoria, r.girone))
            }
            // Condivide la lettura con gli altri dispositivi. Uno script non aggiornato
            // risponde «azione sconosciuta»: la classifica resta valida comunque.
            const chiave = `${stagione}|${r.pdfUrl}|${r.comunicato}|${r.versione ?? ''}`
            if (force || !condivisi.has(chiave)) {
              condivisi.add(chiave)
              void callDrive({
                action: 'standingsSalva', season: stagione, secret, pdfUrl: r.pdfUrl, comunicato: r.comunicato, versione: r.versione,
                righe: r.righe, risultati: r.risultati, avvisoRisultati: r.avvisoRisultati,
              }).catch(() => undefined)
            }
          }
          salvaClassificaCache(stagione, r)
          return r
        })
        if (active) { copia.current = r; setData(r); setError('') }
      } catch (e) {
        if (active) {
          setError((e as Error).message)
          if (e instanceof ErroreUisp && e.fonte) setFonteErrore(e.fonte)
        }
      }
      finally { loading = false; if (active) setBusy(false) }
    }
    void carica()
    const torna = () => { if (document.visibilityState === 'visible') void carica() }
    window.addEventListener('online', torna)
    document.addEventListener('visibilitychange', torna)
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void carica() }, 300000)
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('online', torna); document.removeEventListener('visibilitychange', torna) }
  }, [stagione, refresh])
  const fonteUisp = data?.tipo === 'uisp' && data.categoria && data.girone ? { categoria: data.categoria, girone: data.girone } : fonteErrore
  // Rete di sicurezza se il sito UISP cambia: il PDF del comunicato si carica a mano,
  // si legge qui e si condivide con gli altri dispositivi.
  async function caricaPdf(file: File) {
    if (!fonteUisp) return
    setCaricando(true)
    try {
      if (file.size > 10_000_000) throw new Error('PDF troppo grande: massimo 10 MB')
      const firma = new TextDecoder().decode(new Uint8Array(await file.slice(0, 5).arrayBuffer()))
      if (firma !== '%PDF-') throw new Error('Il file scelto non è un PDF')
      const [base64, reader] = await Promise.all([leggiBase64(file), import('../../lib/uispPdf')])
      const letti = await reader.leggiPdfUisp(base64, fonteUisp.categoria, fonteUisp.girone)
      const r: Risposta = { tipo: 'uisp', ...fonteUisp, pdfUrl: '', comunicato: oggiIso(), manuale: true, ...letti }
      copia.current = r
      setData(r)
      setError('')
      salvaClassificaCache(stagione, r)
      const salvata = await callDrive({ action: 'standingsSalva', manuale: true, season: stagione, secret: getSecret(), righe: r.righe, risultati: r.risultati, avvisoRisultati: r.avvisoRisultati }).catch(() => ({ ok: false }))
      if (salvata.ok) message.success('Classifica caricata e condivisa con gli altri dispositivi')
      else message.warning('Classifica caricata su questo dispositivo, ma non è stato possibile condividerla')
    } catch (e) { message.error((e as Error).message) }
    finally { setCaricando(false) }
  }
  const pulsanteCarica = (testo: string) => fonteUisp && <Upload accept="application/pdf,.pdf" showUploadList={false} beforeUpload={(f) => { void caricaPdf(f); return false }}>
    <Button type="link" size="small" icon={<UploadOutlined aria-hidden />} loading={caricando}>{testo}</Button>
  </Upload>
  const lettura = data?.tipo === 'uisp' ? data.comunicato : data?.aggiornato
  const istante = lettura ? new Date(lettura).getTime() : NaN
  const vecchia = Number.isFinite(istante) && new Date(oggiIso()).getTime() - istante > 14 * 86400000
  return <div className="classifica-page">
    <PageHeader titolo="Classifica" sottotitolo={`Campionato · ${stagione}`} azioni={<Space><Button aria-label="Aggiorna classifica" icon={<ReloadOutlined aria-hidden />} loading={busy} onClick={() => setRefresh((n) => n + 1)}>Aggiorna classifica</Button><Button aria-label="Esporta classifica" icon={<ShareAltOutlined aria-hidden />} type="primary" disabled={!data?.righe?.length} onClick={() => setEsporta((v) => !v)} aria-expanded={esporta}>Esporta classifica</Button></Space>} />
    {error && data && <Alert type="warning" showIcon message="Mostriamo l’ultima copia salvata" description={<>{error}{pulsanteCarica('Carica il PDF del comunicato')}</>} style={{ marginBottom: 16 }} />}
    {!error && data?.avviso && <Alert type="warning" showIcon message="Classifica salvata" description={<>{data.avviso}{pulsanteCarica('Carica il PDF del comunicato')}</>} style={{ marginBottom: 16 }} />}
    {busy && !data ? <Skeleton active /> : error && !data ? <Alert type="error" message="Impossibile caricare la classifica" description={<>{error}{pulsanteCarica('Carica il PDF del comunicato')}</>} /> : data?.tipo === 'widget' ? <Alert type="warning" showIcon message="La fonte di questa stagione usa ancora un widget" description="Per visualizzare la classifica interna con i loghi, configura UISP Modena oppure una fonte API JSON in Impostazioni → Classifica. Un collegamento al widget non fornisce i dati della tabella." />
    : (data?.tipo === 'api' || data?.tipo === 'uisp') ? <>
      {!busy && (!data.righe?.length || !Number.isFinite(istante) || vecchia) &&
        <Alert style={{ marginBottom: 12 }} type="warning" showIcon message={!data.righe?.length
          ? 'Classifica senza squadre' : vecchia ? 'Dati di oltre 14 giorni fa' : 'Data della classifica mancante'}
          description="Verifica la fonte prima di condividere la classifica." />}
      <div className="classifica-fonte">
        <div><span className="classifica-eyebrow">{data.tipo === 'uisp' ? `UISP Modena · Categoria ${data.categoria}, Girone ${data.girone}` : 'Campionato'}</span><p>{data.tipo === 'uisp' ? `${data.manuale ? 'Comunicato caricato a mano il' : 'Comunicato del'} ${data.comunicato?.split('-').reverse().join('/')}` : `Ultima lettura: ${Number.isFinite(istante) ? new Date(istante).toLocaleString('it-IT') : 'data non disponibile'}`}</p></div>
        <span className="classifica-stato" role="status">{busy ? 'Verifica aggiornamenti…' : error || data.avviso ? 'Copia salvata' : data.manuale ? 'PDF caricato a mano' : 'Fonte verificata'}</span>
        {data.tipo === 'uisp' && <div className="classifica-source-note"><span>Aggiornamento settimanale, non in tempo reale.</span> {data.pdfUrl && <a href={data.pdfUrl} target="_blank" rel="noopener noreferrer">Comunicato ufficiale ↗</a>}<Button type="link" size="small" disabled={busy} onClick={() => { forza.current = true; setRefresh((n) => n + 1) }}>Rileggi PDF</Button>{pulsanteCarica('Carica PDF')}</div>}
      </div>
      {sbloccato && !!data.righe?.length && !error && !busy && (
        <Popconfirm title="Pubblicare questa classifica per i tesserati?" okText="Pubblica" onConfirm={async () => {
          try {
            await request("managementTesserati", { operazione: "pubblica", season: stagione, righe: data.righe })
            message.success("Classifica pubblicata")
          } catch { message.error("Pubblicazione non riuscita") }
        }}><Button>Pubblica per i tesserati</Button></Popconfirm>
      )}
      {esporta && <EsportaClassifica key={`${data.pdfUrl}|${data.comunicato}|${data.categoria}|${data.girone}|${data.aggiornato}`} dati={data} stagione={stagione} loghi={loghi} />}
      {(() => {
        const tabella = <>
        <div className="classifica-toolbar"><h2>Classifica del campionato</h2><label><Switch size="small" checked={dettagli} onChange={setDettagli} /> Tutte le statistiche</label></div>
        <ListaSezione nome="Squadre" totale={data.righe?.length ?? 0}><Table<Riga> className={dettagli ? "classifica-table classifica-table-full" : "classifica-table"} rowClassName={(r) => nostraSquadra(r.squadra) ? "classifica-own" : ""} size="small" rowKey="squadra" dataSource={data.righe} pagination={false} scroll={dettagli ? { x: 720 } : undefined} columns={[
          { title: '#', width: 36, render: (_, _r, i) => i + 1 }, { title: 'Squadra', className: 'classifica-team-cell', dataIndex: 'squadra', render: (nome: string) => { const logo = logoSquadra(loghi, nome); return <span className="classifica-team"><span className="classifica-crest">{logo ? <img src={logo.dataUrl} alt={`Logo ${nome}`} style={{ width: 32, height: 32, objectFit: 'contain' }} /> : <span aria-hidden>{nome.split(/\s+/).slice(0, 2).map((p) => p[0]).join('')}</span>}</span><span>{nome}</span></span> } },
          ...[['punti', 'Pt'], ['giocate', 'G'], ...(dettagli ? [['vinte', 'V'], ['pareggiate', 'N'], ['perse', 'P'], ['golFatti', 'GF'], ['golSubiti', 'GS']] : [])].map(([dataIndex, title]) => ({ title, dataIndex, width: 46, className: dataIndex === 'punti' ? 'classifica-punti' : 'classifica-numero', render: (v: number | undefined) => v ?? '—' })),
        ]} /></ListaSezione>
        {data.tipo === 'uisp' && <>
          <div className="classifica-toolbar classifica-results-title"><h2>Risultati del girone</h2><span>{data.manuale ? 'Dal PDF caricato il' : 'Dal comunicato del'} {data.comunicato?.split('-').reverse().join('/')}</span></div>
          {data.avvisoRisultati && <Alert type="warning" showIcon message={data.avvisoRisultati} style={{ marginBottom: 12 }} />}
          <ListaSezione nome="Partite del girone" totale={data.risultati?.length ?? 0}><div className="classifica-mobile-results">{data.risultati?.length ? data.risultati.map((r) => <article key={r.id}><small>{r.data.split('-').reverse().join('/')} · {r.giornata}</small><div><span>{r.casa}</span><strong>{r.golCasa} – {r.golOspite}</strong><span>{r.ospite}</span></div></article>) : <p>Nessun risultato pubblicato in questo comunicato.</p>}</div>
          <Table<RisultatoUisp> className="classifica-desktop-results" size="small" rowKey="id" pagination={false} scroll={{ x: 600 }} dataSource={data.risultati} locale={{ emptyText: 'Nessun risultato del girone pubblicato in questo comunicato.' }} columns={[
            { title: 'Data', dataIndex: 'data', render: (s: string) => s.split('-').reverse().join('/') },
            { title: 'Giornata', dataIndex: 'giornata' }, { title: 'Casa', dataIndex: 'casa' },
            { title: 'Risultato', render: (_, r) => <strong>{r.golCasa} – {r.golOspite}</strong> }, { title: 'Trasferta', dataIndex: 'ospite' },
          ]} /></ListaSezione>
        </>}
        </>
        if (data.tipo !== 'uisp') return tabella
        return <Tabs className="classifica-schede" activeKey={scheda} onChange={setScheda} items={[
          { key: 'classifica', label: 'Classifica e risultati', children: tabella },
          { key: 'statistiche', label: 'Statistiche del girone', children: <Suspense fallback={<Skeleton active />}><StatisticheGirone dati={data} stagione={stagione} loghi={loghi} /></Suspense> },
        ]} />
      })()}
    </> : <Empty description="Fonte non configurata per questa stagione. Un amministratore può aggiungerla in Impostazioni → Classifica." />}
  </div>
}
