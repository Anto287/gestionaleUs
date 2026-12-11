import { useEffect, useState } from 'react'
import { App, Button, Divider, Popconfirm, Space, Typography } from 'antd'
import { cronologia, inAttesa, ripristina, type Versione } from '../../core/storage/journal'
import { StatCard } from '../../shared/ui/StatCard'
import { HistoryOutlined } from '@ant-design/icons'

export default function ArchivioDemo({ versione }: { versione: number }) {
  const [voci, setVoci] = useState<Versione[]>([])
  const [errore, setErrore] = useState(false)
  const [cestino, setCestino] = useState(false)
  const { message } = App.useApp()
  useEffect(() => {
    let attivo = true
    const leggi = () =>
      cronologia()
        .then((dati) => {
          if (attivo) {
            setVoci(dati)
            setErrore(false)
          }
        })
        .catch(() => {
          if (attivo) setErrore(true)
        })
    void leggi()
    window.addEventListener('demo-archivio', leggi)
    return () => {
      attivo = false
      window.removeEventListener('demo-archivio', leggi)
    }
  }, [])
  const visibili = voci.filter((v) => !cestino || v.prima.some((x) => !v.dopo.some((y) => x.id === y.id)))
  return (
    <>
      <Divider>Diagnostica demo</Divider>
      <StatCard
        icona={<HistoryOutlined />}
        titolo="Versioni locali"
        valore={voci.length}
        sotto={
          errore ? 'Archivio non disponibile' : `In attesa: ${inAttesa().length} · Aggiornamenti: ${versione}`
        }
      />
      <Typography.Paragraph>
        Drive disattivato. La demo conserva le ultime 50 modifiche alle tabelle su questo browser. Il
        ripristino riguarda l’intera tabella.
      </Typography.Paragraph>
      <Button onClick={() => setCestino(!cestino)}>{cestino ? 'Tutta la cronologia' : 'Cestino'}</Button>
      {!visibili.length && <p>Nessuna modifica da mostrare.</p>}
      {visibili.map((v) => (
        <Space key={v.id} wrap style={{ marginTop: 16 }}>
          <span style={{ overflowWrap: 'anywhere' }}>
            {v.chiave} · {new Date(v.data).toLocaleString('it')}
          </span>
          <Popconfirm
            title="Ripristinare la tabella e ricaricare la demo?"
            okText="Ripristina"
            cancelText="Annulla"
            onConfirm={() => {
              try {
                ripristina(v)
                window.location.reload()
              } catch (e) {
                message.error(String(e))
              }
            }}
          >
            <Button size="small">Ripristina</Button>
          </Popconfirm>
        </Space>
      ))}
    </>
  )
}
