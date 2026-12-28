import { CellaQuota } from './CellaQuota'
import { useMemo, useState } from 'react'
import { OspitiAllenamento } from './OspitiAllenamento'
import { CardGiocatore } from './CardGiocatore'
import { ArchivioGiocatori } from './ArchivioGiocatori'
import { AzioneArchiviazione } from './AzioneArchiviazione'
import { haStoricoGiocatore } from '../../lib/archiviazioneRosa'
import { AzioneSoloAllenamento } from './AzioneSoloAllenamento'
import { useFiltro, useFiltriDaLink } from '../../shared/hooks/useFiltro'
import type { MouseEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  App,
  AutoComplete,
  Avatar,
  Button,
  Card,
  Empty,
  Form,
  Grid,
  Input,
  InputNumber,
  Modal,
  Popconfirm,
  Rate,
  Select,
  Space,
  Switch,
  Table,
  Tag,
} from 'antd'
import {
  PlusOutlined,
  ScanOutlined,
  CopyOutlined,
  DeleteOutlined,
  FileExcelOutlined,
  MedicineBoxOutlined,
  SearchOutlined,
  WarningOutlined,
} from '@ant-design/icons'
import { useCollection } from '../../shared/hooks/useCollection'
import { useEliminaUndo } from '../../shared/hooks/useEliminaUndo'
import { useAggancioLista } from '../../shared/hooks/useAggancioLista'
import { useArchivio } from '../../data/ArchivioProvider'
import { CampoEuro } from '../../shared/ui/CampoEuro'
import { PageHeader } from '../../shared/ui/PageHeader'
import { ScansionaDocumento } from './ScansionaDocumento'
import { FiltriDrawer, FiltroCampo } from '../../shared/ui/FiltriDrawer'
import { DataPicker, propsCampoData } from '../../shared/ui/DataPicker'
import { coloreRuolo, ordineRuolo, OPZIONI_RUOLI, RUOLO_BY_CODE, type Area } from '../../ruoli'
import { statoCertificato } from '../../lib/certificato'
import { statoScadenza } from '../../lib/scadenza'
import { riepilogoQuote, statoQuota } from '../../lib/quota'
import { esportaExcel } from '../../lib/excel'
import { idPresentiAllenamento, seduteSvolte } from '../../lib/allenamenti'
import {
  isArchiviato,
  isDirigente,
  isExtra,
  isGiocatore,
  OPZIONI_CATEGORIA,
  OPZIONI_RUOLI_DIRIGENZA,
  ripulisciTesserato,
  LABEL_CATEGORIA,
} from '../../lib/categoria'
import type { Giocatore } from '../../types'
import { formatData, formatEuro, iniziali, plurale } from '../../lib/format'

type Bozza = Pick<
  Giocatore,
  | 'nome'
  | 'cognome'
  | 'categoria'
  | 'ruoloDirigenza'
  | 'ruoloPreferito'
  | 'ruoliAdattati'
  | 'bravura'
  | 'numeroMaglia'
  | 'nascita'
  | 'tessera'
  | 'dataRilascio'
  | 'documento'
  | 'scadenzaDocumento'
  | 'certificatoMedico'
  | 'scadenzaCertificato'
  | 'quotaPagata'
  | 'quotaImporto'
  | 'quotaEsente'
  | 'infortunato'
  | 'rientroInfortunio'
  | 'note'
>

const filtriPanoramica = new Map<string, Record<string, string>>([
  ['cert', { 'rosa.certF': 'critico' }],
  ['cert2', { 'rosa.certF': 'scadenza' }],
  ['quote', { 'rosa.quotaF': 'no' }],
  ['tessere', { 'rosa.tesseraF': 'no' }],
  ['doc', { 'rosa.datiF': 'docScaduti' }],
  ['doc2', { 'rosa.datiF': 'docInScadenza' }],
  ['infortuni', { 'rosa.saluteF': 'infortunati' }],
  ['giocatori', { 'rosa.categoriaF': 'giocatore' }],
])
const prefissiFiltriRosa = ['rosa.']

export function Rosa() {
  const [parametri] = useSearchParams()
  useFiltriDaLink(prefissiFiltriRosa, filtriPanoramica.get(parametri.get('filtro') ?? ''))
  const giocatori = useCollection('giocatori')
  const { items, add, update } = giocatori
  const { items: tutti } = useCollection('giocatori', 'tutti')
  const eliminaConUndo = useEliminaUndo()
  const allenamenti = useCollection('allenamenti')
  const partite = useCollection('partite')
  const distinte = useCollection('distinte')
  const conti = useCollection('conti')
  const navigate = useNavigate()
  const screens = Grid.useBreakpoint()
  // la foto dell'archivio sul Drive, quando c'è, fa da avatar
  const archivio = useArchivio()
  const fotoDi = (g: Giocatore) => archivio.miniatura(archivio.scheda(g.id).foto?.id)
  const isMobile = !screens.sm
  const { message } = App.useApp()
  const { toolbarRef, offsetHeader } = useAggancioLista()
  const [modale, setModale] = useState(false)
  const [scansione, setScansione] = useState(false)
  const [form] = Form.useForm()
  // chi è SOLO dirigente non ha campi da giocatore (ruoli, certificato, quota)
  const categoriaForm = Form.useWatch('categoria', form)
  const campiGiocatore = categoriaForm !== 'dirigente'
  const campiDirigente = categoriaForm === 'dirigente' || categoriaForm === 'entrambi'
  const infortunatoForm = Form.useWatch('infortunato', form)
  const esenteForm = Form.useWatch('quotaEsente', form)
  const [q, setQ] = useFiltro('rosa.q', '')
  const [repartoF, setRepartoF] = useFiltro<Area | undefined>('rosa.repartoF', undefined)
  const [ruoloF, setRuoloF] = useFiltro<string | undefined>('rosa.ruoloF', undefined)
  const [categoriaF, setCategoriaF] = useFiltro<string | undefined>('rosa.categoriaF', undefined)
  const [certF, setCertF] = useFiltro<string | undefined>('rosa.certF', undefined)
  const [quotaF, setQuotaF] = useFiltro<string | undefined>('rosa.quotaF', undefined)
  const [tesseraF, setTesseraF] = useFiltro<string | undefined>('rosa.tesseraF', undefined)
  const [datiF, setDatiF] = useFiltro<string | undefined>('rosa.datiF', undefined)

  const [saluteF, setSaluteF] = useFiltro<string | undefined>('rosa.saluteF', undefined)

  const nFiltri = [repartoF, ruoloF, categoriaF, certF, quotaF, tesseraF, datiF, saluteF].filter(Boolean).length
  function azzeraFiltri() {
    setRepartoF(undefined)
    setRuoloF(undefined)
    setCategoriaF(undefined)
    setCertF(undefined)
    setQuotaF(undefined)
    setTesseraF(undefined)
    setDatiF(undefined)
    setSaluteF(undefined)
  }

  /** Campi anagrafici della distinta ancora vuoti (nascita, documento, tessera…). */
  function datiMancanti(g: Giocatore): string[] {
    return (
      [
        ['nascita', 'data di nascita'],
        ['documento', 'n. documento'],
        ['tessera', 'n. tessera'],
        ['scadenzaDocumento', 'scadenza documento'],
        ['dataRilascio', 'rilascio tessera'],
      ] as const
    )
      .filter(([k]) => !g[k]?.trim())
      .map(([, etichetta]) => etichetta)
  }

  /** Può giocare nel reparto? Conta il ruolo preferito e quelli adattati. */
  function inReparto(g: Giocatore, area: Area): boolean {
    return [g.ruoloPreferito, ...(g.ruoliAdattati ?? [])].some(
      (code) => code && RUOLO_BY_CODE[code]?.area === area,
    )
  }

  const presenze = useMemo(() => {
    const conteggio: Record<string, number> = {}
    // le sedute future (create dal calendario) non contano
    for (const a of seduteSvolte(allenamenti.items)) {
      for (const id of idPresentiAllenamento(a)) {
        conteggio[id] = (conteggio[id] ?? 0) + 1
      }
    }
    return conteggio
  }, [allenamenti.items])

  const puoEliminare = (g: Giocatore) => !haStoricoGiocatore(g, allenamenti.items, partite.items, distinte.items)

  const ordinati = useMemo(
    () =>
      [...items].sort(
        (a, b) =>
          ordineRuolo(a.ruoloPreferito) - ordineRuolo(b.ruoloPreferito) ||
          a.cognome.localeCompare(b.cognome),
      ),
    [items],
  )

  const filtrati = useMemo(
    () =>
      ordinati.filter((g) => {
        const nome = `${g.cognome} ${g.nome}`.toLowerCase()
        if (q && !nome.includes(q.toLowerCase())) return false
        if (repartoF && !inReparto(g, repartoF)) return false
        if (ruoloF && g.ruoloPreferito !== ruoloF && !(g.ruoliAdattati ?? []).includes(ruoloF))
          return false
        if (categoriaF === 'giocatore' && !isGiocatore(g)) return false
        if (categoriaF === 'dirigente' && !isDirigente(g)) return false
        if (categoriaF === 'extra' && !isExtra(g)) return false
        if (certF && (!isGiocatore(g) || statoCertificato(g).stato !== certF)) return false
        if (quotaF && !isGiocatore(g)) return false
        if (quotaF === 'pagata' && (!statoQuota(g).completa || g.quotaEsente)) return false
        if (quotaF === 'no' && statoQuota(g).completa) return false
        if (quotaF === 'esente' && !g.quotaEsente) return false
        if (tesseraF === 'si' && !g.tessera) return false
        if (tesseraF === 'no' && g.tessera) return false
        if (datiF === 'incompleti' && !datiMancanti(g).length) return false
        if (datiF === 'completi' && datiMancanti(g).length) return false
        if (datiF === 'docScaduti' || datiF === 'docInScadenza') {
          const scadenza = statoScadenza(g.scadenzaDocumento)
          if (!scadenza.critico || ((scadenza.giorni ?? 0) < 0) !== (datiF === 'docScaduti')) return false
        }
        if (saluteF === 'infortunati' && (!isGiocatore(g) || !g.infortunato)) return false
        return true
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ordinati, q, repartoF, ruoloF, categoriaF, certF, quotaF, tesseraF, datiF, saluteF],
  )

  // le quote non passano dai Conti: qui si vede la cifra che a fine anno
  // chi le raccoglie registrerà come unica entrata
  const idMovimenti = useMemo(() => new Set(conti.items.map((m) => m.id)), [conti.items])
  const quote = useMemo(() => riepilogoQuote(items, idMovimenti), [items, idMovimenti])
  // Mantieni visibili i versamenti storici senza includerli nelle quote della rosa.
  const quoteArchivio = useMemo(() => riepilogoQuote(
    tutti.filter(g => g.categoria === 'archiviato' && !g.soloAllenamento), idMovimenti,
  ), [tutti, idMovimenti])
  const giaNeiConti = quote.giaNeiConti + quoteArchivio.giaNeiConti

  /**
   * I versamenti di prima del 2026-09-16 avevano il movimento gemello nei Conti:
   * lo toglie e stacca il collegamento, così tutto torna nel raccolto e a fine
   * anno si registra un'unica entrata.
   */
  function riportaNelRaccolto() {
    let n = 0
    for (const g of tutti) {
      const vecchi = (g.versamentiQuota ?? []).filter((v) => v.movimentoId)
      if (!vecchi.length) continue
      for (const v of vecchi) {
        if (idMovimenti.has(v.movimentoId!)) {
          conti.remove(v.movimentoId!)
          n++
        }
      }
      update(g.id, {
        versamentiQuota: (g.versamentiQuota ?? []).map((v) => (v.movimentoId ? { ...v, movimentoId: undefined } : v)),
      })
    }
    message.success(`Quote riportate nel raccolto${n ? `, ${plurale(n, 'movimento tolto', 'movimenti tolti')} dai Conti` : ''}.`)
  }

  async function copiaTotaleQuote() {
    try {
      await navigator.clipboard.writeText(String(quote.raccolto))
      message.success('Totale copiato: incollalo nel movimento dei Conti.')
    } catch {
      message.warning('Non riesco a copiare da solo: segnati la cifra a mano.')
    }
  }

  function apriNuovo() {
    form.resetFields()
    form.setFieldsValue({
      certificatoMedico: false,
      quotaPagata: false,
      ruoliAdattati: [],
      categoria: 'giocatore',
    })
    setModale(true)
  }

  function salva(valori: Bozza) {
    valori = ripulisciTesserato(valori)
    // un omonimo si può avere, ma va segnalato: archivio e albo d'oro
    // riconoscono le persone dal nome (e dalla data di nascita, se c'è)
    const stesso = (g: Giocatore) =>
      `${g.cognome} ${g.nome}`.toLowerCase() === `${valori.cognome} ${valori.nome}`.toLowerCase()
    const omonimo = tutti.find(g => stesso(g) && (!g.nascita || !valori.nascita || g.nascita === valori.nascita)) ?? tutti.find(stesso)
    if (omonimo && isArchiviato(omonimo) && (!omonimo.nascita || !valori.nascita || omonimo.nascita === valori.nascita)) {
      message.warning("Esiste già un giocatore archiviato con questo nome: riattivalo dall’archivio per conservare lo storico.")
      return
    }
    add(valori)
    setModale(false)
    if (omonimo)
      message.warning(
        `C'era già un ${valori.cognome} ${valori.nome} in rosa: segna la data di nascita a entrambi, così l'archivio li distingue.`,
        6,
      )
  }

  // il click su Elimina (e sul suo Popconfirm) non deve aprire la scheda del giocatore
  const stopCell = { onCell: () => ({ onClick: (e: MouseEvent) => e.stopPropagation() }) }

  function azioneSoloAllenamento(g: Giocatore, compatta = false) {
    return <AzioneSoloAllenamento g={g} compatta={compatta} onSposta={() => update(g.id, { soloAllenamento: true })} />
  }

  const columns = [
    {
      title: 'N.',
      key: 'numero',
      width: 56,
      align: 'center' as const,
      sorter: (a: Giocatore, b: Giocatore) => (a.numeroMaglia ?? 999) - (b.numeroMaglia ?? 999),
      render: (_: unknown, g: Giocatore) =>
        g.numeroMaglia != null ? <b style={{ fontVariantNumeric: 'tabular-nums' }}>{g.numeroMaglia}</b> : '—',
    },
    {
      title: 'Giocatore',
      key: 'nome',
      width: 240,
      sorter: (a: Giocatore, b: Giocatore) =>
        `${a.cognome} ${a.nome}`.localeCompare(`${b.cognome} ${b.nome}`),
      defaultSortOrder: 'ascend' as const,
      render: (_: unknown, g: Giocatore) => (
        <span>
          <Avatar
            src={fotoDi(g)}
            size={26}
            style={{ background: 'var(--rosso)', fontSize: 11, marginRight: 8, flex: 'none' }}
          >
            {iniziali(g)}
          </Avatar>
          <span
            className="tronca"
            style={{ maxWidth: 140, fontWeight: 600 }}
            title={`${g.cognome} ${g.nome}`}
          >
            {g.cognome} {g.nome}
          </span>
          {isDirigente(g) && (
            <Tag color="purple" style={{ marginLeft: 8 }}>
              {g.categoria === 'entrambi' ? 'Gioc. + Dir.' : 'Dirigente'}
            </Tag>
          )}
          {isExtra(g) && (
            <Tag color="cyan" style={{ marginLeft: 8 }}>
              Extra
            </Tag>
          )}
          {isGiocatore(g) && g.infortunato && (
            <Tag color="red" icon={<MedicineBoxOutlined />} style={{ marginLeft: 8 }}>
              Infortunato
            </Tag>
          )}
        </span>
      ),
    },
    {
      title: 'Ruolo',
      key: 'ruolo',
      width: 100,
      sorter: (a: Giocatore, b: Giocatore) =>
        (a.ruoloPreferito ?? '').localeCompare(b.ruoloPreferito ?? ''),
      render: (_: unknown, g: Giocatore) => {
        if (g.ruoloPreferito) return <Tag color={coloreRuolo(g.ruoloPreferito)}>{g.ruoloPreferito}</Tag>
        if (!isGiocatore(g) && g.ruoloDirigenza) return <Tag color="purple">{g.ruoloDirigenza}</Tag>
        return '—'
      },
    },
    {
      title: 'Adattato',
      key: 'adattati',
      width: 150,
      render: (_: unknown, g: Giocatore) =>
        g.ruoliAdattati?.length ? (
          <Space size={[4, 4]} wrap>
            {g.ruoliAdattati.map((r) => (
              <Tag key={r} color={coloreRuolo(r)} style={{ opacity: 0.75 }}>
                {r}
              </Tag>
            ))}
          </Space>
        ) : (
          '—'
        ),
    },
    {
      title: 'Pres.',
      key: 'pres',
      align: 'right' as const,
      width: 80,
      sorter: (a: Giocatore, b: Giocatore) => (presenze[a.id] ?? 0) - (presenze[b.id] ?? 0),
      render: (_: unknown, g: Giocatore) => (isGiocatore(g) ? (presenze[g.id] ?? 0) : '—'),
    },
    {
      title: 'Certificato',
      key: 'cert',
      width: 140,
      sorter: (a: Giocatore, b: Giocatore) =>
        (a.scadenzaCertificato ?? '').localeCompare(b.scadenzaCertificato ?? ''),
      render: (_: unknown, g: Giocatore) => {
        if (!isGiocatore(g)) return '—'
        const s = statoCertificato(g)
        return <Tag color={s.color}>{s.label}</Tag>
      },
    },
    {
      title: 'Tessera',
      key: 'tessera',
      width: 130,
      sorter: (a: Giocatore, b: Giocatore) => (a.tessera ?? '').localeCompare(b.tessera ?? ''),
      render: (_: unknown, g: Giocatore) =>
        g.tessera ? (
          <Tag color="default">{g.tessera}</Tag>
        ) : (
          <Tag color="orange" icon={<WarningOutlined />}>
            Mancante
          </Tag>
        ),
    },
    {
      title: 'Scad. documento',
      key: 'documento',
      width: 170,
      sorter: (a: Giocatore, b: Giocatore) =>
        (a.scadenzaDocumento ?? '').localeCompare(b.scadenzaDocumento ?? ''),
      render: (_: unknown, g: Giocatore) => {
        if (!g.scadenzaDocumento) return '—'
        const s = statoScadenza(g.scadenzaDocumento)
        return (
          <Space size={4}>
            <span style={{ color: s.critico ? 'var(--rosso-testo)' : undefined, fontWeight: s.critico ? 600 : undefined }}>
              {formatData(g.scadenzaDocumento, true)}
            </span>
            {s.label && <Tag color={s.color}>{s.label}</Tag>}
          </Space>
        )
      },
    },
    {
      title: 'Quota',
      key: 'quota',
      width: 124,
      // prima lo stato (saldata o no), poi quanto è stato versato
      sorter: (a: Giocatore, b: Giocatore) => {
        const qa = statoQuota(a)
        const qb = statoQuota(b)
        return Number(qa.completa) - Number(qb.completa) || qa.versato - qb.versato
      },
      ...stopCell,
      render: (_: unknown, g: Giocatore) => {
        if (!isGiocatore(g)) return '—'
        return <CellaQuota g={g} onCambia={(patch) => update(g.id, patch)} />
      },
    },
    {
      title: '',
      key: 'azioni',
      width: 126,
      ...stopCell,
      render: (_: unknown, g: Giocatore) => (
        <Space size={0}>
          {azioneSoloAllenamento(g, true)}
          <AzioneArchiviazione g={g} compatta tipo="text" onCambia={patch => update(g.id, patch)} />
          {puoEliminare(g) && <Popconfirm
            title={`Eliminare ${g.nome} ${g.cognome}?`}
            okText="Elimina"
            cancelText="Annulla"
            okButtonProps={{ danger: true }}
            onConfirm={() => eliminaConUndo(giocatori, g, `${g.cognome} ${g.nome} eliminato.`)}
          >
            <Button type="text" danger icon={<DeleteOutlined />} aria-label={`Elimina ${g.nome} ${g.cognome}`} />
          </Popconfirm>}
        </Space>
      ),
    },
  ]

  /** Scarica la lista visibile (con i filtri applicati) in un foglio Excel. */
  function esporta() {
    esportaExcel('rosa.xlsx', [
      {
        nome: 'Rosa',
        righe: filtrati.map((g) => ({
          Cognome: g.cognome,
          Nome: g.nome,
          Categoria: LABEL_CATEGORIA[g.categoria ?? 'giocatore'],
          'Ruolo dirigenza': g.ruoloDirigenza ?? '',
          Ruolo: g.ruoloPreferito ?? '',
          'Ruoli adattati': (g.ruoliAdattati ?? []).join(', '),
          'N. maglia': g.numeroMaglia ?? '',
          Nascita: g.nascita ?? '',
          Tessera: g.tessera ?? '',
          'Rilascio tessera': g.dataRilascio ?? '',
          'N. documento': g.documento ?? '',
          'Scadenza documento': g.scadenzaDocumento ?? '',
          Certificato: isGiocatore(g) ? statoCertificato(g).label : '',
          'Scadenza certificato': g.scadenzaCertificato ?? '',
          Quota: isGiocatore(g) ? statoQuota(g).label : '',
          Infortunato: g.infortunato ? 'Sì' : '',
          'Presenze allenamenti': isGiocatore(g) ? (presenze[g.id] ?? 0) : '',
          Note: g.note ?? '',
        })),
      },
    ])
  }

  return (
    <>
      <PageHeader
        titolo="Rosa"
        sottotitolo={`${plurale(items.length, 'tesserato', 'tesserati')} · tocca un nome per la scheda`}
        azioni={
          items.length > 0 && (
            <Space wrap>
              <Button icon={<ScanOutlined />} onClick={() => setScansione(true)}>
                Scansiona documento
              </Button>
              <Button icon={<FileExcelOutlined />} onClick={esporta}>
                Esporta Excel
              </Button>
              <Button type="primary" icon={<PlusOutlined />} onClick={apriNuovo}>
                Aggiungi giocatore
              </Button>
            </Space>
          )
        }
      />

      <OspitiAllenamento />
      <ArchivioGiocatori />

      {items.length === 0 ? (
        <Empty description="Nessun giocatore in rosa">
          <Space wrap style={{ justifyContent: 'center' }}>
            <Button type="primary" icon={<PlusOutlined />} onClick={apriNuovo}>
              Aggiungi il primo
            </Button>
            <Button icon={<ScanOutlined />} onClick={() => setScansione(true)}>
              Da un documento
            </Button>
          </Space>
        </Empty>
      ) : (
        <>
          {(quote.totali + quote.esenti > 0 || quote.raccolto > 0 || quoteArchivio.raccolto > 0 || giaNeiConti > 0) && (
            <Card size="small" className="quote-riepilogo">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div className="quote-riepilogo-voce" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <span className="quote-riepilogo-etichetta">Raccolto in rosa</span>
                  <b className="quote-riepilogo-num">{formatEuro(quote.raccolto)}</b>
                </div>
                <Button icon={<CopyOutlined />} onClick={copiaTotaleQuote}>Copia totale</Button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 4, marginTop: 14, textAlign: 'center' }}>
                {[
                  ['Saldate', `${quote.saldati}/${quote.totali}`],
                  ['Da pagare', quote.aperte],
                  ['Esenti', quote.esenti],
                ].map(([label, valore]) => (
                  <div key={label} className="quote-riepilogo-voce">
                    <b className={label === 'Da pagare' && valore ? 'quote-riepilogo-num aperto' : 'quote-riepilogo-num'}>{valore}</b>
                    <span style={{ fontSize: 13, color: 'var(--testo-2)' }}>{label}</span>
                  </div>
                ))}
              </div>
              <div className="quote-riepilogo-nota">
                {quote.mancante > 0 && <div>Da incassare sulle quote con importo indicato: {formatEuro(quote.mancante)}</div>}
                {quoteArchivio.raccolto > 0 && <div>Versamenti archiviati esclusi dal totale: {formatEuro(quoteArchivio.raccolto)}</div>}
                {quote.soloInterruttore > 0 && <div>Saldate con il solo interruttore: {quote.soloInterruttore}. Il raccolto somma solo i versamenti registrati.</div>}
                <details>
                  <summary style={{ cursor: 'pointer' }}>Come registrare le quote nei Conti</summary>
                  A fine anno registra una sola entrata per le somme raccolte, inclusi eventuali versamenti archiviati ancora da registrare.
                </details>
                {giaNeiConti > 0 &&
                  ` ${formatEuro(giaNeiConti)} dei versamenti vecchi sono ancora come movimenti nei Conti.`}
                {giaNeiConti > 0 && (
                  <Popconfirm
                    title="Riportare queste quote nel raccolto?"
                    description={`Toglie dai Conti i vecchi movimenti automatici delle quote (${formatEuro(giaNeiConti)}).`}
                    okText="Riporta"
                    cancelText="Annulla"
                    onConfirm={riportaNelRaccolto}
                  >
                    <Button type="link" size="small">
                      Riporta nel raccolto
                    </Button>
                  </Popconfirm>
                )}
              </div>
            </Card>
          )}
          <div className="lista-toolbar" ref={toolbarRef}>
            <Input
              className="lista-cerca"
              allowClear
              autoComplete="off"
              prefix={<SearchOutlined />}
              placeholder="Cerca giocatore"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <FiltriDrawer count={nFiltri} onReset={azzeraFiltri}>
              <FiltroCampo label="Reparto">
                <Select
                  allowClear
                  placeholder="Tutti i reparti"
                  value={repartoF}
                  onChange={setRepartoF}
                  options={[
                    { value: 'Portiere', label: 'Portieri' },
                    { value: 'Difesa', label: 'Difensori' },
                    { value: 'Centrocampo', label: 'Centrocampisti' },
                    { value: 'Attacco', label: 'Attaccanti' },
                  ]}
                  style={{ width: '100%' }}
                />
              </FiltroCampo>
              <FiltroCampo label="Ruolo">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="Tutti i ruoli"
                  value={ruoloF}
                  onChange={setRuoloF}
                  options={OPZIONI_RUOLI}
                  style={{ width: '100%' }}
                />
              </FiltroCampo>
              <FiltroCampo label="Categoria">
                <Select
                  allowClear
                  placeholder="Tutte"
                  value={categoriaF}
                  onChange={setCategoriaF}
                  options={[
                    { value: 'giocatore', label: 'Giocatori' },
                    { value: 'dirigente', label: 'Dirigenti' },
                    { value: 'extra', label: 'Giocatori Extra' },
                  ]}
                  style={{ width: '100%' }}
                />
              </FiltroCampo>
              <FiltroCampo label="Certificato">
                <Select
                  allowClear
                  placeholder="Qualsiasi stato"
                  value={certF}
                  onChange={setCertF}
                  options={[
                    { value: 'valido', label: 'Certificato valido' },
                    { value: 'scadenza', label: 'In scadenza' },
                    { value: 'critico', label: 'Da regolarizzare' },
                  ]}
                  style={{ width: '100%' }}
                />
              </FiltroCampo>
              <FiltroCampo label="Quota">
                <Select
                  allowClear
                  placeholder="Qualsiasi"
                  value={quotaF}
                  onChange={setQuotaF}
                  options={[
                    { value: 'pagata', label: 'Quota pagata' },
                    { value: 'no', label: 'Quota non pagata' },
                    { value: 'esente', label: 'Esenti dalla quota' },
                  ]}
                  style={{ width: '100%' }}
                />
              </FiltroCampo>
              <FiltroCampo label="Tessera">
                <Select
                  allowClear
                  placeholder="Qualsiasi"
                  value={tesseraF}
                  onChange={setTesseraF}
                  options={[
                    { value: 'si', label: 'Con tessera' },
                    { value: 'no', label: 'Senza tessera' },
                  ]}
                  style={{ width: '100%' }}
                />
              </FiltroCampo>
              <FiltroCampo label="Dati anagrafici">
                <Select
                  allowClear
                  placeholder="Qualsiasi"
                  value={datiF}
                  onChange={setDatiF}
                  options={[
                    { value: 'incompleti', label: 'Con dati mancanti' },
                    { value: 'completi', label: 'Dati completi' },
                    { value: 'docScaduti', label: "Documenti d'identità scaduti" },
                    { value: 'docInScadenza', label: "Documenti d'identità in scadenza" },
                  ]}
                  style={{ width: '100%' }}
                />
              </FiltroCampo>
              <FiltroCampo label="Disponibilità">
                <Select
                  allowClear
                  placeholder="Qualsiasi"
                  value={saluteF}
                  onChange={setSaluteF}
                  options={[{ value: 'infortunati', label: 'Infortunati' }]}
                  style={{ width: '100%' }}
                />
              </FiltroCampo>
            </FiltriDrawer>
          </div>
          {isMobile ? (
            <div className="lista-mobile">
              {filtrati.map((g) => <CardGiocatore key={g.id} g={g} foto={fotoDi(g)} presenze={presenze[g.id] ?? 0}
                quota={<CellaQuota g={g} onCambia={(patch) => update(g.id, patch)} />}
                azioneSoloAllenamento={azioneSoloAllenamento(g)}
                azioneArchiviazione={<AzioneArchiviazione g={g} tipo="text" onCambia={patch => update(g.id, patch)} />} elimina={puoEliminare(g) ? () => eliminaConUndo(giocatori, g, `${g.cognome} ${g.nome} eliminato.`) : undefined} />)}
            </div>
          ) : (
            <Table
              rowKey="id"
              dataSource={filtrati}
              columns={columns}
              pagination={false}
              size="middle"
              sticky={{ offsetHeader }}
              scroll={{ x: 'max-content' }}
              onRow={(g) => ({ onClick: () => navigate(`/rosa/${g.id}`), style: { cursor: 'pointer' } })}
            />
          )}
        </>
      )}

      <Modal
        title={categoriaForm === 'dirigente' ? 'Nuovo dirigente' : 'Nuovo giocatore'}
        open={modale}
        onCancel={() => setModale(false)}
        onOk={() => form.submit()}
        okText="Aggiungi"
        cancelText="Annulla"
        maskClosable={false}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={salva} requiredMark={false}>
          <Form.Item label="Nome" name="nome" rules={[{ required: true, whitespace: true, message: 'Inserisci il nome' }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item
            label="Cognome"
            name="cognome"
            rules={[{ required: true, whitespace: true, message: 'Inserisci il cognome' }]}
          >
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item label="Categoria" name="categoria">
            <Select options={OPZIONI_CATEGORIA} />
          </Form.Item>
          {campiDirigente && (
            <Form.Item label="Ruolo in dirigenza (facoltativo)" name="ruoloDirigenza">
              <AutoComplete
                options={OPZIONI_RUOLI_DIRIGENZA}
                placeholder="es. Presidente, Segretario…"
                allowClear
                filterOption={(input, opt) =>
                  String(opt?.value ?? '').toLowerCase().includes(input.toLowerCase())
                }
              />
            </Form.Item>
          )}
          {campiGiocatore && (
            <>
              <Form.Item label="Ruolo preferito" name="ruoloPreferito">
                <Select options={OPZIONI_RUOLI} placeholder="es. DC — Difensore centrale" allowClear showSearch optionFilterProp="label" />
              </Form.Item>
              <Form.Item label="Ruoli adattati" name="ruoliAdattati">
                <Select
                  mode="multiple"
                  options={OPZIONI_RUOLI}
                  placeholder="uno o più ruoli"
                  allowClear
                  showSearch
                  optionFilterProp="label"
                />
              </Form.Item>
              <Form.Item label="Bravura" name="bravura" tooltip="Quanto è forte, da 1 a 5: pesa nel generatore di formazione">
                <Rate />
              </Form.Item>
              <Form.Item
                label="Numero di maglia (facoltativo)"
                name="numeroMaglia"
                tooltip="Precompila la distinta e la grafica della formazione"
              >
                <InputNumber min={1} max={99} style={{ width: '100%' }} placeholder="es. 10" />
              </Form.Item>
            </>
          )}
          <Form.Item label="Data di nascita (gg/mm/aaaa)" name="nascita">
            <Input placeholder="es. 12/03/2001" autoComplete="off" />
          </Form.Item>
          <Form.Item label="N. tessera" name="tessera">
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item label="Data rilascio tessera" name="dataRilascio">
            <Input placeholder="es. 01/09/2026" autoComplete="off" />
          </Form.Item>
          <Form.Item
            label="N. documento d'identità"
            name="documento"
            tooltip="Numero della carta d'identità (o del documento usato in distinta): finisce da solo nella distinta"
          >
            <Input placeholder="es. CA12345AB" autoComplete="off" />
          </Form.Item>
          <Form.Item
            label="Scadenza documento d'identità"
            name="scadenzaDocumento"
            tooltip="Fine validità della carta d'identità (o del documento usato in distinta)"
            {...propsCampoData}
          >
            <DataPicker />
          </Form.Item>
          {campiGiocatore && (
            <>
              <Form.Item label="Certificato medico consegnato" name="certificatoMedico" valuePropName="checked">
                <Switch />
              </Form.Item>
              <Form.Item label="Scadenza certificato" name="scadenzaCertificato" {...propsCampoData}>
                <DataPicker />
              </Form.Item>
              <Form.Item
                label="Esente dalla quota"
                name="quotaEsente"
                valuePropName="checked"
                tooltip="Non deve pagare la quota (es. allenatore che gioca, accordi): non compare fra le quote da incassare"
              >
                <Switch />
              </Form.Item>
              {!esenteForm && (
                <>
                  <Form.Item
                    label="Importo quota (€)"
                    name="quotaImporto"
                    tooltip="Se impostato, lo stato della quota deriva dai versamenti registrati nella scheda"
                  >
                    <CampoEuro placeholder="es. 150" />
                  </Form.Item>
                  <Form.Item label="Quota associativa pagata" name="quotaPagata" valuePropName="checked">
                    <Switch />
                  </Form.Item>
                </>
              )}
              <Form.Item label="Infortunato" name="infortunato" valuePropName="checked">
                <Switch />
              </Form.Item>
              {infortunatoForm && (
                <Form.Item label="Rientro previsto" name="rientroInfortunio" {...propsCampoData}>
                  <DataPicker />
                </Form.Item>
              )}
            </>
          )}
          <Form.Item label="Note" name="note">
            <Input.TextArea rows={3} placeholder="es. taglia maglia, recapiti, incarichi…" autoComplete="off" />
          </Form.Item>
        </Form>
      </Modal>
      <ScansionaDocumento open={scansione} onClose={() => setScansione(false)} />
    </>
  )
}
