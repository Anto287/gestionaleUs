import { useEffect } from 'react'
import { App, Button, Card, Form, InputNumber, Typography } from 'antd'
import { StopOutlined } from '@ant-design/icons'
import { useCollection } from '../../shared/hooks/useCollection'
import { regoleDi, type Regole } from '../../lib/disciplina'

const { Text } = Typography

const campi: { name: keyof Regole; label: string; aiuto: string; min: number }[] = [
  { name: 'diffidaGialli', label: 'Diffida dopo', aiuto: 'gialli (0 = nessuna diffida)', min: 0 },
  { name: 'squalificaGialli', label: 'Squalifica dopo', aiuto: 'gialli (0 = mai per somma di gialli)', min: 0 },
  { name: 'giornateGialli', label: 'Squalifica per somma di gialli', aiuto: 'giornate', min: 0 },
  { name: 'giornateRosso', label: 'Squalifica per espulsione', aiuto: 'giornate predefinite, modificabili nella partita', min: 0 },
]

/** Soglie di diffida e squalifica della stagione: valgono per la home, le partite e la formazione. */
export function RegoleSqualifiche() {
  const { message } = App.useApp()
  const disciplina = useCollection('disciplina')
  const [form] = Form.useForm<Regole>()
  const salvate = disciplina.items[0]
  const regole = regoleDi(disciplina.items)

  useEffect(() => {
    form.resetFields()
    form.setFieldsValue(regole)
    // i valori cambiano solo quando arrivano regole diverse dal Drive
  }, [form, regole.diffidaGialli, regole.squalificaGialli, regole.giornateGialli, regole.giornateRosso]) // eslint-disable-line react-hooks/exhaustive-deps

  function salva(v: Regole) {
    const dati = { diffidaGialli: v.diffidaGialli, squalificaGialli: v.squalificaGialli, giornateGialli: v.giornateGialli, giornateRosso: v.giornateRosso }
    if (salvate) disciplina.update(salvate.id, dati)
    else disciplina.add(dati)
    message.success('Regole di squalifica salvate')
  }

  return (
    <Card title={<h2><StopOutlined aria-hidden="true" /> Squalifiche e diffide</h2>}>
      <Text type="secondary">
        Diffide e squalifiche si calcolano dai cartellini segnati nelle partite ufficiali, separatamente per competizione.
        Dopo una squalifica per somma di gialli il conto riparte da zero; il giallo preso nella stessa partita di un rosso non si somma.
      </Text>
      <Form form={form} layout="vertical" requiredMark={false} onFinish={salva} className="regole-squalifiche" style={{ marginTop: 16 }}>
        {campi.map((c) => (
          <Form.Item
            key={c.name}
            name={c.name}
            label={c.label}
            extra={c.aiuto}
            dependencies={c.name === 'squalificaGialli' ? ['diffidaGialli'] : undefined}
            rules={[
              { required: true, type: 'integer', min: c.min, max: 99, message: 'Inserisci un numero intero da 0 a 99' },
              ...(c.name === 'squalificaGialli' ? [({ getFieldValue }: { getFieldValue: (n: string) => unknown }) => ({
                validator: (_: unknown, valore: number) => {
                  const diffida = Number(getFieldValue('diffidaGialli'))
                  return valore > 0 && diffida > 0 && diffida >= valore
                    ? Promise.reject(new Error('La squalifica deve arrivare dopo la diffida'))
                    : Promise.resolve()
                },
              })] : []),
            ]}
          >
            <InputNumber min={0} max={99} precision={0} inputMode="numeric" aria-label={c.label} style={{ width: 120 }} />
          </Form.Item>
        ))}
        <Button type="primary" htmlType="submit">Salva regole</Button>
      </Form>
    </Card>
  )
}
