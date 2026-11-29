import { useEffect, useState } from 'react'
import { Alert, App, Button, Card, Modal, Radio, Space, Typography } from 'antd'
import { WalletOutlined } from '@ant-design/icons'
import { CampoEuro } from '../../components/CampoEuro'
import { useData } from '../../data/DataProvider'
import { formatEuro } from '../../lib/format'
import { useManagement } from '../../management/useManagement'
import type { Movimento } from '../../types'

const TIPI = [
  { id: 'giornaliero', label: 'Giornaliero' },
  { id: 'settimanale', label: 'Settimanale' },
  { id: 'manuale', label: 'Manuale' },
] as const

type Tipo = (typeof TIPI)[number]['id']
type StatoBackup = { automatici: boolean; copie: Partial<Record<Tipo, { data: string }>> }
type Anteprima = { revisione: string; saldo: number; aperti: number; totale: number }
const dataBackup = new Intl.DateTimeFormat('it-IT', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Rome' })

export function GestioneConti() {
  const { request } = useManagement()
  const { attendiConti, applicaContiConfermati } = useData()
  const { message, modal } = App.useApp()
  const [stato, setStato] = useState<StatoBackup>()
  const [errore, setErrore] = useState('')
  const [occupato, setOccupato] = useState(false)
  const [conferma, setConferma] = useState<{ azione: 'reset' | 'ripristino'; anteprima: Anteprima }>()
  const [saldo, setSaldo] = useState<number | null>(null)
  const [tipo, setTipo] = useState<Tipo>()

  useEffect(() => {
    let attivo = true
    void request<StatoBackup>('managementContiStatoBackup').then(
      (risposta) => { if (attivo) setStato(risposta) },
      (e: Error) => { if (attivo) setErrore(e.message) },
    )
    return () => { attivo = false }
  }, [request])

  async function esegui(operazione: () => Promise<void>) {
    setErrore('')
    setOccupato(true)
    try {
      await attendiConti()
      await operazione()
    } catch (e) {
      if (conferma) message.error((e as Error).message)
      else setErrore((e as Error).message)
    } finally {
      setOccupato(false)
    }
  }

  function aggiornaBackup(azione: string, esito: string) {
    return esegui(async () => {
      setStato(await request<StatoBackup>(azione))
      message.success(esito)
    })
  }

  function backupManuale() {
    const salva = () => aggiornaBackup('managementContiBackupManuale', 'Backup manuale salvato.')
    if (!stato?.copie?.manuale) { void salva(); return }
    modal.confirm({
      title: 'Sovrascrivere il backup manuale?',
      content: 'La nuova copia sostituirà il backup manuale precedente.',
      okText: 'Salva backup',
      cancelText: 'Annulla',
      onOk: salva,
    })
  }

  function apri(azione: 'reset' | 'ripristino') {
    return esegui(async () => {
      const copie = azione === 'ripristino' ? await request<StatoBackup>('managementContiStatoBackup') : stato
      if (copie) setStato(copie)
      const anteprima = await request<Anteprima>('managementContiAnteprima')
      setTipo(TIPI.find(({ id }) => copie?.copie?.[id])?.id)
      setSaldo(anteprima.saldo)
      setConferma({ azione, anteprima })
    })
  }

  const reset = conferma?.azione === 'reset'
  const copiaScelta = tipo && stato?.copie?.[tipo]

  function applica() {
    if (!conferma || (reset ? saldo === null : !copiaScelta)) return
    void esegui(async () => {
      const risultato = await request<{ items: Movimento[] }>(
        reset ? 'managementContiReset' : 'managementContiRipristina',
        { revisione: conferma.anteprima.revisione, saldo, tipo, dataBackup: copiaScelta ? copiaScelta.data : undefined },
      )
      applicaContiConfermati(risultato.items)
      setConferma(undefined)
      message.success(reset ? 'Conti azzerati. Saldo iniziale e insoluti aggiornati.' : 'Backup dei Conti ripristinato.')
    })
  }

  return (
    <Card title={<h2><WalletOutlined aria-hidden="true" /> Backup e reset Conti</h2>}>
      <Space direction="vertical" size="middle">
        {errore && <Alert type="error" showIcon message={errore} />}
        {stato && (
          <Space direction="vertical" size={4}>
            <Typography.Text strong>{stato.automatici ? 'Backup automatici attivi' : 'Backup automatici da attivare'}</Typography.Text>
            {TIPI.map(({ id, label }) => {
              const copia = stato.copie?.[id]
              return <Typography.Text key={id} type="secondary">{label} · {copia ? dataBackup.format(new Date(copia.data)) : 'Nessuna copia'}</Typography.Text>
            })}
          </Space>
        )}
        <Space wrap>
          {stato && !stato.automatici && (
            <Button disabled={occupato} onClick={() => void aggiornaBackup('managementContiAttivaBackup', 'Backup giornaliero e settimanale attivati.')}>
              Attiva backup automatici
            </Button>
          )}
          <Button disabled={occupato || !stato} onClick={backupManuale}>Esegui backup ora</Button>
          <Button disabled={occupato || !stato} onClick={() => void apri('ripristino')}>Ripristina Conti</Button>
          <Button danger disabled={occupato || !stato} onClick={() => void apri('reset')}>Reset Conti</Button>
          {!stato && errore && (
            <Button disabled={occupato} onClick={() => void esegui(async () => setStato(await request<StatoBackup>('managementContiStatoBackup')))}>
              Riprova
            </Button>
          )}
        </Space>
      </Space>
      <Modal
        title={reset ? 'Conferma reset dei Conti' : 'Ripristina Conti da backup'}
        open={!!conferma}
        onCancel={() => setConferma(undefined)}
        onOk={applica}
        okText={reset ? 'Reset Conti' : 'Ripristina copia'}
        okButtonProps={{ danger: true, disabled: reset ? saldo === null : !copiaScelta }}
        cancelText="Annulla"
        confirmLoading={occupato}
        cancelButtonProps={{ disabled: occupato }}
        closable={!occupato}
        maskClosable={!occupato}
        keyboard={!occupato}
      >
        {conferma && (reset ? (
          <Space direction="vertical" style={{ width: '100%' }}>
            <Alert type="warning" showIcon message={`Verranno rimossi ${conferma.anteprima.totale - conferma.anteprima.aperti} movimenti saldati. Resteranno ${conferma.anteprima.aperti} movimenti da incassare o da pagare.`} />
            <Typography.Text>Saldo attuale {formatEuro(conferma.anteprima.saldo)}</Typography.Text>
            <label htmlFor="conti-saldo-reset">Saldo da cui ripartire</label>
            <CampoEuro id="conti-saldo-reset" min={undefined} value={saldo} onChange={setSaldo} />
          </Space>
        ) : (
          <Space direction="vertical">
            <Alert type="warning" showIcon message="La copia selezionata sostituirà tutti i movimenti attuali dei Conti." />
            <Radio.Group aria-label="Copia da ripristinare" value={tipo} onChange={(e) => setTipo(e.target.value as Tipo)}>
              <Space direction="vertical">
                {TIPI.map(({ id, label }) => {
                  const copia = stato?.copie?.[id]
                  return <Radio key={id} value={id} disabled={!copia}>{label} · {copia ? dataBackup.format(new Date(copia.data)) : 'Nessuna copia'}</Radio>
                })}
              </Space>
            </Radio.Group>
          </Space>
        ))}
      </Modal>
    </Card>
  )
}
