import { Avatar, Button, Card, Collapse, List, Tag } from 'antd'
import { Link, useNavigate } from 'react-router-dom'
import { useCollection } from '../../shared/hooks/useCollection'
import { iniziali, formatData } from '../../lib/format'
import { categoriaStorica, LABEL_CATEGORIA } from '../../lib/categoria'
import { AzioneArchiviazione } from './AzioneArchiviazione'
import './ospitiAllenamento.css'

export function ArchivioGiocatori() {
  const navigate = useNavigate()
  const { items, update } = useCollection('giocatori', 'archiviati')
  if (!items.length) return null
  return <Card className="ospiti-allenamento rosa-archivio" size="small">
    <Collapse ghost defaultActiveKey={[]} items={[{
      key: 'archivio',
      label: `Giocatori archiviati · ${items.length}`,
      children: <section aria-label="Giocatori archiviati">
        <p>Non disponibili per le nuove attività. Lo storico e i dati rimangono salvati.</p>
        <List className="ospiti-allenamento-list" rowKey="id"
          dataSource={[...items].sort((a,b) => (a.cognome+' '+a.nome).localeCompare(b.cognome+' '+b.nome,'it'))}
          renderItem={g => {
            const dal = g.archiviazioni?.find(p => !p.al)?.dal
            return <List.Item className="ospiti-allenamento-row">
              <Link className="ospiti-allenamento-identita" to={`/rosa/${g.id}`}>
                <Avatar size={36} className="ospiti-allenamento-avatar">{iniziali(g)}</Avatar>
                <span className="ospiti-allenamento-name">
                  <span>{g.cognome} {g.nome}</span>
                  <Tag>{g.soloAllenamento ? 'Solo allenamento' : LABEL_CATEGORIA[categoriaStorica(g)]}</Tag>
                  {dal && <small>Dal {formatData(dal)}</small>}
                </span>
              </Link>
              <div className="ospiti-allenamento-azioni">
                <AzioneArchiviazione g={g} onCambia={patch => update(g.id, patch)} />
                <Button onClick={() => navigate(`/rosa/${g.id}`)}>Apri scheda</Button>
              </div>
            </List.Item>
          }} />
      </section>,
    }]} />
  </Card>
}
