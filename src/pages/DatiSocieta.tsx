import { useEffect, useState } from 'react'
import { Alert, App, Button, Checkbox, Form, Input, List, Modal, Popconfirm, Result, Space, Typography } from 'antd'
import { EditOutlined, LockOutlined, PlusOutlined } from '@ant-design/icons'
import { useManagement } from '../management/useManagement'

import { PageHeader } from '../components/PageHeader'
import '../styles/liste.css'

interface DatoSocieta {
  id: string
  nome: string
  alias?: string
  valore: string
  riservato: boolean
}

type Campi = Omit<DatoSocieta, 'id'>

export function DatiSocieta() {
  const { sbloccato, apriAccesso } = useManagement()
  return <>
    <PageHeader titolo="Dati società" />
    {sbloccato ? <EditorDatiSocieta /> : <Result icon={<LockOutlined />} title="Accesso riservato"
      extra={<Button type="primary" onClick={apriAccesso}>Accedi come amministratore</Button>} />}
  </>
}

function EditorDatiSocieta() {
  const { request } = useManagement()
  const { message } = App.useApp()
  const [form] = Form.useForm<Campi>()
  const [campi, setCampi] = useState<DatoSocieta[]>([])
  const [aliasSupportati, setAliasSupportati] = useState(false)
  const [ricerca, setRicerca] = useState('')
  const [editor, setEditor] = useState<DatoSocieta | 'nuovo' | null>(null)
  const [visibili, setVisibili] = useState<string[]>([])
  const [caricamento, setCaricamento] = useState(true)
  const [salvataggio, setSalvataggio] = useState(false)
  const [errore, setErrore] = useState('')
  const [versione, aggiorna] = useState(0)

  useEffect(() => {
    let attivo = true
    setCaricamento(true)
    setErrore('')
    void request<{ items: DatoSocieta[]; aliasSupportati?: boolean }>('managementDatiSocieta').then(({ items, aliasSupportati }) => {
      if (attivo) {
        setCampi(items)
        setAliasSupportati(aliasSupportati === true)
      }
    }).catch((e: Error) => {
      if (attivo) setErrore(e.message)
    }).finally(() => {
      if (attivo) setCaricamento(false)
    })
    return () => { attivo = false }
  }, [request, versione])

  function apri(dato: DatoSocieta | 'nuovo') {
    form.resetFields()
    form.setFieldsValue(dato === 'nuovo' ? { riservato: true } : dato)
    setEditor(dato)
  }

  async function salva(valori: Campi) {
    if (!editor || salvataggio) return
    const id = editor === 'nuovo' ? crypto.randomUUID() : editor.id
    setSalvataggio(true)
    try {
      await request('managementSalvaDatoSocieta', {
        nome: valori.nome, valore: valori.valore ?? '', riservato: valori.riservato,
        ...(aliasSupportati ? { alias: valori.alias?.trim() ?? '' } : {}),
        id, modifica: editor !== 'nuovo',
      })
      setVisibili((prima) => prima.filter((visibile) => visibile !== id))
      setEditor(null)
      form.resetFields()
      aggiorna((prima) => prima + 1)
      message.success('Campo salvato')
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSalvataggio(false)
    }
  }

  async function elimina(id: string) {
    setSalvataggio(true)
    try {
      await request('managementEliminaDatoSocieta', { id })
      setCampi((prima) => prima.filter((dato) => dato.id !== id))
      setVisibili((prima) => prima.filter((visibile) => visibile !== id))
      message.success('Campo eliminato')
    } catch (e) {
      message.error((e as Error).message)
    } finally {
      setSalvataggio(false)
    }
  }

  const testoCercato = ricerca.trim().toLocaleLowerCase('it')
  const risultati = campi.filter((dato) => [dato.nome, dato.alias].some((testo) => testo?.toLocaleLowerCase('it').includes(testoCercato)))
    .sort((a, b) => (a.alias || a.nome).localeCompare(b.alias || b.nome, 'it') || a.nome.localeCompare(b.nome, 'it'))

  return <>
    <div className="liste-toolbar">
      <Input.Search aria-label="Cerca campi" placeholder="Cerca per nome o alias" allowClear value={ricerca}
        onChange={(e) => setRicerca(e.target.value)} style={{ maxWidth: 480 }} />
      <Button type="primary" icon={<PlusOutlined />} disabled={caricamento || salvataggio || !!errore}
        onClick={() => apri('nuovo')}>Aggiungi campo</Button>
    </div>
    {errore ? <Alert type="error" showIcon message="Impossibile caricare i dati della società" description={errore}
      action={<Button onClick={() => aggiorna((prima) => prima + 1)}>Riprova</Button>} /> :
      <List rowKey="id" loading={caricamento} dataSource={risultati}
        pagination={risultati.length > 10 ? { pageSize: 10, simple: true } : false}
        locale={{ emptyText: ricerca ? 'Nessun campo trovato' : 'Nessun campo inserito' }}
        renderItem={(dato) => {
          const visibile = visibili.includes(dato.id)
          return <List.Item className="liste-indice-riga">
            <div className="liste-indice-testo">
              <Typography.Text strong className="liste-valore">{dato.alias || dato.nome}</Typography.Text>
              {dato.alias && dato.alias !== dato.nome && <div>
                <Typography.Text type="secondary" className="liste-valore">{dato.nome}</Typography.Text>
              </div>}
              <Typography.Paragraph className="liste-valore">
                {dato.riservato && !visibile ? '••••••••' : dato.valore || '—'}
              </Typography.Paragraph>
            </div>
            <Space wrap>
              {dato.riservato && <Button onClick={() => setVisibili((prima) =>
                visibile ? prima.filter((id) => id !== dato.id) : [...prima, dato.id]
              )}>{visibile ? 'Nascondi' : 'Mostra'}</Button>}
              <Button icon={<EditOutlined />} aria-label="Modifica" disabled={salvataggio} onClick={() => apri(dato)}>Modifica</Button>
              <Popconfirm title="Eliminare questo campo?" okText="Elimina" cancelText="Annulla"
                okButtonProps={{ danger: true }} onConfirm={() => elimina(dato.id)}>
                <Button danger disabled={salvataggio}>Elimina</Button>
              </Popconfirm>
            </Space>
          </List.Item>
        }} />}
    <Modal title={editor === 'nuovo' ? 'Aggiungi campo' : 'Modifica campo'} open={editor !== null}
      onCancel={() => { if (!salvataggio) { setEditor(null); form.resetFields() } }}
      onOk={() => form.submit()} confirmLoading={salvataggio} okButtonProps={{ 'aria-label': 'Salva' }} okText="Salva" cancelText="Annulla" forceRender>
      <Form name="datiSocieta" form={form} layout="vertical" disabled={salvataggio} onFinish={salva} autoComplete="off">
        <Form.Item name="nome" label="Nome" rules={[{ required: true, whitespace: true, message: 'Inserisci il nome del campo.' }]}>
          <Input maxLength={120} />
        </Form.Item>
        {aliasSupportati ? <Form.Item name="alias" label="Alias" extra="Facoltativo. Il nome originale rimane visibile e ricercabile.">
          <Input maxLength={120} />
        </Form.Item> : <Form.Item>
          <Typography.Text type="secondary">Per usare gli alias, aggiorna il servizio Apps Script.</Typography.Text>
        </Form.Item>}
        <Form.Item noStyle shouldUpdate={(prima, dopo) => prima.riservato !== dopo.riservato}>
          {({ getFieldValue }) => <Form.Item name="valore" label="Valore">
            {getFieldValue('riservato') ? <Input.Password aria-label="Valore" maxLength={2000} autoComplete="new-password" /> : <Input.TextArea aria-label="Valore" maxLength={2000} autoSize={{ minRows: 2, maxRows: 6 }} />}
          </Form.Item>}
        </Form.Item>
        <Form.Item name="riservato" valuePropName="checked">
          <Checkbox>Nascondi il valore nella lista</Checkbox>
        </Form.Item>
      </Form>
    </Modal>
  </>
}
