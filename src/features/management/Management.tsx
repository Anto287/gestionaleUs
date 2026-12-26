import './management.css'
import { useEffect, useState } from 'react'
import { Riepilogo } from './Riepilogo'
import { Navigate } from 'react-router-dom'
import { Alert, App, Button, Empty, Form, Grid, Input, Select, Skeleton, Space, Popconfirm, Table, Tabs, Tag, Typography } from 'antd'
import { LockOutlined, ReloadOutlined, DeleteOutlined, SearchOutlined, TeamOutlined, FilterOutlined } from '@ant-design/icons'
import { PageHeader } from '../../shared/ui/PageHeader'
import { useManagement } from '../../management/useManagement'
import { getDevice } from '../../management/device'
import type { Activity, ActivityFilters, Device } from '../../management/types'

const { Text, Paragraph } = Typography
const date = (value: string) => value ? new Date(value).toLocaleString('it-IT', { timeZone: 'Europe/Rome' }) : 'Mai'
const sectionNames: Record<string, string> = { tesserati: 'Accessi tesserati', giocatori: 'Rosa', allenamenti: 'Allenamenti', partite: 'Partite', appuntamenti: 'Calendario', promemoria: 'Promemoria', distinte: 'Distinte', calciPiazzati: 'Calci piazzati', magazzino: 'Bar', materiale: 'Materiale', manutenzione: 'Manutenzione', borsaMedica: 'Borsa medica', divise: 'Divise', tornei: 'Tornei', disciplina: 'Squalifiche e diffide', conti: 'Conti', speseCondivise: 'Spese condivise', avversari: 'Avversari', loghi: 'Loghi squadre', documenti: 'Documenti', archivio: 'Archivio', stagioni: 'Stagioni', liste: 'Liste', righeLista: 'Voci delle liste', grafica: 'Grafiche', statistiche: 'Statistiche', classifica: 'Classifica', datiSocieta: 'Dati società', accessi: 'Accessi', management: 'Management' }

export function Management() {
  const { sbloccato } = useManagement()
  return sbloccato ? <ManagementPronto /> : <Navigate to="/" replace />
}

function ManagementPronto() {
  const { request, chiudi } = useManagement()
  const { message } = App.useApp()
  const [devices, setDevices] = useState<Device[]>([])
  const [activities, setActivities] = useState<Activity[]>([])
  const [formFiltri] = Form.useForm<ActivityFilters>()
  const [filters, setFilters] = useState<ActivityFilters>({})
  const [page, setPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [busy, setBusy] = useState(true)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState('')
  const [refresh, setRefresh] = useState(0)
  const [editing, setEditing] = useState('')
  const [name, setName] = useState('')
  const [saving, setSaving] = useState(false)
  const [updated, setUpdated] = useState('')
  const [soloInattivi, setSoloInattivi] = useState(false)
  const [scheda, setScheda] = useState('attivita')
  const inattivo = (d: Device) => Date.parse(updated) - Date.parse(d.ultimoAccesso) > 90 * 86400000
  const inattivi = devices.filter(inattivo)
  const compatto = !Grid.useBreakpoint().md
  const filtriAttivi = Object.values(filters).filter(Boolean).length
  const currentDevice = getDevice().id

  useEffect(() => {
    let active = true
    setBusy(true)
    setError('')
    void Promise.all([
      request<{ devices: Device[] }>('managementDevices'),
      request<{ activities: Activity[]; total: number }>('managementActivities', { filters: { ...filters, offset: (page - 1) * 25 } }),
    ]).then(([d, a]) => {
      if (!active) return
      setDevices(d.devices)
      setActivities(a.activities)
      setTotal(a.total)
      setUpdated(new Date().toISOString())
      setReady(true)
    }).catch((e: Error) => { if (active) setError(e.message) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [request, filters, page, refresh])

  async function removeDevice(d: Device) {
    setSaving(true)
    try {
      await request('managementRemoveDevice', { id: d.id, ultimoAccesso: d.ultimoAccesso })
      setDevices((items) => items.filter((item) => item.id !== d.id))
      setRefresh((n) => n + 1)
      message.success('Dispositivo rimosso')
    } catch (e) { message.error((e as Error).message) }
    finally { setSaving(false) }
  }

  async function rename(id: string) {
    setSaving(true)
    try {
      const res = await request<{ device: Device }>('managementRenameDevice', { id, nome: name.trim() })
      setDevices((items) => items.map((d) => d.id === id ? res.device : d))
      setEditing('')
      setRefresh((n) => n + 1)
      message.success('Nome dispositivo aggiornato')
    } catch (e) { message.error((e as Error).message) }
    finally { setSaving(false) }
  }

  const deviceName = (id: string) => id === 'tesserato' ? 'Area tesserati' : devices.find((d) => d.id === id)?.nome || (id === 'legacy' ? 'Dispositivo non identificato' : `Dispositivo ${id.slice(0, 8)}`)
  async function eliminaLog() {
    setSaving(true)
    try {
      await request('managementClearActivities', { conferma: 'ELIMINA LOG' })
      setPage(1); setRefresh((n) => n + 1)
      message.success('Registro attività eliminato')
    } catch (e) { message.error((e as Error).message) }
    finally { setSaving(false) }
  }
  const activityTable = <>
    <div className="registro-comandi">
      <Button icon={<TeamOutlined />} aria-label="Accessi tesserati" aria-pressed={filters.sezione === 'tesserati'} type={filters.sezione === 'tesserati' ? 'primary' : 'default'} onClick={() => {
        formFiltri.resetFields()
        formFiltri.setFieldsValue({ sezione: 'tesserati' })
        setPage(1)
        setFilters({ sezione: 'tesserati' })
      }}>Accessi tesserati</Button>
      <Button onClick={() => { formFiltri.resetFields(); setFilters({}); setPage(1) }}>Azzera filtri</Button>
    </div>
    <Form form={formFiltri} layout="vertical" className="registro-ricerca" onFinish={(values) => { setPage(1); setFilters(values) }}>
      <div className="registro-cerca">
      <Form.Item name="ricerca" noStyle>
        <Input aria-label="Cerca attività" placeholder="Cerca operazione o elemento" allowClear maxLength={100}
          />
      </Form.Item>
      <Button htmlType="submit" icon={<SearchOutlined />} aria-label="Cerca nel registro" loading={busy} />
      </div>
      <details className="registro-filtri">
        <summary><FilterOutlined aria-hidden />Filtri{filtriAttivi > 0 && <b>{filtriAttivi} {filtriAttivi === 1 ? 'attivo' : 'attivi'}</b>}</summary>
        <div className="registro-griglia">
      <Form.Item name="deviceId" label="Dispositivo"><Select allowClear placeholder="Tutti" options={devices.map((d) => ({ value: d.id, label: deviceName(d.id) }))} /></Form.Item>
      <Form.Item name="dal" label="Dal"><Input type="date" /></Form.Item>
      <Form.Item name="al" label="Al"><Input type="date" /></Form.Item>
      <Form.Item name="sezione" label="Sezione"><Select allowClear placeholder="Tutte" options={Object.entries(sectionNames).map(([value, label]) => ({ value, label }))} /></Form.Item>
      <Form.Item name="stagione" label="Stagione"><Input placeholder="Es. 2026/27" maxLength={30} /></Form.Item>
      <Form.Item name="esito" label="Esito"><Select allowClear placeholder="Tutti" options={[{ value: 'riuscita', label: 'Riuscita' }, { value: 'fallita', label: 'Fallita' }, { value: 'in_corso', label: 'Da verificare' }]} /></Form.Item>
        </div>
        <Button block htmlType="submit" type="primary" loading={busy}>Applica filtri</Button>
      </details>
    </Form>
    <Table<Activity> size={compatto ? "small" : "middle"} rowKey="id" dataSource={error ? [] : activities} loading={busy} scroll={compatto ? undefined : { x: 850 }}
      locale={{ emptyText: <Empty description="Nessuna attività per i filtri selezionati" image={Empty.PRESENTED_IMAGE_SIMPLE} /> }}
      pagination={{ simple: compatto, current: page, pageSize: 25, total, showSizeChanger: false, onChange: setPage, showTotal: (n) => `${n} attività` }}
      columns={compatto ? [{
        title: 'Attività',
        render: (_, a) => <div className="registro-voce">
          <div><Text strong>{a.azione}</Text>
            <Tag color={a.esito === 'riuscita' ? 'success' : a.esito === 'fallita' ? 'error' : 'warning'}>
              {a.esito === 'riuscita' ? 'Riuscita' : a.esito === 'fallita' ? 'Fallita' : 'Da verificare'}
            </Tag>
          </div>
          {a.elemento && <span>{a.elemento}</span>}
          <Text type="secondary">{date(a.data)} · {deviceName(a.deviceId)}</Text>
        </div>,
      }] : [
        { title: 'Quando', dataIndex: 'data', width: 180, render: (value: string, a) => <>
          {date(value)}
          {a.sezione === 'tesserati' && <div><Text strong>{a.elemento}</Text></div>}
        </> },
        { title: 'Dispositivo', dataIndex: 'deviceId', render: deviceName },
        { title: 'Operazione', dataIndex: 'azione' },
        { title: 'Sezione', dataIndex: 'sezione', render: (s: string) => sectionNames[s] || s },
        { title: 'Elemento', dataIndex: 'elemento', ellipsis: true },
        { title: 'Stagione', dataIndex: 'stagione', render: (s: string) => s && s !== 'globale' ? s.replace(/^(\d{4})-(\d{2})$/, '$1/$2') : 'Generale' },
        { title: 'Esito', dataIndex: 'esito', render: (s: string) => <Tag color={s === 'riuscita' ? 'success' : s === 'fallita' ? 'error' : 'warning'}>{s === 'riuscita' ? 'Riuscita' : s === 'fallita' ? 'Fallita' : 'Da verificare'}</Tag> },
      ]}
      expandable={{ expandedRowRender: (a) => <div className="management-detail">
        {compatto && <Paragraph>{sectionNames[a.sezione] || a.sezione} · {a.stagione || 'Generale'}</Paragraph>}
        <Paragraph type="secondary">Richiesta: {a.id}{a.tentativi && a.tentativi > 1 ? ` · ${a.tentativi} tentativi` : ''}</Paragraph>
        {a.esito === 'in_corso' && <Alert type="warning" message="Operazione avviata: l’esito non è stato confermato. Verifica i dati prima di ripeterla." />}
        {a.errore && <Alert type="error" message={a.errore} />}
        {a.dettagli.length ? <Table rowKey="campo" size="small" pagination={false} dataSource={a.dettagli} columns={[
          { title: 'Campo', dataIndex: 'campo' }, { title: 'Prima', dataIndex: 'prima', render: (s: string) => <span className="management-value">{s || '—'}</span> }, { title: 'Dopo', dataIndex: 'dopo', render: (s: string) => <span className="management-value">{s || '—'}</span> },
        ]} /> : <Text type="secondary">Nessun dettaglio aggiuntivo.</Text>}
      </div> }} />
    <div className="registro-elimina">
    <Popconfirm title="Eliminare tutti i LOG?" description="Elimina tutto il registro, anche le attività escluse dai filtri. Operazione irreversibile." onConfirm={eliminaLog} okText="Elimina tutti" cancelText="Annulla" okButtonProps={{ danger: true }}>
      <Button type="text" aria-label="Svuota registro" icon={<DeleteOutlined />} danger loading={saving} disabled={busy}>Svuota registro</Button>
    </Popconfirm>
    </div>
  </>

  return <>
    <PageHeader titolo="Management" sottotitolo="Dispositivi e registro delle attività" azioni={<Space wrap>
      <Button icon={<ReloadOutlined />} loading={busy} onClick={() => setRefresh((n) => n + 1)}>Aggiorna</Button>
      <Button aria-label="Disconnetti Management" icon={<LockOutlined />} onClick={chiudi}>Disconnetti</Button>
    </Space>} />
    <div className="management-overview">
      <Text strong>{devices.length} {devices.length === 1 ? 'dispositivo registrato' : 'dispositivi registrati'}</Text>
      <Text type="secondary">{updated ? `Aggiornato il ${date(updated)} · Orari di Roma` : 'Caricamento del registro'}</Text>
    </div>
    {error && <Alert type="error" showIcon message="Impossibile aggiornare il Management" description={error} action={<Button onClick={() => setRefresh((n) => n + 1)}>Riprova</Button>} style={{ marginBottom: 16 }} />}
    {!ready && busy ? <Skeleton active paragraph={{ rows: 8 }} /> : <Tabs className="management-tabs" tabBarGutter={compatto ? 12 : 32} activeKey={scheda} onChange={setScheda} items={[
      { key: 'attivita', label: 'Registro attività', children: activityTable },
      { key: 'dispositivi', label: 'Dispositivi', children: <>
        <Paragraph type="secondary">Ogni browser ha un identificativo proprio. Cancellando i dati del browser verrà registrato un nuovo dispositivo. L’ultimo contatto può aggiornarsi con alcuni minuti di ritardo.</Paragraph>
        <Button style={{ marginBottom: 12 }} aria-pressed={soloInattivi} onClick={() => setSoloInattivi(!soloInattivi)}>
          {soloInattivi ? 'Tutti i dispositivi' : 'Inattivi oltre 90 giorni (' + inattivi.length + ')'}
        </Button>
        <Table<Device> rowKey="id" dataSource={soloInattivi ? inattivi : devices} loading={busy} scroll={{ x: 800 }} pagination={{ pageSize: 15, showSizeChanger: false }} locale={{ emptyText: soloInattivi ? 'Nessun dispositivo inattivo' : 'I dispositivi compariranno al primo utilizzo dell’app aggiornata.' }} columns={[
          { title: 'Nome', key: 'nome', width: 280, render: (_, d) => editing === d.id ? <Space direction="vertical">
            <Input aria-label="Nome dispositivo" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onPressEnter={() => { if (!saving) void rename(d.id) }} disabled={saving} />
            <Space><Button size="small" type="primary" loading={saving} onClick={() => rename(d.id)}>Salva</Button><Button size="small" disabled={saving} onClick={() => setEditing('')}>Annulla</Button></Space>
          </Space> : <><Text strong>{deviceName(d.id)}</Text> {inattivo(d) && <Tag color="orange">Inattivo da oltre 90 giorni</Tag>} {d.id === currentDevice && <Tag>Questo dispositivo</Tag>}<br /><Button type="link" size="small" onClick={() => { setEditing(d.id); setName(d.nome) }}>Rinomina</Button>
            {d.id !== currentDevice && <Popconfirm title={`Rimuovere ${deviceName(d.id)}?`} description="La sessione Management sarà revocata. Lo storico resta disponibile. Il browser ricomparirà se torna in uso." okText="Rimuovi" cancelText="Annulla" okButtonProps={{ danger: true }} onConfirm={() => removeDevice(d)}>
              <Button type="link" danger size="small" disabled={saving || busy}>Rimuovi</Button>
            </Popconfirm>}</> },
          { title: 'Browser / sistema', key: 'browser', render: (_, d) => `${d.browser} · ${d.sistema}` },
          { title: 'Primo contatto', dataIndex: 'primoAccesso', render: date },
          { title: 'Ultimo contatto', dataIndex: 'ultimoAccesso', render: date },
          { title: 'Identificativo', dataIndex: 'id', render: (s: string) => <Text copyable={{ text: s }}>{s.slice(0, 8)}…</Text> },
        ]} />
      </> },
      { key: 'riepilogo', label: 'Riepilogo', children: scheda === 'riepilogo' && <Riepilogo key={refresh} nome={deviceName} inattivi={inattivi.length} /> },
    ]} />}
    <Paragraph type="secondary" className="management-note">Lo storico parte dall’attivazione dello script aggiornato. Include le modifiche effettuate dall’app e le esportazioni registrate. Per le stampe indica la generazione o l’apertura del PDF. L’accesso al Management resta attivo su questo browser fino alla disconnessione.</Paragraph>
  </>
}
