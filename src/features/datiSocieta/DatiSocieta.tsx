import { useEffect, useState } from 'react'
import { Alert, App, Button, Checkbox, Form, Input, List, Modal, Popconfirm, Result } from 'antd'
import { DeleteOutlined, EditOutlined, EyeInvisibleOutlined, EyeOutlined, IdcardOutlined, LockOutlined, PlusOutlined, SearchOutlined } from '@ant-design/icons'
import { useManagement } from '../../management/useManagement'

import { PageHeader } from '../../shared/ui/PageHeader'
import './datiSocieta.css'

interface DatoSocieta {
  id: string
  nome: string
  valore: string
  riservato: boolean
}

type Campi = Omit<DatoSocieta, 'id'>

export function DatiSocieta() {
  const { sbloccato, apriAccesso } = useManagement()
  return <>
    <PageHeader titolo="Dati società" sottotitolo="L’archivio dei riferimenti della società." />
    {sbloccato ? <EditorDatiSocieta /> : <Result className="dati-societa-accesso" icon={<LockOutlined />} title="Accesso riservato"
      subTitle="L’archivio è disponibile dopo l’accesso come amministratore."
      extra={<Button type="primary" onClick={apriAccesso}>Accedi come amministratore</Button>} />}
  </>
}

function EditorDatiSocieta() {
  const { request } = useManagement()
  const { message } = App.useApp()
  const [form] = Form.useForm<Campi>()
  const [campi, setCampi] = useState<DatoSocieta[]>([])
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
    void request<{ items: DatoSocieta[] }>('managementDatiSocieta').then(({ items }) => {
      if (attivo) setCampi(items)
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
      await request('managementSalvaDatoSocieta', { ...valori, valore: valori.valore ?? '', id, modifica: editor !== 'nuovo' })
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

  const filtro = ricerca.trim().toLocaleLowerCase('it')
  const risultati = campi.filter((dato) => dato.nome.toLocaleLowerCase('it').includes(filtro))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'it'))
  const statoElenco = filtro
    ? `${risultati.length} ${risultati.length === 1 ? 'risultato' : 'risultati'} su ${campi.length}`
    : `${campi.length} ${campi.length === 1 ? 'campo' : 'campi'}`

  return <section className="dati-societa" aria-labelledby="dati-societa-archivio">
    <header className="dati-societa-intro">
      <span className="dati-societa-emblema" aria-hidden><IdcardOutlined /></span>
      <div>
        <h2 id="dati-societa-archivio">Archivio societario</h2>
        <p>I valori riservati restano nascosti nell’elenco finché non li mostri.</p>
      </div>
      <Button className="dati-societa-aggiungi" type="primary" icon={<PlusOutlined aria-hidden />} disabled={caricamento || salvataggio || !!errore}
        onClick={() => apri('nuovo')}>Aggiungi campo</Button>
    </header>
    {errore ? <Alert type="error" showIcon message="Impossibile caricare i dati della società" description={errore}
      action={<Button onClick={() => aggiorna((prima) => prima + 1)}>Riprova</Button>} /> : <>
      <div className="dati-societa-ricerca">
        <Input aria-label="Cerca campi" prefix={<SearchOutlined aria-hidden />} placeholder="Cerca per nome" allowClear value={ricerca}
          onChange={(e) => setRicerca(e.target.value)} />
        <span className="dati-societa-conteggio" role="status">{caricamento ? 'Caricamento…' : statoElenco}</span>
      </div>
      <List className="dati-societa-elenco" rowKey="id" loading={caricamento} dataSource={risultati} split={false}
        pagination={risultati.length > 10 ? { pageSize: 10, simple: true } : false}
        locale={{ emptyText: <div className="dati-societa-vuoto">
          <strong>{filtro ? 'Nessun campo trovato' : 'Nessun campo inserito'}</strong>
          <span>{filtro ? 'Prova a cercare un altro nome.' : 'Usa «Aggiungi campo» per creare la prima voce.'}</span>
        </div> }}
        renderItem={(dato) => {
          const visibile = visibili.includes(dato.id)
          const nascosto = dato.riservato && !visibile
          return <List.Item className="dati-societa-riga">
            <div className="dati-societa-testo">
              <div className="dati-societa-titolo">
                <h3>{dato.nome}</h3>
                {dato.riservato && <span className="dati-societa-riservato"><LockOutlined aria-hidden /> Riservato</span>}
              </div>
              <p className="dati-societa-valore" data-nascosto={nascosto || undefined}>
                {nascosto ? <><span aria-hidden>••••••••</span><span className="dati-societa-sr">Valore nascosto</span></> : dato.valore || '—'}
              </p>
            </div>
            <div className="dati-societa-azioni" data-riservato={dato.riservato}>
              {dato.riservato && <Button icon={visibile ? <EyeInvisibleOutlined aria-hidden /> : <EyeOutlined aria-hidden />} onClick={() => setVisibili((prima) =>
                visibile ? prima.filter((id) => id !== dato.id) : [...prima, dato.id]
              )}>{visibile ? 'Nascondi' : 'Mostra'}</Button>}
              <Button icon={<EditOutlined aria-hidden />} aria-label="Modifica" disabled={salvataggio} onClick={() => apri(dato)}>Modifica</Button>
              <Popconfirm title="Eliminare questo campo?" okText="Elimina" cancelText="Annulla"
                okButtonProps={{ danger: true }} onConfirm={() => elimina(dato.id)}>
                <Button danger icon={<DeleteOutlined aria-hidden />} disabled={salvataggio}>Elimina</Button>
              </Popconfirm>
            </div>
          </List.Item>
        }} />
    </>}
    <Modal title={editor === 'nuovo' ? 'Aggiungi campo' : 'Modifica campo'} open={editor !== null}
      onCancel={() => { if (!salvataggio) { setEditor(null); form.resetFields() } }}
      onOk={() => form.submit()} confirmLoading={salvataggio} okButtonProps={{ 'aria-label': 'Salva' }} okText="Salva" cancelText="Annulla" forceRender>
      <Form name="datiSocieta" form={form} layout="vertical" disabled={salvataggio} onFinish={salva} autoComplete="off">
        <Form.Item name="nome" label="Nome" rules={[{ required: true, whitespace: true, message: 'Inserisci il nome del campo.' }]}>
          <Input maxLength={120} />
        </Form.Item>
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
  </section>
}
