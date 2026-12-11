import { useState } from 'react'
import {
AutoComplete,
Button,
Card,
Checkbox,Form,Input,
InputNumber,
Modal,Segmented,Space,Typography,
Upload
} from 'antd'
import {
PaperClipOutlined,UploadOutlined
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { CampoEuro } from '../../shared/ui/CampoEuro'
import { DataPicker,propsCampoData } from '../../shared/ui/DataPicker'
import { contoSpesa,fraseConto } from '../../lib/spesa'
import { formatEuro,oggiIso } from '../../lib/format'
import type { SpesaCondivisa } from '../../types'

const { Text, Paragraph } = Typography
type Bozza = Pick<
  SpesaCondivisa,
  'data' | 'descrizione' | 'societa' | 'importo' | 'anticipataDa' | 'percentuale' | 'categoria' | 'note'
>

/** Colore del conguaglio: verde se entra, rosso se esce. */
export function coloreConto(dovuto: number): string | undefined {
  if (dovuto > 0) return 'var(--verde)'
  if (dovuto < 0) return 'var(--rosso-testo)'
  return undefined
}
/** Il modale con cui si inserisce o si corregge una spesa condivisa. */
export function ModaleSpesa({
  form,
  aperto,
  inModifica,
  salvando,
  scontrino,
  opzioniCategoria,
  societaNote,
  onScontrino,
  onChiudi,
  onSalva,
}: {
  form: ReturnType<typeof Form.useForm<Bozza>>[0]
  aperto: boolean
  inModifica: SpesaCondivisa | null
  salvando: boolean
  scontrino: File | null
  opzioniCategoria: { value: string }[]
  societaNote: string[]
  onScontrino: (f: File | null) => void
  onChiudi: () => void
  onSalva: (v: Bozza) => void
}) {
  const importo = Form.useWatch('importo', form)
  const percentuale = Form.useWatch('percentuale', form)
  const anticipataDa = Form.useWatch('anticipataDa', form)
  const societa = Form.useWatch('societa', form)

  const finta: SpesaCondivisa = {
    id: '',
    data: '',
    descrizione: '',
    societa: societa?.trim() || 'loro',
    importo: Number(importo) || 0,
    anticipataDa: anticipataDa ?? 'noi',
    // se il campo è vuoto contoSpesa assume metà per uno
    percentuale: Number(percentuale),
  }
  const conto = contoSpesa(finta)

  return (
    <Modal
      title={inModifica ? 'Modifica spesa condivisa' : 'Nuova spesa condivisa'}
      open={aperto}
      onCancel={onChiudi}
      onOk={() => form.submit()}
      okText={inModifica ? 'Salva' : 'Registra'}
      okButtonProps={{ loading: salvando }}
      cancelText="Annulla"
      maskClosable={false}
      forceRender
    >
      <Form form={form} layout="vertical" onFinish={onSalva} requiredMark={false}>
        <Form.Item
          label="Data della spesa"
          name="data"
          rules={[{ required: true, message: 'Scegli la data' }]}
          {...propsCampoData}
        >
          <DataPicker />
        </Form.Item>
        <Form.Item
          label="Descrizione"
          name="descrizione"
          rules={[{ required: true, message: 'Scrivi di che spesa si tratta' }]}
        >
          <Input placeholder="es. Gasolio caldaia spogliatoi" autoComplete="off" />
        </Form.Item>
        <Form.Item
          label="Con quale società"
          name="societa"
          rules={[{ required: true, message: 'Scrivi con chi è divisa' }]}
        >
          <AutoComplete
            options={societaNote.map((s) => ({ value: s }))}
            placeholder="es. Polisportiva Pievepelago"
            filterOption={(input, opt) =>
              String(opt?.value ?? '').toLowerCase().includes(input.toLowerCase())
            }
          />
        </Form.Item>
        <Form.Item
          label="Spesa totale (€)"
          name="importo"
          rules={[{ required: true, message: 'Inserisci quanto è costata in tutto' }]}
        >
          <CampoEuro />
        </Form.Item>
        <Form.Item label="Chi ha anticipato i soldi" name="anticipataDa">
          <Segmented
            block
            options={[
              { value: 'noi', label: 'Noi' },
              { value: 'loro', label: societa?.trim() || "L'altra società" },
            ]}
          />
        </Form.Item>
        <Form.Item
          label="Percentuale a carico nostro (%)"
          name="percentuale"
          rules={[{ required: true, message: 'Inserisci la percentuale' }]}
        >
          <InputNumber min={0} max={100} step={1} style={{ width: '100%' }} />
        </Form.Item>
        <Space size={6} wrap style={{ marginTop: -12, marginBottom: 16 }}>
          <Text type="secondary">Al volo:</Text>
          {[50, 33, 25, 75, 100].map((p) => (
            <Button key={p} size="small" onClick={() => form.setFieldValue('percentuale', p)}>
              {p}%
            </Button>
          ))}
        </Space>

        <Card size="small" style={{ marginBottom: 16, background: 'var(--panna)' }}>
          <Paragraph style={{ marginBottom: 4 }}>
            A carico nostro <b>{formatEuro(conto.nostra)}</b> · a carico loro{' '}
            <b>{formatEuro(conto.loro)}</b>
          </Paragraph>
          <Text strong style={{ color: coloreConto(conto.dovuto) }}>
            {fraseConto(finta)}
          </Text>
        </Card>

        <Form.Item label="Categoria (facoltativa)" name="categoria">
          <AutoComplete
            options={opzioniCategoria}
            placeholder="es. Manutenzione, Utenze…"
            allowClear
            filterOption={(input, opt) =>
              String(opt?.value ?? '').toLowerCase().includes(input.toLowerCase())
            }
          />
        </Form.Item>
        <Form.Item label="Note (facoltative)" name="note">
          <Input.TextArea rows={2} placeholder="dettagli, accordi presi…" />
        </Form.Item>

        <Form.Item label="Scontrino o fattura (facoltativo)">
          <Space wrap>
            <Upload
              accept="image/*,application/pdf"
              showUploadList={false}
              beforeUpload={(f) => {
                onScontrino(f as unknown as File)
                return false
              }}
            >
              <Button icon={<UploadOutlined />}>{scontrino ? 'Cambia file' : 'Scegli o scatta'}</Button>
            </Upload>
            {scontrino && (
              <Button type="text" danger onClick={() => onScontrino(null)}>
                Togli
              </Button>
            )}
          </Space>
          {scontrino ? (
            <div style={{ marginTop: 8 }}>
              <Text type="secondary">Verrà caricato in Documenti: </Text>
              <Text code>{scontrino.name}</Text>
            </div>
          ) : (
            inModifica?.scontrino && (
              <div style={{ marginTop: 8 }}>
                <PaperClipOutlined /> <Text type="secondary">{inModifica.scontrino.nome}</Text>
              </div>
            )
          )}
        </Form.Item>
      </Form>
    </Modal>
  )
}

/** Chiusura del conto: data del saldo e movimento gemello nei Conti. */
export function ModaleSaldo({
  spesa,
  onChiudi,
  onConferma,
}: {
  spesa: SpesaCondivisa | null
  onChiudi: () => void
  onConferma: (s: SpesaCondivisa, data: string, registra: boolean) => void
}) {
  const [data, setData] = useState(oggiIso())
  const [registra, setRegistra] = useState(true)

  const conto = spesa ? contoSpesa(spesa) : null
  const movimento = conto && conto.dovuto > 0 ? 'entrata' : 'uscita'

  return (
    <Modal
      title="Segnare la spesa come saldata?"
      open={!!spesa}
      onCancel={onChiudi}
      onOk={() => spesa && onConferma(spesa, data, registra)}
      okText="Sì, è saldata"
      cancelText="Annulla"
      afterOpenChange={(aperto) => {
        if (aperto) {
          setData(oggiIso())
          setRegistra(true)
        }
      }}
      destroyOnHidden
    >
      {spesa && conto && (
        <>
          <Paragraph>
            <b>{spesa.descrizione}</b> — {fraseConto(spesa)}.
          </Paragraph>
          <Form layout="vertical">
            <Form.Item label="Quando è stato chiuso il conto">
              <DataPicker
                value={data ? dayjs(data) : undefined}
                onChange={(d) => setData(d ? d.format('YYYY-MM-DD') : oggiIso())}
              />
            </Form.Item>
            <Checkbox checked={registra} onChange={(e) => setRegistra(e.target.checked)}>
              Registra anche nei Conti{' '}
              {Math.abs(conto.dovuto) >= 0.005 && (
                <Text type="secondary">
                  ({movimento} di {formatEuro(Math.abs(conto.dovuto))})
                </Text>
              )}
            </Checkbox>
          </Form>
        </>
      )}
    </Modal>
  )
}
