import { useState } from 'react'
import { Alert, Button, Card, Input, Select, Space, Typography } from 'antd'
import { useManagement } from '../../management/useManagement'
import { records } from '../../core/storage/offline'
import { attendiScritture } from '../../core/sync/queue'
import { config } from '../../config'

type Section = { collection: string; season: string; count: number; revisione: string }
type Status = { copie: { slot: string; data: string }[]; automatico: boolean }
type Preview = { data: string; tabelle: Section[] }

export function BackupTabelle() {
  const { request } = useManagement()
  const [status, setStatus] = useState<Status>()
  const [slot, setSlot] = useState<string>()
  const [preview, setPreview] = useState<Preview>()
  const [selected, select] = useState<number>()
  const [confirmation, setConfirmation] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const table = selected === undefined ? undefined : preview?.tabelle[selected]

  async function run(operazione: string) {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await attendiScritture()
      if (config.offline && (await records('pending')).length)
        throw Error('Sincronizza le modifiche prima di continuare.')
      if (operazione === 'ripristina') {
        if (!table || confirmation !== 'RIPRISTINA') return
        await request('managementBackupUS', {
          operazione,
          slot,
          ...table,
          data: preview?.data,
          conferma: confirmation,
        })
        window.location.reload()
      } else {
        select(undefined)
        setConfirmation('')
        setPreview(undefined)
        if (operazione === 'vedi')
          setPreview(await request<Preview>('managementBackupUS', { operazione, slot }))
        else {
          setSlot(undefined)
          setStatus(await request<Status>('managementBackupUS', { operazione }))
        }
      }
    } catch (e) {
      setError(String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card title="Backup delle tabelle">
      <Space direction="vertical" style={{ width: '100%' }}>
        <Typography.Text>
          Copie delle tabelle di tutte le stagioni. Sono esclusi i file e il registro Management.
        </Typography.Text>
        <Button loading={busy} onClick={() => run('stato')}>
          Verifica copie
        </Button>
        {status && (
          <>
            <Space wrap>
              <Button disabled={busy} onClick={() => run('crea')}>
                Crea copia manuale
              </Button>
              <Button disabled={busy} onClick={() => run(status.automatico ? 'ferma' : 'attiva')}>
                {status.automatico ? 'Ferma backup giornaliero' : 'Attiva backup giornaliero'}
              </Button>
            </Space>
            <Select
              disabled={busy}
              style={{ width: '100%' }}
              placeholder="Scegli una copia"
              aria-label="Copia"
              value={slot}
              onChange={(v) => {
                setSlot(v)
                setPreview(undefined)
                select(undefined)
                setConfirmation('')
              }}
              options={status.copie.map((c) => ({
                value: c.slot,
                label: c.slot + ' · ' + new Date(c.data).toLocaleString('it'),
              }))}
            />
            <Button disabled={busy || !slot} onClick={() => run('vedi')}>
              Anteprima copia
            </Button>
          </>
        )}
        {preview && (
          <Select
            disabled={busy}
            style={{ width: '100%' }}
            aria-label="Tabella da ripristinare"
            placeholder="Scegli la tabella"
            value={selected}
            onChange={(v) => {
              select(v)
              setConfirmation('')
            }}
            options={preview.tabelle.map((t, i) => ({
              value: i,
              label: t.season + ' · ' + t.collection + ' (' + t.count + ')',
            }))}
          />
        )}
        {table && (
          <>
            <Alert
              type="warning"
              message={`Sostituirai tutta la tabella ${table.collection} di ${table.season} con ${table.count} righe. Verrà salvata una copia di sicurezza. Scrivi RIPRISTINA per confermare.`}
            />
            <Input
              aria-label="Conferma ripristino"
              value={confirmation}
              onChange={(e) => setConfirmation(e.target.value)}
            />
            <Button danger disabled={busy || confirmation !== 'RIPRISTINA'} onClick={() => run('ripristina')}>
              Ripristina tabella
            </Button>
          </>
        )}
        {error && <Alert type="error" message={error} />}
      </Space>
    </Card>
  )
}
