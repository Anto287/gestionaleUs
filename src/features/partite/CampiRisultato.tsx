import { Col, Form, InputNumber, Row, Select } from 'antd'
import { GOL_TAVOLINO, type SceltaRisultato } from '../../lib/partita'

const OPZIONI: { value: SceltaRisultato; label: string }[] = [
  { value: 'campo', label: 'Sul campo' },
  { value: 'vinta', label: 'Vittoria a tavolino' },
  { value: 'persa', label: 'Sconfitta a tavolino' },
]

/**
 * Esito e punteggio di una partita giocata, uguali in tutti i moduli partita.
 * Scegliendo "a tavolino" il punteggio diventa 3-0 o 0-3, modificabile se il
 * giudice sportivo ne assegna un altro. `minGolFatti` (marcatori e assist già
 * segnati) vale solo per i risultati del campo.
 */
export function CampiRisultato({ minGolFatti = 0 }: { minGolFatti?: number }) {
  const form = Form.useFormInstance()
  const scelta = (Form.useWatch('tavolino', form) as SceltaRisultato | undefined) ?? 'campo'

  function cambia(v: SceltaRisultato) {
    if (v === 'vinta') form.setFieldsValue({ golFatti: GOL_TAVOLINO, golSubiti: 0 })
    if (v === 'persa') form.setFieldsValue({ golFatti: 0, golSubiti: GOL_TAVOLINO })
    void form.validateFields(['golFatti', 'golSubiti']).catch(() => undefined)
  }

  const coerente = () => {
    const fatti = form.getFieldValue('golFatti') ?? 0
    const subiti = form.getFieldValue('golSubiti') ?? 0
    // letto dal modulo, non dal render: subito dopo il cambio la scelta è già aggiornata
    const ora = (form.getFieldValue('tavolino') as SceltaRisultato | undefined) ?? 'campo'
    if (ora === 'vinta' && fatti <= subiti)
      return Promise.reject(new Error('A tavolino vinta: i gol fatti devono superare quelli subiti'))
    if (ora === 'persa' && fatti >= subiti)
      return Promise.reject(new Error('A tavolino persa: i gol subiti devono superare quelli fatti'))
    if (ora === 'campo' && fatti < minGolFatti)
      return Promise.reject(new Error(`Fra marcatori e assist ne risultano già ${minGolFatti}: correggi prima quelli`))
    return Promise.resolve()
  }

  return (
    <>
      <Form.Item
        label="Risultato"
        name="tavolino"
        extra={scelta !== 'campo' ? 'Punteggio assegnato dal giudice sportivo: di solito 3-0, modificabile.' : undefined}
      >
        <Select options={OPZIONI} onChange={cambia} />
      </Form.Item>
      <Row gutter={12}>
        <Col span={12}>
          <Form.Item label="Gol fatti" name="golFatti" dependencies={['tavolino', 'golSubiti']} rules={[{ validator: coerente }]}>
            <InputNumber min={0} precision={0} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
        <Col span={12}>
          <Form.Item label="Gol subiti" name="golSubiti">
            <InputNumber min={0} precision={0} style={{ width: '100%' }} />
          </Form.Item>
        </Col>
      </Row>
    </>
  )
}
