import { useState, lazy, Suspense } from 'react'
import { Button, Drawer, Empty, Input, Space, Typography } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { useData, useDataSyncVersion } from '../../data/DataProvider'
import { config } from '../../config'
import { navItems } from '../../app/nav'

const ArchivioLocale = lazy(() => import('./ArchivioLocale'))
const ArchivioDemo = lazy(() => import('./ArchivioDemo'))

export default function Strumenti() {
  const [aperto, setAperto] = useState(false)
  const [q, setQ] = useState('')
  const { getItems } = useData()
  const versione = useDataSyncVersion()
  const navigate = useNavigate()
  const ricerca = q.trim().toLocaleLowerCase('it')
  const voci: { label: string; to: string; movimentoId?: string }[] = []
  function aggiungi(base: string, label: string, id?: string) {
    if (voci.length >= 30 || !label.toLocaleLowerCase('it').includes(ricerca)) return
    const modulo = navItems.find((v) => v.to === base)
    if (modulo)
      voci.push({
        label: modulo.label + ' · ' + label,
        to: id && base !== '/conti' ? base + '/' + encodeURIComponent(id) : base,
        movimentoId: base === '/conti' ? id : undefined,
      })
  }
  if (aperto && ricerca.length >= 2) {
    for (const x of getItems('giocatori', 'storico')) aggiungi('/rosa', x.nome + ' ' + x.cognome, x.id)
    for (const x of getItems('partite')) aggiungi('/partite', x.avversario + ' ' + x.data, x.id)
    for (const x of getItems('liste')) aggiungi('/liste', x.nome, x.id)
    for (const x of getItems('conti')) aggiungi('/conti', x.descrizione + ' ' + x.data, x.id)
    for (const x of getItems('documenti')) aggiungi('/documenti', x.nome ?? '')
  }
  function chiudi() {
    setAperto(false)
    setQ('')
  }
  return (
    <>
      <Button icon={<SearchOutlined />} onClick={() => setAperto(true)} style={{ marginBottom: 12 }}>
        {config.demo ? 'Demo · Cerca e verifica' : config.offline ? 'Cerca e verifica' : 'Cerca nel gestionale'}
      </Button>
      <Drawer open={aperto} title="Cerca nel gestionale" onClose={chiudi} width="min(480px, 100vw)">
        <Space direction="vertical" style={{ width: '100%' }} size="middle">
          <Input.Search
            aria-label="Ricerca globale"
            allowClear
            placeholder="Nome, partita, lista, movimento o documento"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          {ricerca.length < 2 ? (
            <Typography.Text type="secondary">
              Scrivi almeno due caratteri. Verranno mostrati fino a 30 risultati.
            </Typography.Text>
          ) : !voci.length ? (
            <Empty description="Nessun risultato" />
          ) : (
            voci.map((v, i) => (
              <Button
                key={i}
                block
                style={{ height: 'auto', whiteSpace: 'normal', overflowWrap: 'anywhere' }}
                onClick={() => {
                  chiudi()
                  navigate(v.to, v.movimentoId ? { state: { movimentoId: v.movimentoId } } : {})
                }}
              >
                {v.label}
              </Button>
            ))
          )}
          {config.offline && aperto && <Suspense fallback="Apertura archivio…"><ArchivioLocale versione={versione} /></Suspense>}
          {config.demo && aperto && (
            <Suspense fallback="Apertura archivio…">
              <ArchivioDemo versione={versione} />
            </Suspense>
          )}
        </Space>
      </Drawer>
    </>
  )
}
