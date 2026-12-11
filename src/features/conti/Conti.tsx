import { useBilancio } from './useBilancio'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { MouseEvent } from 'react'
import {
  App as AntApp,
  AutoComplete,
  Button,
  Card,
  Checkbox,
  Col,
  Collapse,
  Empty,
  Form,
  Grid,
  Input,
  Modal,
  Popconfirm,
  Row,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Typography,
  Upload,
} from 'antd'
import {
  PlusOutlined,
  DeleteOutlined,
  FallOutlined,
  FileExcelOutlined,
  FilePdfOutlined,
  PaperClipOutlined,
  RiseOutlined,
  SearchOutlined,
  UploadOutlined,
  WalletOutlined,
} from '@ant-design/icons'
import { useCollection } from '../../shared/hooks/useCollection'
import { useEliminaUndo } from '../../shared/hooks/useEliminaUndo'
import { useAggancioLista } from '../../shared/hooks/useAggancioLista'
import { CampoEuro } from '../../shared/ui/CampoEuro'
import { PageHeader } from '../../shared/ui/PageHeader'
import { FiltriDrawer, FiltroCampo } from '../../shared/ui/FiltriDrawer'
import { StatCard } from '../../shared/ui/StatCard'
import { DettaglioMovimenti, type VistaDettaglio } from '../../shared/ui/DettaglioMovimenti'
import { DataPicker, propsCampoData } from '../../shared/ui/DataPicker'
import { formatData, formatEuro, oggiIso, plurale, ripulisciTesti } from '../../lib/format'
import { esportaExcel } from '../../lib/excel'
import { OPZIONI_PERIODO, type PeriodoChart } from '../../lib/periodo'
import type { TipoBilancio } from './BilancioMensile'
import { leggiBilancio } from './importaBilancio'
import type { Documento, Movimento } from '../../types'
import { useData } from '../../data/DataProvider'
import { AllegatiMovimento } from './AllegatiMovimento'
const EsportaConti = lazy(() =>
  import('./EsportaConti').then((m) => ({ default: m.EsportaConti })),
)
const BilancioMensile = lazy(() =>
  import('./BilancioMensile').then((m) => ({
    default: m.BilancioMensile,
  })),
)
const PerCategoria = lazy(() =>
  import('./PerCategoria').then((m) => ({ default: m.PerCategoria })),
)

export function Conti() {
  const conti = useCollection('conti')
  const { uploadDoc } = useData()
  const [allegati, setAllegati] = useState<Documento[]>([])
  const [files, setFiles] = useState<File[]>([])
  const [salvando, setSalvando] = useState(false)
  const salvataggioRef = useRef(false)
  const [esportaPdf, setEsportaPdf] = useState(false)
  const speseCondivise = useCollection('speseCondivise')
  /** Avviso per il Popconfirm se il movimento è il conguaglio di una spesa condivisa. */
  function avvisoSpesa(m: Movimento): string | undefined {
    const s = speseCondivise.items.find((x) => x.movimentoId === m.id)
    return s
      ? `È il conguaglio della spesa «${s.descrizione}» con ${s.societa}: la spesa resta segnata come saldata.`
      : undefined
  }
  const { items, add, update, replace } = conti
  const eliminaConUndo = useEliminaUndo()
  const { modal, message } = AntApp.useApp()
  const screens = Grid.useBreakpoint()
  const { toolbarRef, offsetHeader } = useAggancioLista()
  const isMobile = !screens.sm
  const [limiteMobile, setLimiteMobile] = useState(50)
  const [modale, setModale] = useState(false)
  const [inModifica, setInModifica] = useState<Movimento | null>(null)
  const [dettaglio, setDettaglio] = useState<VistaDettaglio | null>(null)
  const [importando, setImportando] = useState(false)
  // l'import resta nascosto: si sblocca con 5 tocchi rapidi sul titolo
  const [importSbloccato, setImportSbloccato] = useState(false)
  const tocchi = useRef({ n: 0, t: 0 })
  const [form] = Form.useForm()

  function tapTitolo() {
    if (importSbloccato) return
    const ora = Date.now()
    if (ora - tocchi.current.t > 1200) tocchi.current.n = 0
    tocchi.current = { n: tocchi.current.n + 1, t: ora }
    if (tocchi.current.n >= 5) {
      setImportSbloccato(true)
      message.success(
        'Import sbloccato: ora puoi caricare il bilancio da file.',
      )
    }
  }

  const {
    q,
    setQ,
    tipo,
    setTipo,
    stato,
    setStato,
    annoF,
    setAnnoF,
    meseF,
    setMeseF,
    categoriaF,
    setCategoriaF,
    controparteF,
    setControparteF,
    importoF,
    setImportoF,
    importoOp,
    setImportoOp,
    tipoBilancio,
    setTipoBilancio,
    periodoBilancio,
    setPeriodoBilancio,
    tipoCategorie,
    setTipoCategorie,
    periodoCategorie,
    setPeriodoCategorie,
    anni,
    mesi,
    nFiltri,
    azzeraFiltri,
    controparti,
    categorieUsate,
    opzioniCategoria,
    filtriAttivi,
    vistaFiltrata,
    saldo,
    daIncassare,
    daPagare,
    bilancio,
    perCategoria,
    SENZA_CATEGORIA,
  } = useBilancio(items)
  useEffect(() => {
    setLimiteMobile(50)
  }, [
    q,
    tipo,
    stato,
    annoF,
    meseF,
    categoriaF,
    controparteF,
    importoF,
    importoOp,
  ])

  function apriNuovo() {
    setInModifica(null)
    setAllegati([])
    setFiles([])
    form.resetFields()
    form.setFieldsValue({ tipo: 'uscita', data: oggiIso(), saldato: true })
    setModale(true)
  }
  const apriModifica = useCallback((m: Movimento) => {
    setInModifica(m)
    setAllegati(m.allegati ?? [])
    setFiles([])
    form.resetFields() // se no i campi facoltativi del movimento precedente restano nel form
    form.setFieldsValue(m)
    setModale(true)
  }, [form])
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => {
    const id = location.state?.movimentoId
    if (typeof id !== 'string') return
    const movimento = items.find((voce) => voce.id === id)
    if (movimento) apriModifica(movimento)
    else message.warning('Movimento non disponibile.')
    navigate(location.pathname + location.search, { replace: true, state: null })
  }, [location, items, navigate, message, apriModifica])

  async function salva(v: Omit<Movimento, 'id'>) {
    if (salvataggioRef.current) return
    salvataggioRef.current = true
    setSalvando(true)
    try {
      const caricati = [...allegati]
      for (let i = 0; i < files.length; i++) {
        const nome = `Scontrino-${v.data}-${crypto.randomUUID()}`
        const meta = await uploadDoc(files[i], nome, 'scontrino')
        if (!meta) {
          // Conserva i caricamenti riusciti: riprovando non si duplicano.
          setFiles(files.slice(i))
          message.error(
            'Allegato non caricato: il movimento non è stato salvato. Puoi riprovare.',
          )
          return
        }
        caricati.push(meta)
        setAllegati([...caricati])
      }
      const dati = {
        ...ripulisciTesti(v),
        importo: Number(v.importo),
        allegati: caricati,
      }
      if (inModifica) update(inModifica.id, dati)
      else add(dati)
      setFiles([])
      setModale(false)
    } finally {
      salvataggioRef.current = false
      setSalvando(false)
    }
  }

  /** Scarica i movimenti visibili (con i filtri applicati) in un foglio Excel. */
  function esporta() {
    esportaExcel('conti.xlsx', [
      {
        nome: 'Conti',
        righe: [...vistaFiltrata].reverse().map((r) => ({
          Data: r.m.data,
          Descrizione: r.m.descrizione,
          Controparte: r.m.controparte ?? '',
          Categoria: r.m.categoria ?? '',
          Tipo: r.m.tipo,
          'Importo (€)': r.m.importo,
          // con il segno: sommando la colonna viene il saldo
          'Importo con segno (€)':
            r.m.tipo === 'entrata' ? r.m.importo : -r.m.importo,
          Stato: r.m.saldato
            ? 'saldato'
            : r.m.tipo === 'entrata'
              ? 'da incassare'
              : 'da pagare',
          'Totale in cassa (€)': r.cassa,
        })),
      },
    ])
  }

  /** Import da Excel/CSV nel formato del bilancio: SOSTITUISCE tutti i movimenti. */
  async function importaFile(file: File) {
    if (!/\.(xlsx|xls|csv)$/i.test(file.name)) {
      message.error('File non valido: servono Excel (.xlsx, .xls) o CSV.')
      return
    }
    setImportando(true)
    try {
      const movimenti = await leggiBilancio(file)
      if (!movimenti.length) {
        message.error(
          'File non valido: nessun movimento riconosciuto. Servono le colonne Data, Nome transazione, Uscita/Entrata.',
        )
        return
      }
      const entrate = movimenti.filter((m) => m.tipo === 'entrata').length
      modal.confirm({
        title: 'Importare il bilancio?',
        content:
          `In "${file.name}" ho trovato ${plurale(movimenti.length, 'movimento', 'movimenti')} ` +
          `(${entrate} entrate, ${movimenti.length - entrate} uscite). ` +
          (items.length > 0
            ? `L'import sostituisce ${plurale(items.length, 'il movimento', 'i movimenti')} già ${items.length === 1 ? 'presente' : 'presenti'}.`
            : 'Verranno aggiunti ai conti.'),
        okText: items.length > 0 ? 'Sostituisci tutto' : 'Importa',
        okButtonProps: { danger: items.length > 0 },
        cancelText: 'Annulla',
        onOk: () => {
          replace(movimenti.map((m) => ({ ...m, id: crypto.randomUUID() })))
          message.success(
            `${movimenti.length === 1 ? 'Importato' : 'Importati'} ${plurale(movimenti.length, 'movimento', 'movimenti')}.`,
          )
        },
      })
    } catch (e) {
      message.error(
        `Import non riuscito: ${String((e as Error)?.message || e)}`,
      )
    } finally {
      setImportando(false)
    }
  }

  const bottoneImporta = (
    <Upload
      accept=".xlsx,.xls,.csv"
      showUploadList={false}
      beforeUpload={(f) => {
        importaFile(f)
        return false // il file non va caricato da nessuna parte: si legge e basta
      }}
    >
      <Button icon={<UploadOutlined />} loading={importando}>
        Importa
      </Button>
    </Upload>
  )

  const stopCell = {
    onCell: () => ({ onClick: (e: MouseEvent) => e.stopPropagation() }),
  }

  const columns = [
    {
      title: 'Data',
      width: 110,
      sorter: (a: { m: Movimento }, b: { m: Movimento }) =>
        (a.m.data ?? '').localeCompare(b.m.data ?? ''),
      render: (_: unknown, r: { m: Movimento }) => formatData(r.m.data, true),
    },
    {
      title: 'Descrizione',
      width: 380,
      render: (_: unknown, r: { m: Movimento }) => (
        <span>
          <span
            className="tronca"
            style={{ maxWidth: 300 }}
            title={
              r.m.controparte
                ? `${r.m.descrizione} · ${r.m.controparte}`
                : r.m.descrizione
            }
          >
            <b>{r.m.descrizione}</b>
            {!!r.m.allegati?.length && (
              <Tag icon={<PaperClipOutlined />} style={{ marginLeft: 8 }}>
                {r.m.allegati.length}
              </Tag>
            )}
            {r.m.controparte && (
              <Typography.Text type="secondary">
                {' '}
                · {r.m.controparte}
              </Typography.Text>
            )}
          </span>
          {r.m.categoria && (
            <Tag style={{ marginLeft: 8 }} bordered={false}>
              {r.m.categoria}
            </Tag>
          )}
          {!r.m.saldato && (
            <Tag color="warning" style={{ marginLeft: 8 }}>
              {r.m.tipo === 'entrata' ? 'Da incassare' : 'Da pagare'}
            </Tag>
          )}
        </span>
      ),
    },
    {
      title: 'Uscita',
      align: 'right' as const,
      render: (_: unknown, r: { m: Movimento }) =>
        r.m.tipo === 'uscita' ? (
          <span style={{ color: 'var(--rosso-testo)' }}>
            {formatEuro(r.m.importo)}
          </span>
        ) : (
          ''
        ),
    },
    {
      title: 'Entrata',
      align: 'right' as const,
      render: (_: unknown, r: { m: Movimento }) =>
        r.m.tipo === 'entrata' ? (
          <span style={{ color: 'var(--verde)' }}>
            {formatEuro(r.m.importo)}
          </span>
        ) : (
          ''
        ),
    },
    {
      title: 'Totale in cassa',
      align: 'right' as const,
      render: (_: unknown, r: { cassa: number }) => (
        <b style={{ fontVariantNumeric: 'tabular-nums' }}>
          {formatEuro(r.cassa)}
        </b>
      ),
    },
    {
      title: '',
      width: 50,
      ...stopCell,
      render: (_: unknown, r: { m: Movimento }) => (
        <Popconfirm
          title="Eliminare questo movimento?"
          description={avvisoSpesa(r.m)}
          okText="Elimina"
          cancelText="Annulla"
          okButtonProps={{ danger: true }}
          onConfirm={() =>
            eliminaConUndo(conti, r.m, `«${r.m.descrizione}» eliminato.`)
          }
        >
          <Button type="text" danger icon={<DeleteOutlined />} />
        </Popconfirm>
      ),
    },
  ]

  return (
    <>
      <PageHeader
        titolo="Conti"
        sottotitolo="Cassa continua (non divisa per stagione) · tocca una riga per modificarla"
        onTitleClick={tapTitolo}
        azioni={
          <Space wrap>
            <Button onClick={() => navigate('/incassi')}>Incassi per servizio</Button>
            {importSbloccato && bottoneImporta}
            {items.length > 0 && (
              <Button
                icon={<FilePdfOutlined />}
                onClick={() => setEsportaPdf(true)}
              >
                Esporta PDF
              </Button>
            )}
            {items.length > 0 && (
              <Button icon={<FileExcelOutlined />} onClick={esporta}>
                Esporta Excel
              </Button>
            )}
            <Button type="primary" icon={<PlusOutlined />} onClick={apriNuovo}>
              Nuovo movimento
            </Button>
          </Space>
        }
      />

      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={8}>
          <StatCard
            icona={<WalletOutlined />}
            titolo="Totale in cassa"
            valore={formatEuro(saldo)}
            colore={saldo < 0 ? 'var(--rosso-testo)' : undefined}
            onApri={() => setDettaglio('cassa')}
            apriLabel="vedi gli ultimi movimenti"
          />
        </Col>
        <Col xs={12} sm={8}>
          <StatCard
            icona={<RiseOutlined />}
            titolo="Da incassare"
            valore={formatEuro(daIncassare)}
            colore="var(--verde)"
            onApri={() => setDettaglio('daIncassare')}
            apriLabel="vedi da chi dobbiamo ricevere soldi"
          />
        </Col>
        <Col xs={12} sm={8}>
          <StatCard
            icona={<FallOutlined />}
            titolo="Da pagare"
            valore={formatEuro(daPagare)}
            colore={daPagare > 0 ? 'var(--ocra)' : undefined}
            onApri={() => setDettaglio('daPagare')}
            apriLabel="vedi a chi dobbiamo dare soldi"
          />
        </Col>
      </Row>

      {items.length > 0 && (
        <Collapse
          key={isMobile ? 'mobile' : 'desktop'}
          className="conti-analisi"
          defaultActiveKey={isMobile ? [] : ['analisi']}
          items={[
            {
              key: 'analisi',
              label: 'Analisi del bilancio e categorie',
              children: (
                <>
                  {items.length > 0 && (
                    <Card
                      title="Bilancio mensile"
                      style={{ marginBottom: 16 }}
                      extra={
                        <Space wrap>
                          <Select
                            size="small"
                            value={periodoBilancio}
                            onChange={(v) =>
                              setPeriodoBilancio(v as PeriodoChart)
                            }
                            options={OPZIONI_PERIODO}
                            style={{ width: 150 }}
                          />
                          <Segmented
                            size="small"
                            value={tipoBilancio}
                            onChange={(v) => setTipoBilancio(v as TipoBilancio)}
                            options={[
                              { label: 'Entrate/Uscite', value: 'barre' },
                              { label: 'Saldo', value: 'saldo' },
                            ]}
                          />
                        </Space>
                      }
                    >
                      <Suspense
                        fallback={<div role="status">Carico il grafico…</div>}
                      >
                        <BilancioMensile dati={bilancio} tipo={tipoBilancio} />
                      </Suspense>
                    </Card>
                  )}

                  {categorieUsate.length > 0 && (
                    <Card
                      title="Per categoria"
                      style={{ marginBottom: 16 }}
                      extra={
                        <Space wrap>
                          <Select
                            size="small"
                            value={periodoCategorie}
                            onChange={(v) =>
                              setPeriodoCategorie(v as PeriodoChart)
                            }
                            options={OPZIONI_PERIODO}
                            style={{ width: 150 }}
                          />
                          <Segmented
                            size="small"
                            value={tipoCategorie}
                            onChange={(v) =>
                              setTipoCategorie(v as 'uscita' | 'entrata')
                            }
                            options={[
                              { label: 'Uscite', value: 'uscita' },
                              { label: 'Entrate', value: 'entrata' },
                            ]}
                          />
                        </Space>
                      }
                    >
                      {perCategoria.length === 0 ? (
                        <Typography.Text type="secondary">
                          Nessun movimento di questo tipo nel periodo scelto.
                        </Typography.Text>
                      ) : (
                        <Suspense
                          fallback={<div role="status">Carico il grafico…</div>}
                        >
                          <PerCategoria
                            dati={perCategoria}
                            tipo={tipoCategorie}
                          />
                        </Suspense>
                      )}
                    </Card>
                  )}
                </>
              ),
            },
          ]}
        />
      )}

      {items.length === 0 ? (
        <Empty description="Nessun movimento registrato">
          <Space wrap style={{ justifyContent: 'center' }}>
            <Button type="primary" icon={<PlusOutlined />} onClick={apriNuovo}>
              Nuovo movimento
            </Button>
            {importSbloccato && bottoneImporta}
          </Space>
        </Empty>
      ) : (
        <>
          <div className="lista-toolbar" ref={toolbarRef}>
            <Input
              className="lista-cerca"
              allowClear
              autoComplete="off"
              prefix={<SearchOutlined />}
              placeholder="Cerca descrizione o controparte"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <FiltriDrawer count={nFiltri} onReset={azzeraFiltri}>
              <FiltroCampo label="Tipo">
                <Select
                  allowClear
                  placeholder="Entrate e uscite"
                  value={tipo}
                  onChange={setTipo}
                  style={{ width: '100%' }}
                  options={[
                    { value: 'entrata', label: 'Entrate' },
                    { value: 'uscita', label: 'Uscite' },
                  ]}
                />
              </FiltroCampo>
              <FiltroCampo label="Stato">
                <Select
                  allowClear
                  placeholder="Qualsiasi"
                  value={stato}
                  onChange={setStato}
                  style={{ width: '100%' }}
                  options={[
                    { value: 'saldato', label: 'Saldati' },
                    { value: 'aperto', label: 'Da saldare' },
                  ]}
                />
              </FiltroCampo>
              {categorieUsate.length > 0 && (
                <FiltroCampo label="Categoria">
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    placeholder="Tutte"
                    value={categoriaF}
                    onChange={setCategoriaF}
                    style={{ width: '100%' }}
                    options={[
                      ...categorieUsate.map((c) => ({ value: c, label: c })),
                      { value: SENZA_CATEGORIA, label: SENZA_CATEGORIA },
                    ]}
                  />
                </FiltroCampo>
              )}
              {controparti.length > 0 && (
                <FiltroCampo label="Controparte">
                  <Select
                    allowClear
                    showSearch
                    optionFilterProp="label"
                    placeholder="Tutte"
                    value={controparteF}
                    onChange={setControparteF}
                    style={{ width: '100%' }}
                    options={controparti.map((c) => ({ value: c, label: c }))}
                  />
                </FiltroCampo>
              )}
              <FiltroCampo label="Importo (entrate e uscite)">
                <Space.Compact style={{ width: '100%' }}>
                  <Select
                    value={importoOp}
                    onChange={setImportoOp}
                    style={{ width: 90 }}
                    options={[
                      { value: 'maggiore', label: '≥' },
                      { value: 'minore', label: '≤' },
                    ]}
                  />
                  <CampoEuro
                    placeholder="es. 100 o 130,40"
                    value={importoF}
                    onChange={setImportoF}
                  />
                </Space.Compact>
              </FiltroCampo>
              <FiltroCampo label="Anno">
                <Select
                  allowClear
                  placeholder="Tutti gli anni"
                  value={annoF}
                  onChange={(v) => {
                    setAnnoF(v)
                    setMeseF(undefined)
                  }}
                  style={{ width: '100%' }}
                  options={anni}
                />
              </FiltroCampo>
              <FiltroCampo label="Periodo">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="Tutti i mesi"
                  value={meseF}
                  onChange={setMeseF}
                  style={{ width: '100%' }}
                  options={mesi}
                />
              </FiltroCampo>
            </FiltriDrawer>
          </div>
          <div className="conti-risultati">
            <Typography.Text type="secondary">
              {vistaFiltrata.length} di {items.length} movimenti
            </Typography.Text>
            {(nFiltri > 0 || q) && (
              <Button
                type="link"
                size="small"
                onClick={() => {
                  azzeraFiltri()
                  setQ('')
                }}
              >
                Mostra tutti
              </Button>
            )}
          </div>
          {vistaFiltrata.length === 0 ? (
            <Empty description="Nessun movimento corrisponde ai filtri" />
          ) : isMobile ? (
            <div className="lista-mobile">
              {vistaFiltrata.slice(0, limiteMobile).map((r) => (
                <div
                  key={r.m.id}
                  className="lista-card"
                  onClick={() => apriModifica(r.m)}
                >
                  <div className="lista-card-top">
                    <div>
                      <div className="lista-card-title">{r.m.descrizione}</div>
                      <div className="lista-card-meta" style={{ marginTop: 5 }}>
                        {formatData(r.m.data, true)}
                        {r.m.controparte && <span>· {r.m.controparte}</span>}
                        {r.m.categoria && (
                          <Tag bordered={false}>{r.m.categoria}</Tag>
                        )}
                        {!!r.m.allegati?.length && (
                          <Tag icon={<PaperClipOutlined />}>
                            {r.m.allegati.length} ricevute
                          </Tag>
                        )}
                        {!r.m.saldato && (
                          <Tag color="warning">
                            {r.m.tipo === 'entrata'
                              ? 'Da incassare'
                              : 'Da pagare'}
                          </Tag>
                        )}
                      </div>
                    </div>
                    <span onClick={(e) => e.stopPropagation()}>
                      <Popconfirm
                        title="Eliminare questo movimento?"
                        description={avvisoSpesa(r.m)}
                        okText="Elimina"
                        cancelText="Annulla"
                        okButtonProps={{ danger: true }}
                        onConfirm={() =>
                          eliminaConUndo(
                            conti,
                            r.m,
                            `«${r.m.descrizione}» eliminato.`,
                          )
                        }
                      >
                        <Button type="text" danger icon={<DeleteOutlined />} />
                      </Popconfirm>
                    </span>
                  </div>
                  <div className="lista-card-meta">
                    <span
                      className="lista-card-num"
                      style={{
                        fontSize: 15,
                        color:
                          r.m.tipo === 'entrata'
                            ? 'var(--verde)'
                            : 'var(--rosso-testo)',
                      }}
                    >
                      {r.m.tipo === 'entrata' ? '+ ' : '− '}
                      {formatEuro(r.m.importo)}
                    </span>
                    <span className="lista-card-fine">
                      cassa{' '}
                      <b className="lista-card-num">{formatEuro(r.cassa)}</b>
                    </span>
                  </div>
                </div>
              ))}
              {vistaFiltrata.length > limiteMobile && (
                <Button block onClick={() => setLimiteMobile((n) => n + 50)}>
                  Mostra altri{' '}
                  {Math.min(50, vistaFiltrata.length - limiteMobile)} movimenti
                </Button>
              )}
            </div>
          ) : (
            <Table
              rowKey={(r) => r.m.id}
              dataSource={vistaFiltrata}
              columns={columns}
              pagination={{
                defaultPageSize: 50,
                showSizeChanger: true,
                pageSizeOptions: [20, 50, 100],
                showTotal: (n) => `${n} movimenti`,
              }}
              size="middle"
              sticky={{ offsetHeader }}
              scroll={{ x: 'max-content' }}
              onRow={(r) => ({
                onClick: () => apriModifica(r.m),
                style: { cursor: 'pointer' },
              })}
            />
          )}
        </>
      )}

      {esportaPdf && (
        <Suspense
          fallback={<div role="status">Carico l’esportazione PDF…</div>}
        >
          <EsportaConti
            items={items}
            iniziali={filtriAttivi}
            onClose={() => setEsportaPdf(false)}
          />
        </Suspense>
      )}

      <DettaglioMovimenti
        vista={dettaglio}
        movimenti={items}
        onClose={() => setDettaglio(null)}
        onApriMovimento={(m) => {
          setDettaglio(null)
          apriModifica(m)
        }}
      />

      <Modal
        className="conti-movimento-modal"
        title={inModifica ? 'Modifica movimento' : 'Nuovo movimento'}
        open={modale}
        onCancel={() => {
          if (!salvando) setModale(false)
        }}
        confirmLoading={salvando}
        cancelButtonProps={{ disabled: salvando }}
        closable={!salvando}
        keyboard={!salvando}
        onOk={() => form.submit()}
        okText={inModifica ? 'Salva' : 'Registra'}
        cancelText="Annulla"
        maskClosable={false}
        forceRender
      >
        <Form
          form={form}
          layout="vertical"
          onFinish={salva}
          requiredMark={false}
          disabled={salvando}
        >
          <Form.Item label="Tipo" name="tipo">
            <Select
              options={[
                { value: 'uscita', label: 'Uscita' },
                { value: 'entrata', label: 'Entrata' },
              ]}
            />
          </Form.Item>
          <Form.Item
            label="Data"
            name="data"
            rules={[{ required: true, message: 'Scegli la data' }]}
            {...propsCampoData}
          >
            <DataPicker />
          </Form.Item>
          <Form.Item
            label="Descrizione"
            name="descrizione"
            rules={[{ required: true, message: 'Inserisci una descrizione' }]}
          >
            <Input
              placeholder="es. Sponsor, Pagamento campo…"
              autoComplete="off"
            />
          </Form.Item>
          <Form.Item
            label="Importo (€)"
            name="importo"
            rules={[
              { required: true, message: 'Inserisci l’importo' },
              {
                type: 'number',
                min: 0.01,
                message: 'L’importo deve essere maggiore di zero',
              },
            ]}
          >
            <CampoEuro />
          </Form.Item>
          <Form.Item label="Controparte (facoltativa)" name="controparte">
            <Input placeholder="fornitore, sponsor…" autoComplete="off" />
          </Form.Item>
          <Form.Item
            label="Categoria (facoltativa)"
            name="categoria"
            tooltip="Serve per il grafico «Per categoria»: scegline una o scrivine una nuova"
          >
            <AutoComplete
              options={opzioniCategoria}
              placeholder="es. Quote, Bar, Arbitri…"
              allowClear
              filterOption={(input, opt) =>
                String(opt?.value ?? '')
                  .toLowerCase()
                  .includes(input.toLowerCase())
              }
            />
          </Form.Item>
          <Form.Item name="saldato" valuePropName="checked">
            <Checkbox>
              Già saldato (movimento chiuso, incide sulla cassa)
            </Checkbox>
          </Form.Item>
        </Form>
        <AllegatiMovimento
          allegati={allegati}
          files={files}
          disabled={salvando}
          onAllegati={setAllegati}
          onFiles={setFiles}
        />
      </Modal>
    </>
  )
}
