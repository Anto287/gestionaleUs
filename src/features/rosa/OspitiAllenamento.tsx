import { ListaSezione } from '../../shared/ui/ListaSezione'
import { AzioneArchiviazione } from './AzioneArchiviazione'
import { haStoricoGiocatore } from '../../lib/archiviazioneRosa'
import { useState } from 'react'
import { Avatar, Button, Card, Form, Input, List, Modal, Popconfirm } from 'antd'
import { DeleteOutlined, EditOutlined, PlusOutlined, TeamOutlined, UserAddOutlined } from '@ant-design/icons'
import { useCollection } from '../../shared/hooks/useCollection'
import { useEliminaUndo } from '../../shared/hooks/useEliminaUndo'
import { iniziali } from '../../lib/format'
import type { Giocatore } from '../../types'
import './ospitiAllenamento.css'

type Nominativo = Pick<Giocatore, 'nome' | 'cognome'>

export function OspitiAllenamento() {
  const ospiti = useCollection('giocatori', 'ospiti')
  const eliminaConUndo = useEliminaUndo()
  const allenamenti = useCollection('allenamenti')
  const partite = useCollection('partite')
  const distinte = useCollection('distinte')
  const [form] = Form.useForm<Nominativo>()
  const [editor, setEditor] = useState<{ id?: string } | null>(null)

  function apri(ospite?: Giocatore) {
    form.setFieldsValue({ nome: ospite?.nome ?? '', cognome: ospite?.cognome ?? '' })
    setEditor({ id: ospite?.id })
  }

  function salva({ nome, cognome }: Nominativo) {
    const nominativo = { nome: nome.trim(), cognome: cognome.trim() }
    if (editor?.id) ospiti.update(editor.id, nominativo)
    else ospiti.add({ ...nominativo, soloAllenamento: true })
    setEditor(null)
  }

  return (
    <Card className="ospiti-allenamento" size="small">
      <section aria-labelledby="ospiti-allenamento-titolo">
        <header className="ospiti-allenamento-header">
          <div className="ospiti-allenamento-intro">
            <div className="ospiti-allenamento-icona" aria-hidden="true"><TeamOutlined /></div>
            <div>
              <div className="ospiti-allenamento-titolo-riga">
                <h2 id="ospiti-allenamento-titolo">Solo allenamento</h2>
                <span className="ospiti-allenamento-conteggio">
                  {ospiti.items.length} {ospiti.items.length === 1 ? 'ospite' : 'ospiti'}
                </span>
              </div>
              <p>Ospiti occasionali, disponibili solo quando segni le presenze agli allenamenti.</p>
            </div>
          </div>
          <Button type="primary" icon={<PlusOutlined aria-hidden />} onClick={() => apri()}>Aggiungi ospite</Button>
        </header>
        {ospiti.items.length > 0 ? (
          <ListaSezione nome="Ospiti registrati" totale={ospiti.items.length}><List
            className="ospiti-allenamento-list"
            rowKey="id"
            dataSource={[...ospiti.items].sort((a, b) =>
              `${a.cognome} ${a.nome}`.localeCompare(`${b.cognome} ${b.nome}`, 'it'),
            )}
            renderItem={(g) => (
              <List.Item className="ospiti-allenamento-row">
                <div className="ospiti-allenamento-identita">
                  <span aria-hidden="true"><Avatar size={36} className="ospiti-allenamento-avatar">{iniziali(g)}</Avatar></span>
                  <span className="ospiti-allenamento-name">{g.cognome} {g.nome}</span>
                </div>
                <div className="ospiti-allenamento-azioni">
                  <Button
                    icon={<UserAddOutlined aria-hidden />}
                    onClick={() => ospiti.update(g.id, { soloAllenamento: undefined })}
                  >
                    Passa in rosa
                  </Button>
                  <Button type="text" icon={<EditOutlined aria-hidden />} aria-label={`Modifica ${g.nome} ${g.cognome}`} onClick={() => apri(g)} />
                  <AzioneArchiviazione g={g} compatta tipo="text" onCambia={patch => ospiti.update(g.id, patch)} />
                  {!haStoricoGiocatore(g, allenamenti.items, partite.items, distinte.items) && <Popconfirm
                    title={`Eliminare ${g.nome} ${g.cognome}?`}
                    okText="Elimina"
                    cancelText="Annulla"
                    okButtonProps={{ danger: true }}
                    onConfirm={() => eliminaConUndo(ospiti, g, `${g.cognome} ${g.nome} eliminato.`)}
                  >
                    <Button type="text" danger icon={<DeleteOutlined aria-hidden />} aria-label={`Elimina ${g.nome} ${g.cognome}`} />
                  </Popconfirm>}
                </div>
              </List.Item>
            )}
          /></ListaSezione>
        ) : (
          <p className="ospiti-allenamento-vuota">Nessun ospite nella lista.</p>
        )}
      </section>
      <Modal
        title={editor?.id ? 'Modifica ospite' : 'Aggiungi ospite'}
        open={editor !== null}
        onCancel={() => setEditor(null)}
        onOk={() => form.submit()}
        okText={editor?.id ? 'Salva' : 'Aggiungi'}
        cancelText="Annulla"
        forceRender
      >
        <Form form={form} layout="vertical" onFinish={salva} requiredMark={false}>
          <Form.Item label="Nome" name="nome" rules={[{ required: true, whitespace: true, message: 'Inserisci il nome' }]}>
            <Input autoComplete="off" />
          </Form.Item>
          <Form.Item label="Cognome" name="cognome" rules={[{ required: true, whitespace: true, message: 'Inserisci il cognome' }]}>
            <Input autoComplete="off" />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
