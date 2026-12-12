import { useEffect, useState } from 'react'
import { App, Button, Divider, Empty, Popconfirm, Select, Space, Typography } from 'antd'
import { records, discard } from '../../core/storage/offline'
import { annullaModifica, sincronizzaCoda } from '../../core/api/driveStore'
import { useSeason } from '../../season/SeasonContext'

type Entries = Awaited<ReturnType<typeof records>>
export default function ArchivioLocale({ versione }: { versione: number }) {
  const { attiva } = useSeason()
  const { message } = App.useApp()
  const [pending, setPending] = useState<Entries>([])
  const [history, setHistory] = useState<Entries>([])
  const [view,setView] = useState('pending')
  const [busy,setBusy] = useState(false)
  useEffect(() => {
    let active = true
    const load = () => Promise.all([records('pending'),records('history')]).then(([queue,past]) => {
      if (active) { setPending(queue); setHistory(past.reverse()) }
    }).catch(() => { if (active) message.error('Impossibile leggere l’archivio locale') })
    void load()
    window.addEventListener('us-sync',load)
    return () => { active = false; window.removeEventListener('us-sync',load) }
  }, [message])
  async function run(task: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    try { await task(); window.location.reload() }
    catch (e) { message.error(String(e)); setBusy(false) }
  }
  const visible = view === 'pending' ? pending : history.filter(e => view === 'history' || e.action === 'deleteChecked')
  return <>
    <Divider>Sincronizzazione</Divider>
    <Typography.Paragraph>{navigator.onLine ? 'Online' : 'Offline'} · {attiva} · Aggiornamenti {versione} · In attesa {pending.length}</Typography.Paragraph>
    <Typography.Paragraph>Ultime 100 modifiche confermate su questo dispositivo. Il ripristino agisce su una sola riga e verifica la versione sul Drive.</Typography.Paragraph>
    <Select aria-label="Registro" style={{width:'100%'}} value={view} onChange={setView} options={[
      {value:'pending',label:'In attesa'}, {value:'history',label:'Cronologia'}, {value:'deleted',label:'Cestino'},
    ]} />
    {pending.length > 0 && <Button disabled={!navigator.onLine} loading={busy} onClick={() => run(() => sincronizzaCoda(true))}>Riprova sincronizzazione</Button>}
    {!visible.length && <Empty description="Nessuna modifica" />}
    {visible.map(e => <div key={e.requestId} style={{ overflowWrap:'anywhere' }}>
      <strong>{e.collection} · {e.season}</strong> · {new Date(e.created).toLocaleString('it')}
      <p>{e.action === 'deleteChecked' ? 'Eliminazione' : e.atteso ? 'Modifica' : 'Creazione'} · {e.id || e.record?.id}</p>
      {e.issue && <Typography.Paragraph type="danger">{e.issue}</Typography.Paragraph>}
      <Space wrap>
        {view === 'pending' ? <Popconfirm title="Scartare questa richiesta locale senza inviarla?" okText="Scarta" cancelText="Annulla" onConfirm={() => run(() => discard(e.requestId))}>
          <Button danger disabled={busy}>Scarta</Button>
        </Popconfirm> : <Popconfirm title={e.atteso ? 'Ripristinare la versione precedente?' : 'Annullare la creazione eliminando la riga?'} okText="Conferma" cancelText="Annulla" onConfirm={() => run(() => annullaModifica(e))}>
          <Button disabled={busy || !!pending.length || !navigator.onLine}>{e.atteso ? 'Ripristina' : 'Annulla creazione'}</Button>
        </Popconfirm>}
      </Space>
    </div>)}
  </>
}
