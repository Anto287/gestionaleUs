import { useState } from 'react'
import { Alert, Button, Card, Popconfirm, Select, Space, Typography } from 'antd'
import { useManagement } from '../../management/useManagement'
import { useCollection } from '../../shared/hooks/useCollection'

export function AccessiTesserati({ season }: { season: string }) {
  const { request } = useManagement()
  const { items } = useCollection('giocatori')
  const [id, select] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [code, setCode] = useState('')
  const [notice, setNotice] = useState('')
  const link = location.origin + location.pathname + '#/tesserati'
  async function run(operazione: string) {
    if (!id || busy) return
    setBusy(true)
    setCode('')
    setNotice('')
    try {
      const r = await request<{ codice?: string }>('managementTesserati', { operazione, id, season })
      if (r.codice) setCode(r.codice)
      else setNotice('Accesso revocato.')
    } catch {
      setNotice('Operazione non riuscita. Verifica la rosa, la sessione e la versione di Apps Script.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card title={<h2>Accessi tesserati</h2>}>
      <p>{season} · Sola lettura per 90 giorni. Invia il codice in privato solo al titolare.</p>
      <Select
        style={{ width: '100%' }}
        aria-label="Tesserato"
        showSearch
        optionFilterProp="label"
        placeholder="Scegli un giocatore"
        disabled={busy}
        value={id}
        onChange={(v) => {
          select(v)
          setCode('')
          setNotice('')
        }}
        options={items
          .filter(
            (g) => !g.soloAllenamento && (!g.categoria || ['giocatore', 'entrambi'].includes(g.categoria)),
          )
          .map((g) => ({
            value: g.id,
            label: g.cognome + ' ' + g.nome + (g.numeroMaglia ? ' · ' + g.numeroMaglia : ''),
          }))}
      />
      <Space wrap style={{ marginBlock: 12 }}>
        <Popconfirm title="Sostituire il codice precedente?" onConfirm={() => run('crea')} okText="Genera">
          <Button type="primary" disabled={!id || busy}>
            Genera codice
          </Button>
        </Popconfirm>
        <Popconfirm title="Revocare l’accesso?" onConfirm={() => run('revoca')} okText="Revoca">
          <Button danger disabled={!id || busy}>
            Revoca
          </Button>
        </Popconfirm>
      </Space>
      {notice && <Alert message={notice} />}
      {code && (
        <div style={{ overflowWrap: 'anywhere' }}>
          <p>Salva il codice ora. Non sarà più visibile alla chiusura.</p>
          <Typography.Paragraph copyable>{link}</Typography.Paragraph>
          <Typography.Paragraph copyable>{code}</Typography.Paragraph>
          <Button onClick={() => setCode('')}>Nascondi codice</Button>
        </div>
      )}
    </Card>
  )
}
