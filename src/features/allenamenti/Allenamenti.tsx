import { ListaSezione } from '../../shared/ui/ListaSezione'
import { useMemo, useState } from 'react'
import { ProgrammaSeduta } from './ProgrammaSeduta'
import { useFiltro } from '../../shared/hooks/useFiltro'
import { useSearchParams } from 'react-router-dom'
import {
  App as AntApp,
  Button,
  Card,
  Checkbox,
  Col,
  Empty,
  Form,
  Input,
  List,
  Modal,
  Popconfirm,
  Progress,
  Row,
  Segmented,
  Select,
  Space,
  Tag,
  Statistic,
  Typography,
} from 'antd'
import {
  PlusOutlined,
  DeleteOutlined,
  CheckOutlined,
  FilePdfOutlined,
  RetweetOutlined,
  RightOutlined,
  CalendarOutlined,
  TeamOutlined,
  RiseOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { useCollection } from '../../shared/hooks/useCollection'
import { useEliminaUndo } from '../../shared/hooks/useEliminaUndo'
import dayjs from 'dayjs'
import { useSeason } from '../../season/SeasonContext'
import { PageHeader } from '../../shared/ui/PageHeader'
import { DataPicker, propsCampoData } from '../../shared/ui/DataPicker'
import { formatData, oggiIso, plurale } from '../../lib/format'
import { attivoAllaData } from '../../lib/archiviazioneRosa'
import { presenteAllenamento, seduteSvolte } from '../../lib/allenamenti'
import { OPZIONI_PERIODO, mesiPeriodo, type PeriodoChart } from '../../lib/periodo'
import { isGiocatore } from '../../lib/categoria'
import { coloreAffluenza } from '../../lib/chart'
import { AffluenzaChart, type TipoAffluenza } from './AffluenzaChart'
import { ClassificaPresenze, esportaClassificaPdf, type RigaClassifica } from './classifica'
import type { Allenamento, Giocatore } from '../../types'

const { Text } = Typography

function labelBreve(iso: string) {
  const [, m, d] = iso.split('-')
  return d && m ? `${d}/${m}` : iso
}

/** I giorni della settimana per le sedute ricorrenti (day() di dayjs: 0 = domenica). */
const GIORNI_SETTIMANA = [
  { value: 1, label: 'Lun' },
  { value: 2, label: 'Mar' },
  { value: 3, label: 'Mer' },
  { value: 4, label: 'Gio' },
  { value: 5, label: 'Ven' },
  { value: 6, label: 'Sab' },
  { value: 0, label: 'Dom' },
]

export function Allenamenti() {
  const allenamentiColl = useCollection('allenamenti')
  const { items, add, update } = allenamentiColl
  const eliminaConUndo = useEliminaUndo()
  const giocatori = useCollection('giocatori')
  const { items: ospiti } = useCollection('giocatori', 'ospiti')
  const { items: storico } = useCollection('giocatori', 'tutti')
  const { attiva } = useSeason()
  const { message } = AntApp.useApp()
  const [modaleNuova, setModaleNuova] = useState(false)
  const [modaleRicorrenti, setModaleRicorrenti] = useState(false)
  // dal Calendario si arriva con ?seduta=<id>: si apre subito quella seduta
  const [searchParams] = useSearchParams()
  const [apertaId, setApertaId] = useState<string | null>(() => searchParams.get('seduta'))
  const [esportando, setEsportando] = useState(false)
  const [tipoChart, setTipoChart] = useState<TipoAffluenza>('barre')
  const [periodoChart, setPeriodoChart] = useState<PeriodoChart>('tutto')
  const [ricerca, setRicerca] = useFiltro('allenamenti.ricerca', '')
  const [form] = Form.useForm()
  const [formR] = Form.useForm()

  // agli allenamenti si segnano i giocatori, non i dirigenti puri
  const rosa = useMemo(
    () =>
      giocatori.items
        .filter(isGiocatore)
        .sort((a, b) => `${a.cognome}${a.nome}`.localeCompare(`${b.cognome}${b.nome}`)),
    [giocatori.items],
  )

  const tesseratiStorici = useMemo(() => storico.filter(g => !g.soloAllenamento && isGiocatore(g)), [storico])
  const ospitiStorici = useMemo(() => storico.filter(g => g.soloAllenamento), [storico])
  const idoneo = (g: Giocatore, s: Allenamento) => attivoAllaData(g,s.data) || presenteAllenamento(s,g.id)
  const sedute = useMemo(() => [...items].sort((a, b) => b.data.localeCompare(a.data)), [items])
  // statistiche solo sulle sedute già svolte: quelle future (create in anticipo
  // dal calendario) restano in elenco ma non abbassano medie e percentuali
  const svolte = useMemo(() => seduteSvolte(sedute), [sedute])

  // al massimo una seduta al giorno: le date già occupate non si possono riusare
  const dateOccupate = useMemo(() => new Set(items.map((s) => s.data)), [items])

  const affluenza = useMemo(() => new Map(sedute.map((s) => {
    const ospitiPresenti = ospitiStorici.filter((g) => presenteAllenamento(s, g.id)).length
    const presenti = tesseratiStorici.filter((g) => presenteAllenamento(s, g.id)).length + ospitiPresenti
    // Gli ospiti sono occasionali: ciascuno entra nel totale solo se ha partecipato.
    const totale = tesseratiStorici.filter(g => idoneo(g,s)).length + ospitiPresenti
    return [s.id, { presenti, totale, percentuale: totale ? Math.round(presenti / totale * 100) : 0 }]
  })), [sedute, tesseratiStorici, ospitiStorici])

  const totali = svolte.reduce((tot, s) => {
    const seduta = affluenza.get(s.id)!
    return { presenti: tot.presenti + seduta.presenti, posti: tot.posti + seduta.totale }
  }, { presenti: 0, posti: 0 })
  const media = svolte.length ? totali.presenti / svolte.length : 0
  const mediaPerc = totali.posti ? Math.round(totali.presenti / totali.posti * 100) : 0

  // il grafico può restringersi a una finestra recente (le tessere in alto no)
  const seduteChart = useMemo(() => {
    const mesi = mesiPeriodo(periodoChart)
    if (!mesi || svolte.length === 0) return svolte
    const cutoff = dayjs(svolte[0].data).subtract(mesi, 'month').format('YYYY-MM-DD')
    return svolte.filter((s) => s.data >= cutoff)
  }, [svolte, periodoChart])

  const datiChart = useMemo(() =>
    [...seduteChart].reverse().map((s) => {
      const { presenti, totale } = affluenza.get(s.id)!
      return { label: labelBreve(s.data), data: formatData(s.data), valore: presenti, totale }
    }),
    [seduteChart, affluenza],
  )
  const mediaChart = datiChart.length
    ? datiChart.reduce((tot, punto) => tot + punto.valore, 0) / datiChart.length
    : 0

  const classifica: RigaClassifica[] = useMemo(
    () =>
      [...tesseratiStorici, ...ospitiStorici]
        .map((g) => {
          const p = svolte.filter((s) => presenteAllenamento(s, g.id)).length
          const totale = svolte.filter(s => idoneo(g,s)).length
          return {
            id: g.id,
            nome: `${g.cognome} ${g.nome}`,
            presenze: p,
            totale,
            perc: totale ? Math.round((p / totale) * 100) : 0,
          }
        })
        .sort((a, b) => b.presenze - a.presenze || a.nome.localeCompare(b.nome)),
    [tesseratiStorici, ospitiStorici, svolte],
  )

  const sessioneAperta = apertaId ? items.find((s) => s.id === apertaId) : null
  const affluenzaAperta = sessioneAperta && affluenza.get(sessioneAperta.id)

  const rosaSeduta = useMemo(() => sessioneAperta ? tesseratiStorici.filter(g => idoneo(g,sessioneAperta)).sort((a,b) => (a.cognome+a.nome).localeCompare(b.cognome+b.nome)) : rosa, [sessioneAperta,tesseratiStorici,rosa])
  const ospitiSeduta = useMemo(() => sessioneAperta ? ospitiStorici.filter(g => idoneo(g,sessioneAperta)) : ospiti, [sessioneAperta,ospitiStorici,ospiti])
  const { rosaModale, ospitiModale } = useMemo(() => {
    const t = ricerca.trim().toLowerCase()
    const corrisponde = (g: Giocatore) => `${g.cognome} ${g.nome}`.toLowerCase().includes(t)
    return {
      rosaModale: rosaSeduta.filter(corrisponde),
      ospitiModale: ospitiSeduta.filter(corrisponde).sort((a, b) =>
        `${a.cognome} ${a.nome}`.localeCompare(`${b.cognome} ${b.nome}`, 'it'),
      ),
    }
  }, [rosaSeduta, ospitiSeduta, ricerca])

  function apriSeduta(id: string) {
    setRicerca('')
    setApertaId(id)
  }

  /** Crea la seduta e apre subito le presenze, così i giocatori si segnano al volo. */
  function creaSeduta(valori: { data: string; note?: string }) {
    const esistente = items.find((s) => s.data === valori.data)
    if (esistente) {
      // una sola seduta al giorno: se esiste già, si apre quella
      message.info(`Per il ${formatData(valori.data, true)} c'è già una seduta: la apro.`)
      setModaleNuova(false)
      apriSeduta(esistente.id)
      return
    }
    const id = add({ data: valori.data, note: valori.note?.trim() || undefined, presenze: {} })
    setModaleNuova(false)
    apriSeduta(id)
  }

  /** Crea in un colpo solo le sedute ricorrenti (es. ogni martedì e giovedì). */
  function creaRicorrenti(v: { dal: string; al: string; giorni: number[]; note?: string }) {
    if (v.al < v.dal) {
      message.error('La data di fine viene prima di quella di inizio.')
      return
    }
    const esistenti = new Set(items.map((s) => s.data))
    const giorni = new Set(v.giorni)
    let create = 0
    let saltate = 0
    for (let d = dayjs(v.dal); !d.isAfter(dayjs(v.al)); d = d.add(1, 'day')) {
      if (!giorni.has(d.day())) continue
      const iso = d.format('YYYY-MM-DD')
      if (esistenti.has(iso)) {
        saltate++
        continue
      }
      add({ data: iso, note: v.note?.trim() || undefined, presenze: {} })
      create++
    }
    setModaleRicorrenti(false)
    if (create === 0) message.warning('Nessuna seduta creata: le date erano già tutte presenti.')
    else
      message.success(
        `${create === 1 ? 'Creata' : 'Create'} ${plurale(create, 'seduta', 'sedute')}${saltate ? ` (${plurale(saltate, 'saltata', 'saltate')} perché già presenti)` : ''}.`,
      )
  }

  function togglePresenza(s: Allenamento, g: Giocatore) {
    if (!attivoAllaData(g,s.data)) return // conserva un'eventuale presenza già registrata nel periodo archiviato
    const presente = presenteAllenamento(s, g.id)
    const presenze = { ...s.presenze }
    const presenzeOspiti = { ...s.presenzeOspiti }
    delete presenze[g.id]
    delete presenzeOspiti[g.id]
    if (!presente) {
      if (g.soloAllenamento) presenzeOspiti[g.id] = true
      else presenze[g.id] = true
    }
    update(s.id, { presenze, presenzeOspiti })
  }

  function segnaTutti(s: Allenamento, presente: boolean) {
    const presenze = { ...s.presenze }
    const presenzeOspiti = { ...s.presenzeOspiti }
    for (const g of (presente ? rosaSeduta : [...rosaSeduta, ...ospitiSeduta]).filter(g => attivoAllaData(g,s.data))) {
      delete presenzeOspiti[g.id]
      if (presente) presenze[g.id] = true
      else delete presenze[g.id]
    }
    update(s.id, { presenze, presenzeOspiti })
  }

  async function esporta() {
    setEsportando(true)
    try {
      await esportaClassificaPdf(classifica, attiva, svolte.length)
    } finally {
      setEsportando(false)
    }
  }

  if (storico.length === 0 && items.length === 0) {
    return (
      <>
        <PageHeader titolo="Allenamenti" />
        <Empty description="Aggiungi prima i giocatori nella sezione Rosa: qui segnerai chi c'è a ogni seduta." />
      </>
    )
  }

  return (
    <>
      <PageHeader
        titolo="Allenamenti"
        sottotitolo={
          sedute.length
            ? `${plurale(svolte.length, 'seduta svolta', 'sedute svolte')}${sedute.length > svolte.length ? ` · ${sedute.length - svolte.length} in programma` : ''}`
            : 'Nessuna seduta ancora'
        }
        azioni={
          <Space wrap>
            <Button
              icon={<RetweetOutlined />}
              onClick={() => {
                formR.resetFields()
                formR.setFieldsValue({ dal: oggiIso(), giorni: [] })
                setModaleRicorrenti(true)
              }}
            >
              Più sedute
            </Button>
            <Button
              type="primary"
              icon={<PlusOutlined />}
              onClick={() => {
                form.resetFields()
                form.setFieldsValue({ data: oggiIso() })
                setModaleNuova(true)
              }}
            >
              Nuova seduta
            </Button>
          </Space>
        }
      />

      {/* Riepilogo in tre tessere, come nel resto dell'app */}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} sm={8}>
          <Card className="stat-card">
            <CalendarOutlined className="stat-icon" aria-hidden />
            <Statistic title="Sedute" value={svolte.length} />
          </Card>
        </Col>
        <Col xs={12} sm={8}>
          <Card className="stat-card">
            <TeamOutlined className="stat-icon" aria-hidden />
            <Statistic title="Affluenza media" value={media.toFixed(1)} suffix="presenti" />
          </Card>
        </Col>
        <Col xs={24} sm={8}>
          <Card className="stat-card">
            <RiseOutlined className="stat-icon" aria-hidden />
            <Statistic title="Presenze medie" value={mediaPerc} suffix="%" />
          </Card>
        </Col>
      </Row>

      {/* Grafico e classifica affiancati sui grandi schermi; la classifica scorre
          dentro la sua card così la pagina non si allunga con tanti giocatori */}
      {svolte.length > 0 && (
        <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
          <Col xs={24} lg={14}>
            <Card
              title="Affluenza per seduta"
              extra={
                <Space wrap>
                  <Select
                    size="small"
                    value={periodoChart}
                    onChange={(v) => setPeriodoChart(v as PeriodoChart)}
                    options={OPZIONI_PERIODO}
                    style={{ width: 150 }}
                  />
                  <Segmented
                    size="small"
                    value={tipoChart}
                    onChange={(v) => setTipoChart(v as TipoAffluenza)}
                    options={[
                      { label: 'Barre', value: 'barre' },
                      { label: 'Andamento', value: 'linea' },
                    ]}
                  />
                </Space>
              }
            >
              <AffluenzaChart dati={datiChart} media={mediaChart} scala={Math.max(rosa.length, ...datiChart.map(d=>d.totale))} tipo={tipoChart} />
            </Card>
          </Col>
          <Col xs={24} lg={10}>
            <Card
              title="Classifica presenze"
              style={{ height: '100%' }}
              extra={
                <Button size="small" icon={<FilePdfOutlined />} onClick={esporta} loading={esportando}>
                  PDF
                </Button>
              }
            >
              <ListaSezione nome="Tesserati" totale={classifica.length}><ClassificaPresenze righe={classifica} totale={svolte.length} /></ListaSezione>
            </Card>
          </Col>
        </Row>
      )}

      <Card title="Sedute" styles={{ body: { padding: 0 } }}>
        {sedute.length === 0 ? (
          <div style={{ padding: 24 }}>
            <Empty description="Nessuna seduta registrata. Creane una per iniziare a segnare le presenze." />
          </div>
        ) : (
          <ListaSezione nome="Sedute registrate" totale={sedute.length}><List
            dataSource={sedute}
            renderItem={(s) => {
              const { presenti: p, totale, percentuale: perc } = affluenza.get(s.id)!
              return (
                <List.Item
                  onClick={() => apriSeduta(s.id)}
                  style={{ cursor: 'pointer', padding: '14px 24px' }}
                  extra={<RightOutlined style={{ color: 'var(--testo-2)' }} />}
                >
                  <List.Item.Meta title={formatData(s.data)} description={s.note || undefined} />
                  {s.data > oggiIso() && p === 0 ? (
                    <Tag color="gold" style={{ marginInlineEnd: 0 }}>
                      In programma
                    </Tag>
                  ) : (
                    <Space size={12} align="center">
                      <div className="mini-bar" title={`${perc}%`}>
                        <i style={{ width: `${perc}%`, background: coloreAffluenza(perc) }} />
                      </div>
                      <Text style={{ minWidth: 52, textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <b>{p}</b>
                        <Text type="secondary">/{totale}</Text>
                      </Text>
                    </Space>
                  )}
                </List.Item>
              )
            }}
          /></ListaSezione>
        )}
      </Card>

      {/* Nuova seduta */}
      <Modal
        title="Nuova seduta"
        open={modaleNuova}
        onCancel={() => setModaleNuova(false)}
        onOk={() => form.submit()}
        okText="Crea e segna presenze"
        cancelText="Annulla"
        maskClosable={false}
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={creaSeduta} requiredMark={false}>
          <Form.Item
            label="Data"
            name="data"
            rules={[{ required: true, message: 'Scegli la data' }]}
            {...propsCampoData}
          >
            <DataPicker disabledDate={(d) => dateOccupate.has(d.format('YYYY-MM-DD'))} />
          </Form.Item>
          <Form.Item label="Note (facoltative)" name="note">
            <Input placeholder="es. amichevole, seduta atletica…" autoComplete="off" />
          </Form.Item>
        </Form>
        <Text type="secondary" style={{ fontSize: 12.5 }}>
          Appena creata si apre l'elenco dei giocatori per segnare chi c'è. Si può fare una sola
          seduta al giorno: le date già occupate sono disabilitate.
        </Text>
      </Modal>

      {/* Sedute ricorrenti */}
      <Modal
        title="Crea più sedute"
        open={modaleRicorrenti}
        onCancel={() => setModaleRicorrenti(false)}
        onOk={() => formR.submit()}
        okText="Crea le sedute"
        cancelText="Annulla"
        maskClosable={false}
        forceRender
      >
        <Form form={formR} layout="vertical" onFinish={creaRicorrenti} requiredMark={false}>
          <Row gutter={12}>
            <Col span={12}>
              <Form.Item
                label="Dal"
                name="dal"
                rules={[{ required: true, message: 'Scegli la data di inizio' }]}
                {...propsCampoData}
              >
                <DataPicker />
              </Form.Item>
            </Col>
            <Col span={12}>
              <Form.Item
                label="Al"
                name="al"
                rules={[{ required: true, message: 'Scegli la data di fine' }]}
                {...propsCampoData}
              >
                <DataPicker />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item
            label="Nei giorni"
            name="giorni"
            rules={[{ required: true, message: 'Scegli almeno un giorno della settimana' }]}
          >
            <Checkbox.Group options={GIORNI_SETTIMANA} />
          </Form.Item>
          <Form.Item label="Note per tutte le sedute (facoltative)" name="note">
            <Input placeholder="es. seduta serale" autoComplete="off" />
          </Form.Item>
        </Form>
        <Text type="secondary" style={{ fontSize: 12.5 }}>
          Le date in cui esiste già una seduta vengono saltate; le presenze si segnano poi seduta per
          seduta.
        </Text>
      </Modal>

      {/* Presenze della seduta */}
      <Modal
        title={sessioneAperta ? `Presenze · ${formatData(sessioneAperta.data)}` : ''}
        open={!!sessioneAperta}
        onCancel={() => setApertaId(null)}
        footer={null}
        maskClosable={false}
        width={640}
      >
        {sessioneAperta && affluenzaAperta && (
          <>
            <Space wrap className="filtri-inline" style={{ marginBottom: 14 }}>
              <DataPicker
                allowClear={false}
                value={sessioneAperta.data ? dayjs(sessioneAperta.data) : null}
                disabledDate={(d) => {
                  const iso = d.format('YYYY-MM-DD')
                  return iso !== sessioneAperta.data && dateOccupate.has(iso)
                }}
                onChange={(d) => {
                  if (!d) return
                  const iso = d.format('YYYY-MM-DD')
                  if (iso !== sessioneAperta.data && dateOccupate.has(iso)) {
                    message.error(`Per il ${formatData(iso, true)} c'è già una seduta.`)
                    return
                  }
                  update(sessioneAperta.id, { data: iso })
                }}
                style={{ width: 170 }}
              />
              <Input
                key={sessioneAperta.id}
                placeholder="Note della seduta"
                autoComplete="off"
                defaultValue={sessioneAperta.note}
                onBlur={(e) => update(sessioneAperta.id, { note: e.target.value.trim() || undefined })}
                style={{ width: 260 }}
              />
            </Space>

            <ProgrammaSeduta key={sessioneAperta.id} seduta={sessioneAperta} salva={(patch) => update(sessioneAperta.id, patch)} />
            <div className="presenze-toolbar">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginBottom: 8,
                }}
              >
                <Text strong>
                  {affluenzaAperta.presenti} di {affluenzaAperta.totale} presenti
                </Text>
                <Text type="secondary">{affluenzaAperta.percentuale}%</Text>
              </div>
              <Progress
                percent={affluenzaAperta.percentuale}
                showInfo={false}
                strokeColor={coloreAffluenza(affluenzaAperta.percentuale)}
                trailColor="var(--linea)"
              />
              <Space style={{ marginTop: 10 }}>
                <Button size="small" disabled={!rosaSeduta.some(g => attivoAllaData(g,sessioneAperta.data))} onClick={() => segnaTutti(sessioneAperta, true)}>
                  {ospitiSeduta.length ? 'Tutti i giocatori presenti' : 'Tutti presenti'}
                </Button>
                <Button size="small" onClick={() => segnaTutti(sessioneAperta, false)}>
                  Azzera
                </Button>
              </Space>
            </div>

            <Input
              allowClear
              autoComplete="off"
              prefix={<SearchOutlined />}
              placeholder="Cerca giocatore o ospite"
              value={ricerca}
              onChange={(e) => setRicerca(e.target.value)}
              style={{ marginBottom: 12 }}
            />

            <div style={{ marginBottom: 16 }}>
              {rosaModale.length === 0 && ospitiModale.length === 0 ? (
                <Text type="secondary">Nessun giocatore trovato.</Text>
              ) : (
                <Space size={[8, 8]} wrap>
                  {rosaModale.map((g) => {
                    const presente = presenteAllenamento(sessioneAperta, g.id)
                    return (
                      <button
                        key={g.id}
                        type="button"
                        className={`presenza-chip${presente ? ' on' : ''}`}
                        aria-pressed={presente}
                        disabled={!attivoAllaData(g,sessioneAperta.data)}
                        onClick={() => togglePresenza(sessioneAperta, g)}
                      >
                        {presente && <CheckOutlined aria-hidden />}
                        {g.cognome} {g.nome}
                      </button>
                    )
                  })}
                </Space>
              )}
            </div>

            {ospitiModale.length > 0 && (
              <div style={{ marginBottom: 16 }}>
                <Typography.Paragraph strong>Solo allenamento</Typography.Paragraph>
                <Space size={[8, 8]} wrap>
                  {ospitiModale.map((g) => {
                    const presente = presenteAllenamento(sessioneAperta, g.id)
                    return (
                      <button
                        key={g.id}
                        type="button"
                        className={`presenza-chip${presente ? ' on' : ''}`}
                        aria-pressed={presente}
                        disabled={!attivoAllaData(g,sessioneAperta.data)}
                        onClick={() => togglePresenza(sessioneAperta, g)}
                      >
                        {presente && <CheckOutlined aria-hidden />}
                        {g.cognome} {g.nome}
                      </button>
                    )
                  })}
                </Space>
              </div>
            )}

            <Popconfirm
              title="Eliminare questa seduta?"
              okText="Elimina"
              cancelText="Annulla"
              okButtonProps={{ danger: true }}
              onConfirm={() => {
                eliminaConUndo(
                  allenamentiColl,
                  sessioneAperta,
                  `Seduta del ${formatData(sessioneAperta.data, true)} eliminata.`,
                )
                setApertaId(null)
              }}
            >
              <Button type="text" danger icon={<DeleteOutlined />} size="small">
                Elimina seduta
              </Button>
            </Popconfirm>
          </>
        )}
      </Modal>
    </>
  )
}
