import { useEffect, useState } from 'react'
import { Alert, Card, Col, List, Row, Skeleton, Statistic, Typography } from 'antd'
import { useManagement } from '../../management/useManagement'
import { ListaSezione } from '../../shared/ui/ListaSezione'

type Accesso = { id: string; data: string; azione: string; giocatore: string; deviceId: string }
type Dati = {
  totale: number
  campione: number
  aperture: number
  tesserati: number
  admin: number
  ultimi: Accesso[]
}

export function Riepilogo({ nome, inattivi }: { nome: (id: string) => string; inattivi: number }) {
  const { request } = useManagement()
  const [dati, setDati] = useState<Dati>()
  const [errore, setErrore] = useState(false)
  useEffect(() => {
    let attivo = true
    void request<Dati>('managementOverview').then((r) => {
      if (!attivo) return
      if (Array.isArray(r.ultimi)) setDati(r)
      else setErrore(true)
    }).catch(() => { if (attivo) setErrore(true) })
    return () => { attivo = false }
  }, [request])

  if (errore) return <Alert showIcon type="warning" message="Riepilogo non disponibile" description="Premi Aggiorna. Se il problema persiste, controlla la versione di Apps Script." />
  if (!dati) return <Skeleton active />
  const valori = [
    { titolo: 'Aperture app', valore: dati.aperture },
    { titolo: 'Ingressi tesserati', valore: dati.tesserati },
    { titolo: 'Accessi Management', valore: dati.admin },
    { titolo: 'Dispositivi inattivi da oltre 90 giorni', valore: inattivi },
  ]
  return <>
    <Typography.Paragraph type="secondary">
      I conteggi degli accessi riguardano le ultime {dati.campione} attività su {dati.totale} nel registro.
      Lo stesso utente può entrare più volte.
    </Typography.Paragraph>
    <Row gutter={[12, 12]}>
      {valori.map(({ titolo, valore }) => <Col key={titolo} xs={12} lg={6}>
        <Card size="small" style={{ height: '100%', overflowWrap: 'anywhere' }}>
          <Statistic title={titolo} value={valore} />
        </Card>
      </Col>)}
    </Row>
    <ListaSezione nome="Ultimi accessi" totale={dati.ultimi.length}>
      <List dataSource={dati.ultimi} rowKey="id" locale={{ emptyText: 'Nessun accesso tra le attività recenti' }}
        renderItem={(a) => <List.Item>
          <List.Item.Meta title={a.giocatore || nome(a.deviceId)}
            description={a.azione + ' · ' + new Date(a.data).toLocaleString('it-IT', { timeZone: 'Europe/Rome' })} />
        </List.Item>} />
    </ListaSezione>
  </>
}
