import { useSezioni } from '../../shared/hooks/useSezioni'
import { Avatar, Button, Card, Collapse, List, Tag } from 'antd'
import { Link } from 'react-router-dom'
import { useCollection } from '../../shared/hooks/useCollection'
import { iniziali, formatData } from '../../lib/format'
import { categoriaStorica, LABEL_CATEGORIA } from '../../lib/categoria'
import { AzioneArchiviazione } from './AzioneArchiviazione'
import './ospitiAllenamento.css'

export function ArchivioGiocatori() {
  const [aperte, salva] = useSezioni('archivio')
  const { items, update } = useCollection('giocatori', 'archiviati')
  if (!items.length) return null
  return <Card className="ospiti-allenamento" size="small">
    <Collapse ghost activeKey={[...aperte]} onChange={salva} items={[{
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
                <span className="ospiti-allenamento-name">{g.cognome} {g.nome} <Tag>{g.soloAllenamento ? 'Solo allenamento' : LABEL_CATEGORIA[categoriaStorica(g)]}</Tag>{dal && <small style={{display:'block'}}>Dal {formatData(dal)}</small>}</span>
              </Link>
              <div className="ospiti-allenamento-azioni">
                <AzioneArchiviazione g={g} onCambia={patch => update(g.id, patch)} />
                <Link to={`/rosa/${g.id}`}><Button>Apri scheda</Button></Link>
              </div>
            </List.Item>
          }} />
      </section>,
    }]} />
  </Card>
}
