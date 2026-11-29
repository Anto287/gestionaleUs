import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, Col, Empty, Form, Input, Modal, Popconfirm, Row, Select, Space, Tag, Typography } from 'antd'
import { DollarOutlined, EditOutlined, PlusOutlined, WalletOutlined } from '@ant-design/icons'
import { CampoEuro } from '../components/CampoEuro'
import { PageHeader } from '../components/PageHeader'
import { StatCard } from '../components/StatCard'
import { useCollection } from '../hooks/useCollection'
import { formatEuro } from '../lib/format'
import type { Giocatore } from '../types'

interface Servizio {
  id: string
  nome: string
}

interface Partecipante {
  id: string
  servizioId: string
  giocatoreId?: string
  nome: string
  previsto: number
  contanti: number
  bonifico: number
  consegna: 'completa' | 'in-attesa'
  daConsegnare?: string
}

type ModuloPersona = Pick<Partecipante, 'giocatoreId' | 'nome' | 'previsto' | 'contanti' | 'bonifico' | 'consegna' | 'daConsegnare'>

const centesimi = (valore: number) => Math.round(valore * 100)
const pagato = (p: Partecipante) => centesimi(p.contanti) + centesimi(p.bonifico)
const residuo = (p: Partecipante) => Math.max(0, centesimi(p.previsto) - pagato(p))
const statoPagamento = (p: Partecipante) => residuo(p) === 0 ? 'Saldato' : pagato(p) > 0 ? 'Acconto' : 'Da pagare'

export function IncassiServizi() {
  const { servizioId } = useParams()
  const servizi = useCollection<Servizio>('serviziIncasso')
  const persone = useCollection<Partecipante>('partecipantiIncasso')
  const servizio = servizi.items.find((s) => s.id === servizioId)
  const navigate = useNavigate()
  const [modale, setModale] = useState(false)
  const [form] = Form.useForm<Pick<Servizio, 'nome'>>()
  const dettaglio = !!servizioId

  function nuovoServizio({ nome }: Pick<Servizio, 'nome'>) {
    const id = servizi.add({ nome: nome.trim() })
    setModale(false)
    navigate('/incassi/' + id)
  }

  if (servizio) {
    return <DettaglioServizio key={servizio.id} servizio={servizio} />
  }

  return (
    <>
      <PageHeader
        titolo="Incassi per servizio"
        azioni={!dettaglio && (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => { form.resetFields(); setModale(true) }}>
            Nuovo servizio
          </Button>
        )}
      />
      {dettaglio ? <Empty description="Servizio non trovato"><Link to="/incassi">Torna ai servizi</Link></Empty> : (
        <Row gutter={[16, 16]}>
          {servizi.items.map((s) => {
            const partecipanti = persone.items.filter((p) => p.servizioId === s.id)
            return (
              <Col xs={24} sm={12} xl={8} key={s.id}>
                <Card style={{ height: '100%' }}>
                  <Space direction="vertical">
                    <Typography.Title level={4} style={{ overflowWrap: 'anywhere', margin: 0 }}>
                      <Link to={'/incassi/' + s.id}>{s.nome}</Link>
                    </Typography.Title>
                    <Typography.Text type="secondary">{partecipanti.length} persone</Typography.Text>
                    <Typography.Text strong>{formatEuro(partecipanti.reduce((tot, p) => tot + pagato(p), 0) / 100)} incassati</Typography.Text>
                  </Space>
                </Card>
              </Col>
            )
          })}
          {!servizi.items.length && <Col span={24}><Empty description="Nessun servizio inserito" /></Col>}
        </Row>
      )}
      <Modal title="Nuovo servizio" open={modale} onCancel={() => setModale(false)} onOk={() => form.submit()} okText="Crea servizio" cancelText="Annulla" forceRender>
        <Form form={form} layout="vertical" onFinish={nuovoServizio}>
          <Form.Item name="nome" label="Nome del servizio" rules={[{ required: true, whitespace: true, message: 'Inserisci il nome del servizio.' }]}>
            <Input maxLength={120} placeholder="Es. Seconda stampa di tute societarie" />
          </Form.Item>
        </Form>
      </Modal>
    </>
  )
}

function DettaglioServizio({ servizio }: { servizio: Servizio }) {
  const persone = useCollection<Partecipante>('partecipantiIncasso')
  const { items: rosa } = useCollection<Giocatore>('giocatori')
  const [form] = Form.useForm<ModuloPersona>()
  const [modale, setModale] = useState(false)
  const [modifica, setModifica] = useState<Partecipante>()
  const [ricerca, setRicerca] = useState('')
  const [pagamento, setPagamento] = useState<string>()
  const [consegna, setConsegna] = useState<Partecipante['consegna']>()
  const giocatoreId = Form.useWatch('giocatoreId', form)
  const statoConsegna = Form.useWatch('consegna', form)

  const elenco = persone.items.filter((p) => p.servizioId === servizio.id)
  const mostrate = elenco.filter((p) => (
    (!pagamento || statoPagamento(p) === pagamento) &&
    (!consegna || p.consegna === consegna) &&
    (p.nome + ' ' + (p.daConsegnare || '')).toLocaleLowerCase('it').includes(ricerca.trim().toLocaleLowerCase('it'))
  )).sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
  const opzioniRosa = rosa
    .filter((g) => !elenco.some((p) => p.giocatoreId === g.id && p.id !== modifica?.id))
    .map((g) => ({ value: g.id, label: `${g.cognome} ${g.nome}`.trim() }))
    .sort((a, b) => a.label.localeCompare(b.label, 'it'))
  if (modifica?.giocatoreId && !opzioniRosa.some((g) => g.value === modifica.giocatoreId)) {
    opzioniRosa.push({ value: modifica.giocatoreId, label: modifica.nome })
  }

  function apri(persona?: Partecipante) {
    setModifica(persona)
    form.resetFields()
    form.setFieldsValue(persona ?? { contanti: 0, bonifico: 0, consegna: 'in-attesa' })
    setModale(true)
  }

  function salva(valori: ModuloPersona) {
    const nome = valori.giocatoreId ? opzioniRosa.find((g) => g.value === valori.giocatoreId)?.label : valori.nome?.trim()
    if (!nome) return
    const record = {
      giocatoreId: valori.giocatoreId || undefined,
      nome,
      previsto: valori.previsto,
      consegna: valori.consegna,
      servizioId: servizio.id,
      contanti: valori.contanti ?? 0,
      bonifico: valori.bonifico ?? 0,
      daConsegnare: valori.consegna === 'in-attesa' ? valori.daConsegnare?.trim() : undefined,
    }
    if (modifica) persone.update(modifica.id, record)
    else persone.add(record)
    setModale(false)
  }

  return (
    <>
      <Link to="/incassi">← Tutti i servizi</Link>
      <PageHeader
        titolo={servizio.nome}
        azioni={<Button type="primary" icon={<PlusOutlined />} onClick={() => apri()}>Aggiungi persona</Button>}
      />
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={12}>
          <StatCard icona={<WalletOutlined />} titolo="Totale incassato" valore={formatEuro(elenco.reduce((tot, p) => tot + pagato(p), 0) / 100)} />
        </Col>
        <Col xs={24} sm={12}>
          <StatCard icona={<DollarOutlined />} titolo="Da incassare" valore={formatEuro(elenco.reduce((tot, p) => tot + residuo(p), 0) / 100)} />
        </Col>
      </Row>
      <Row gutter={[12, 12]} style={{ marginBottom: 16 }}>
        <Col xs={24} md={8}><Input aria-label="Cerca persona o materiale" placeholder="Cerca persona o materiale" allowClear value={ricerca} onChange={(e) => setRicerca(e.target.value)} /></Col>
        <Col xs={24} sm={12} md={8}>
          <Select aria-label="Filtra per pagamento" allowClear style={{ width: '100%' }} placeholder="Tutti i pagamenti" value={pagamento} onChange={setPagamento}
            options={['Saldato', 'Acconto', 'Da pagare'].map((value) => ({ value, label: value }))} />
        </Col>
        <Col xs={24} sm={12} md={8}>
          <Select aria-label="Filtra per consegna" allowClear style={{ width: '100%' }} placeholder="Tutte le consegne" value={consegna} onChange={setConsegna}
            options={[{ value: 'completa', label: 'Consegnato tutto' }, { value: 'in-attesa', label: 'Da consegnare' }]} />
        </Col>
      </Row>
      <Row gutter={[16, 16]}>
        {mostrate.map((p) => (
          <Col key={p.id} xs={24} md={12} xl={8}>
            <Card style={{ height: '100%', overflowWrap: 'anywhere' }}>
              <Space direction="vertical" style={{ width: '100%' }}>
                <Typography.Title level={5} style={{ margin: 0 }}>{p.nome}</Typography.Title>
                <Typography.Text type="secondary">{p.giocatoreId ? 'Rosa' : 'Esterno'}</Typography.Text>
                <Space wrap>
                  <Tag color={residuo(p) ? 'orange' : 'green'}>{statoPagamento(p)}</Tag>
                  <Tag color={p.consegna === 'completa' ? 'green' : 'orange'}>{p.consegna === 'completa' ? 'Consegnato tutto' : 'Da consegnare'}</Tag>
                </Space>
                <Typography.Text strong>{formatEuro(pagato(p) / 100)} pagati su {formatEuro(p.previsto)}</Typography.Text>
                <Typography.Text type="secondary">Contanti {formatEuro(p.contanti)} · Bonifico {formatEuro(p.bonifico)}</Typography.Text>
                {p.daConsegnare && <Typography.Text>{p.daConsegnare}</Typography.Text>}
                <Button icon={<EditOutlined />} onClick={() => apri(p)}>Modifica</Button>
              </Space>
            </Card>
          </Col>
        ))}
        {!mostrate.length && <Col span={24}><Empty description={elenco.length ? 'Nessuna persona corrisponde ai filtri' : 'Nessuna persona inserita'} /></Col>}
      </Row>
      <Modal title={modifica ? 'Modifica persona' : 'Aggiungi persona'} open={modale} onCancel={() => setModale(false)}
        onOk={() => form.submit()} okText="Salva" cancelText="Annulla" forceRender>
        <Form form={form} layout="vertical" onFinish={salva}>
          <Form.Item name="giocatoreId" label="Giocatore della rosa">
            <Select allowClear showSearch optionFilterProp="label" placeholder="Seleziona dalla rosa o inserisci un esterno" options={opzioniRosa} />
          </Form.Item>
          {!giocatoreId && (
            <Form.Item name="nome" label="Nome della persona esterna" rules={[{ required: true, whitespace: true, message: 'Inserisci il nome.' }]}>
              <Input maxLength={120} />
            </Form.Item>
          )}
          <Form.Item name="previsto" label="Totale da pagare" rules={[{ required: true, type: 'number', min: 0, message: 'Inserisci l’importo dovuto.' }]}>
            <CampoEuro />
          </Form.Item>
          <Row gutter={12}>
            <Col xs={24} sm={12}><Form.Item name="contanti" label="Pagato in contanti"><CampoEuro /></Form.Item></Col>
            <Col xs={24} sm={12}><Form.Item name="bonifico" label="Pagato con bonifico"><CampoEuro /></Form.Item></Col>
          </Row>
          <Form.Item name="consegna" label="Stato della consegna" rules={[{ required: true }]}>
            <Select options={[{ value: 'completa', label: 'Consegnato tutto' }, { value: 'in-attesa', label: 'Da consegnare' }]} />
          </Form.Item>
          {statoConsegna === 'in-attesa' && (
            <Form.Item name="daConsegnare" label="Cosa resta da consegnare">
              <Input.TextArea maxLength={300} autoSize={{ minRows: 2, maxRows: 4 }} />
            </Form.Item>
          )}
          {modifica && (
            <Popconfirm title="Rimuovere questa persona dal servizio?" okText="Rimuovi" cancelText="Annulla"
              onConfirm={() => { persone.remove(modifica.id); setModale(false) }}>
              <Button danger>Rimuovi dal servizio</Button>
            </Popconfirm>
          )}
        </Form>
      </Modal>
    </>
  )
}
