import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Alert, Empty, Progress, Segmented, Select, Table, Tag, Typography } from 'antd'
import { AimOutlined, FieldNumberOutlined, LineChartOutlined, RiseOutlined } from '@ant-design/icons'
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { callDrive, getSecret } from '../../core/api/driveStore'
import { useCollection } from '../../shared/hooks/useCollection'
import { GraficoInterattivo, InterazioneGrafico } from '../../shared/ui/GraficoInterattivo'
import { StatCard } from '../../shared/ui/StatCard'
import { COLORI, SERIE } from '../../lib/chart'
import { chiaveGara, chiaviGare, inAttesaDiRecupero } from '../../lib/partita'
import { formatData, oggiIso } from '../../lib/format'
import { logoSquadra } from '../../lib/loghi'
import type { DatiClassifica, RigaClassifica } from '../../lib/classificaCache'
import type { LogoSquadra } from '../../types'
import {
  andamento, formaSquadre, precedenti, puntiEsito, trovaSquadra, tuttiRisultati, unisciStorico,
  type Esito, type Forma, type Istantanea, type Rendimento,
} from '../../lib/girone'
import { nostraSquadra } from './esporta'

const { Text } = Typography
const breve = (iso: string) => iso.split('-').reverse().slice(0, 2).join('/')
const media = (r: Rendimento) => (r.partite ? (r.punti / r.partite).toLocaleString('it-IT', { maximumFractionDigits: 2 }) : '—')

// Lo storico di ogni girone si scarica una volta per sessione; il recupero dei
// comunicati mancanti parte da un solo punto anche con più pagine aperte.
const inMemoria = new Map<string, Istantanea[]>()
const recuperi = new Map<string, Promise<void>>()
type Avanzamento = { fatti: number; totale: number }
const progressi = new Map<string, Avanzamento>()
// Chi mostra lo storico si aggiorna a ogni comunicato recuperato, anche se il
// recupero l'ha avviato un'altra istanza della pagina.
const ascoltatori = new Set<() => void>()
const notifica = () => ascoltatori.forEach((f) => f())

function useStorico(stagione: string, dati: DatiClassifica) {
  const chiave = `${stagione}|${dati.categoria}|${dati.girone}`
  const [storico, setStorico] = useState<Istantanea[]>(() => inMemoria.get(chiave) ?? [])
  const [avanzamento, setAvanzamento] = useState<Avanzamento>()
  const [avviso, setAvviso] = useState('')
  const [caricato, setCaricato] = useState(inMemoria.has(chiave))
  useEffect(() => {
    const aggiorna = () => { setStorico(inMemoria.get(chiave) ?? []); setAvanzamento(progressi.get(chiave)) }
    ascoltatori.add(aggiorna)
    aggiorna()
    return () => { ascoltatori.delete(aggiorna) }
  }, [chiave])
  useEffect(() => {
    let attivo = true
    const aggiungi = (x: Istantanea) => {
      inMemoria.set(chiave, unisciStorico(inMemoria.get(chiave) ?? [], x))
      notifica()
    }
    async function carica() {
      const secret = getSecret()
      const r = await callDrive({ action: 'standingsStorico', season: stagione, secret })
      if (!r.ok) throw new Error(r.error || 'Storico non disponibile')
      inMemoria.set(chiave, unisciStorico(inMemoria.get(chiave) ?? [], r.storico ?? []))
      notifica()
      if (attivo) { setCaricato(true); setAvviso(r.avviso || '') }
      const mancanti: string[] = r.mancanti ?? []
      if (!mancanti.length || recuperi.has(chiave)) return recuperi.get(chiave)
      // I comunicati già usciti si leggono uno alla volta e si condividono subito:
      // se la pagina si chiude a metà, si riparte da quelli che mancano ancora.
      const recupero = (async () => {
        const reader = await import('../../lib/uispPdf')
        let fatti = 0
        for (const comunicato of mancanti) {
          progressi.set(chiave, { fatti, totale: mancanti.length })
          notifica()
          try {
            const file = await callDrive({ action: 'standingsPdf', season: stagione, secret, comunicato })
            if (!file.ok) throw new Error(file.error)
            let letti
            try { letti = await reader.leggiPdfUisp(file.dataBase64, dati.categoria!, dati.girone!) }
            catch (e) {
              // un comunicato senza il nostro girone (es. solo coppe) non si chiede più
              if (/non contiene una classifica leggibile/.test((e as Error).message))
                await callDrive({ action: 'standingsStoricoSalva', season: stagione, secret, comunicato, vuoto: true })
              continue
            }
            await callDrive({ action: 'standingsStoricoSalva', season: stagione, secret, comunicato, righe: letti.righe, risultati: letti.risultati })
            aggiungi({ comunicato, righe: letti.righe, risultati: letti.risultati })
          } catch { /* si riprova alla prossima apertura */ }
          finally { fatti++ }
        }
      })().finally(() => { recuperi.delete(chiave); progressi.delete(chiave); notifica() })
      recuperi.set(chiave, recupero)
      return recupero
    }
    carica().catch((e: Error) => { if (attivo) { setAvviso(e.message); setCaricato(true) } })
    return () => { attivo = false }
  }, [chiave, stagione, dati.categoria, dati.girone])
  // il comunicato mostrato in pagina fa sempre parte dello storico
  const attuale: Istantanea | undefined = dati.comunicato && dati.righe?.length
    ? { comunicato: dati.comunicato, righe: dati.righe, risultati: dati.risultati ?? [], manuale: dati.manuale }
    : undefined
  return { storico: useMemo(() => unisciStorico(storico, attuale), [storico, attuale?.comunicato, attuale?.righe]), avanzamento, avviso, caricato } // eslint-disable-line react-hooks/exhaustive-deps
}

function Pallini({ esiti, max = 5 }: { esiti: Esito[]; max?: number }) {
  const ultimi = esiti.slice(-max)
  if (!ultimi.length) return <Text type="secondary">—</Text>
  const nome = { V: 'vittoria', N: 'pareggio', P: 'sconfitta' }
  return (
    <span className="girone-forma" aria-label={`Ultime ${ultimi.length}: ${ultimi.map((e) => nome[e]).join(', ')}, la più recente per ultima`}>
      {ultimi.map((e, i) => <span key={i} className={`girone-esito girone-esito-${e}`} aria-hidden>{e}</span>)}
    </span>
  )
}

const record = (r: Rendimento) => r.partite ? `${r.vinte}V ${r.pari}N ${r.perse}P · ${r.punti} pt` : '—'

export function StatisticheGirone({ dati, stagione, loghi }: { dati: DatiClassifica; stagione: string; loghi: LogoSquadra[] }) {
  const { storico, avanzamento, avviso, caricato } = useStorico(stagione, dati)
  const partite = useCollection('partite')
  const appuntamenti = useCollection('appuntamenti')
  const righe = useMemo(() => dati.righe ?? [], [dati.righe])
  const squadre = righe.map((r) => r.squadra)
  const nostra = squadre.find((nome) => nostraSquadra(nome))
  const [misura, setMisura] = useState<'posizione' | 'punti'>('posizione')
  const [confronto, setConfronto] = useState<string[]>()

  const risultati = useMemo(() => tuttiRisultati(storico), [storico])
  const forma = useMemo(() => formaSquadre(risultati), [risultati])
  const serie = useMemo(() => andamento(storico), [storico])

  // Prossimo avversario in campionato: dalle partite in programma o dal calendario.
  const prossimo = useMemo(() => {
    const oggi = oggiIso()
    const impegni = partite.items
      .filter((p) => p.giocata === false && !p.amichevole && !inAttesaDiRecupero(p) && p.data >= oggi)
      .map((p) => ({ data: p.data, avversario: p.avversario, inCasa: p.inCasa }))
    const gia = chiaviGare(partite.items)
    for (const a of appuntamenti.items)
      if (a.data >= oggi && a.avversario && !gia.has(chiaveGara(a.data, a.avversario))) impegni.push({ data: a.data, avversario: a.avversario, inCasa: a.inCasa })
    for (const imp of impegni.sort((a, b) => a.data.localeCompare(b.data))) {
      const logo = logoSquadra(loghi, imp.avversario)
      const squadra = trovaSquadra(squadre, imp.avversario, logo ? [logo.nome, ...logo.alias] : [])
      if (squadra && squadra !== nostra) return { ...imp, squadra }
    }
  }, [partite.items, appuntamenti.items, loghi, squadre.join('|'), nostra]) // eslint-disable-line react-hooks/exhaustive-deps

  const scelte = confronto ?? [nostra, prossimo?.squadra ?? squadre.find((s) => s !== nostra)].filter((s): s is string => !!s)
  const linee = scelte.slice(0, SERIE.length)

  if (!righe.length) return null
  const riga = (s?: string) => righe.find((r) => r.squadra === s)
  const posizione = (s?: string) => (s ? squadre.indexOf(s) + 1 : 0)
  const noi = riga(nostra)
  const prima = serie.length > 1 ? serie[serie.length - 2].squadre.get(nostra ?? '') : undefined
  const variazione = prima && noi ? prima.posizione - posizione(nostra) : 0
  const formaNostra = nostra ? forma.get(nostra) : undefined
  const ultime = formaNostra?.esiti.slice(-5) ?? []

  const datiGrafico = serie.map((s) => ({
    label: breve(s.comunicato),
    ...Object.fromEntries(linee.map((n) => [n, s.squadre.get(n)?.[misura] ?? null])),
  }))

  return (
    <div className="girone-statistiche">
      {avanzamento && (
        <Alert type="info" showIcon style={{ marginBottom: 16 }}
          message="Recupero dei comunicati già usciti"
          description={<>
            Leggo le classifiche delle settimane passate, una volta sola per tutta la società ({avanzamento.fatti} di {avanzamento.totale}).
            <Progress percent={Math.round((avanzamento.fatti / avanzamento.totale) * 100)} size="small" aria-label="Comunicati recuperati" />
          </>} />
      )}
      {avviso && <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="Storico incompleto" description={avviso} />}

      {noi && (
        <div className="girone-numeri">
          <StatCard icona={<FieldNumberOutlined />} titolo="Posizione" valore={`${posizione(nostra)}°`}
            colore={variazione > 0 ? 'var(--verde)' : variazione < 0 ? 'var(--rosso-testo)' : undefined}
            sotto={prima ? (variazione ? `${variazione > 0 ? '▲ su' : '▼ giù'} di ${Math.abs(variazione)} dal ${breve(serie[serie.length - 2].comunicato)}` : `stabile dal ${breve(serie[serie.length - 2].comunicato)}`) : `su ${righe.length} squadre`} />
          <StatCard icona={<AimOutlined />} titolo="Dalla vetta" valore={noi === righe[0] ? 'In testa' : `−${righe[0].punti - noi.punti} pt`}
            sotto={noi === righe[0] ? `+${noi.punti - (righe[1]?.punti ?? noi.punti)} sulla seconda` : `${righe[0].squadra}, ${righe[0].punti} pt`} />
          <StatCard icona={<RiseOutlined />} titolo="Media punti" valore={noi.giocate ? (noi.punti / noi.giocate).toLocaleString('it-IT', { maximumFractionDigits: 2 }) : '—'}
            sotto={`${noi.punti} punti in ${noi.giocate ?? '—'} partite`} />
          <StatCard icona={<LineChartOutlined />} titolo="Forma" valore={ultime.length ? `${ultime.reduce((n, e) => n + puntiEsito(e), 0)} pt` : '—'}
            sotto={ultime.length ? <>nelle ultime {ultime.length} <Pallini esiti={ultime} /></> : 'nessun risultato letto'} />
        </div>
      )}

      {prossimo && nostra && (
        <section className="girone-sezione" aria-labelledby="girone-prossimo">
          <div className="classifica-toolbar"><h2 id="girone-prossimo">Prossimo avversario</h2><span>{formatData(prossimo.data, true)} · {prossimo.inCasa ? 'in casa' : 'in trasferta'}</span></div>
          <Confronto noi={nostra} loro={prossimo.squadra} inCasa={prossimo.inCasa} posizione={posizione} riga={riga} forma={forma} />
          {(() => {
            const scontri = precedenti(risultati, nostra, prossimo.squadra)
            return <p className="girone-precedenti">
              <Text type="secondary">Precedenti in questa stagione: </Text>
              {scontri.length ? scontri.map((r) => <Tag key={r.id}>{breve(r.data)} {r.casa} {r.golCasa}–{r.golOspite} {r.ospite}</Tag>) : <Text type="secondary">nessuno tra i comunicati letti</Text>}
            </p>
          })()}
        </section>
      )}

      <section className="girone-sezione" aria-labelledby="girone-andamento">
        <div className="classifica-toolbar"><h2 id="girone-andamento">Andamento</h2>
          <Segmented<'posizione' | 'punti'> value={misura} onChange={setMisura} options={[{ value: 'posizione', label: 'Posizione' }, { value: 'punti', label: 'Punti' }]} aria-label="Cosa mostrare nel grafico" />
        </div>
        <Select<string[]> mode="multiple" className="girone-confronto" aria-label="Squadre nel grafico" placeholder="Scegli le squadre da confrontare"
          value={linee} maxCount={SERIE.length} options={squadre.map((s) => ({ value: s, label: s }))}
          onChange={(v) => setConfronto(v)} />
        {serie.length < 2 ? (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={caricato ? 'L’andamento compare quando ci sono almeno due comunicati.' : 'Carico i comunicati…'} />
        ) : linee.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Scegli almeno una squadra." /> : (
          <GraficoInterattivo iniziaDallaFine titolo={misura === 'posizione' ? 'Posizione in classifica' : 'Punti in classifica'}
            descrizione={`${misura === 'posizione' ? 'Posizione' : 'Punti'} a ogni comunicato UISP, dal più vecchio al più recente. ${misura === 'posizione' ? 'Più in alto = più in alto in classifica.' : ''}`}
            riepilogo={`${serie.length} comunicati, dal ${breve(serie[0].comunicato)} al ${breve(serie[serie.length - 1].comunicato)}`}
            legenda={linee.map((n, i) => ({ nome: n, colore: SERIE[i] }))}
            dati={datiGrafico.map((d) => ({ label: d.label, valori: linee.map((n) => ({ nome: n, valore: d[n as keyof typeof d] == null ? '—' : `${d[n as keyof typeof d]}${misura === 'posizione' ? '°' : ' pt'}` })) }))}
            minWidth={Math.max(260, serie.length * 48)}>
            {(seleziona) => (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart onClick={seleziona} data={datiGrafico} margin={{ top: 10, right: 16, bottom: 4, left: 0 }}>
                  <InterazioneGrafico />
                  <CartesianGrid vertical={false} stroke={COLORI.griglia} />
                  <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: COLORI.griglia }} tick={{ fontSize: 11, fill: COLORI.testo }} />
                  <YAxis allowDecimals={false} width={28} tickLine={false} axisLine={false} tick={{ fontSize: 10, fill: COLORI.testo }}
                    reversed={misura === 'posizione'} domain={misura === 'posizione' ? [1, righe.length] : [0, 'auto']} />
                  {linee.map((n, i) => (
                    <Line key={n} isAnimationActive={false} type="linear" dataKey={n} name={n} stroke={SERIE[i]} strokeWidth={n === nostra ? 3 : 2}
                      strokeDasharray={i === 0 ? undefined : ['', '6 4', '2 3', '10 3 2 3'][i]} connectNulls
                      dot={{ r: 4, fill: SERIE[i], stroke: 'var(--bg)', strokeWidth: 2 }} activeDot={{ r: 6 }} />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            )}
          </GraficoInterattivo>
        )}
      </section>

      <section className="girone-sezione" aria-labelledby="girone-forma">
        <div className="classifica-toolbar"><h2 id="girone-forma">Forma e rendimento</h2><span>{risultati.length} partite dai comunicati letti</span></div>
        <Table size="small" rowKey="squadra" pagination={false} scroll={{ x: 560 }} dataSource={righe}
          rowClassName={(r) => nostraSquadra(r.squadra) ? 'classifica-own' : ''}
          locale={{ emptyText: 'Nessun risultato letto' }}
          columns={[
            { title: '#', width: 36, render: (_, _r, i) => i + 1 },
            { title: 'Squadra', dataIndex: 'squadra', className: 'classifica-team-cell' },
            { title: 'Ultime 5', width: 150, render: (_, r) => <Pallini esiti={forma.get(r.squadra)?.esiti ?? []} /> },
            { title: 'In casa', width: 130, render: (_, r) => <span className="girone-record">{record(forma.get(r.squadra)?.casa ?? vuota)}</span> },
            { title: 'In trasferta', width: 130, render: (_, r) => <span className="girone-record">{record(forma.get(r.squadra)?.trasferta ?? vuota)}</span> },
          ]} />
      </section>
    </div>
  )
}

const vuota: Rendimento = { partite: 0, punti: 0, vinte: 0, pari: 0, perse: 0 }

function Confronto({ noi, loro, inCasa, posizione, riga, forma }: {
  noi: string; loro: string; inCasa: boolean
  posizione: (s: string) => number
  riga: (s: string) => RigaClassifica | undefined
  forma: Map<string, Forma>
}) {
  const voci: { nome: string; valore: (s: string, casa: boolean) => ReactNode }[] = [
    { nome: 'Posizione', valore: (s) => `${posizione(s)}°` },
    { nome: 'Punti', valore: (s) => riga(s)?.punti ?? '—' },
    { nome: 'Gol fatti / subiti', valore: (s) => { const r = riga(s); return r ? `${r.golFatti ?? '—'} / ${r.golSubiti ?? '—'}` : '—' } },
    { nome: 'Ultime 5', valore: (s) => <Pallini esiti={forma.get(s)?.esiti ?? []} /> },
    { nome: 'Media punti', valore: (s, casa) => { const f = forma.get(s); return f ? `${media(casa ? f.casa : f.trasferta)} ${casa ? 'in casa' : 'in trasferta'}` : '—' } },
  ]
  return (
    <table className="girone-vs">
      <thead><tr><th scope="col" aria-label="Dato" /><th scope="col">{noi}</th><th scope="col">{loro}</th></tr></thead>
      <tbody>{voci.map((v) => <tr key={v.nome}><th scope="row">{v.nome}</th><td>{v.valore(noi, inCasa)}</td><td>{v.valore(loro, !inCasa)}</td></tr>)}</tbody>
    </table>
  )
}
