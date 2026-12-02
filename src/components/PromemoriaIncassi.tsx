import { List, Typography } from 'antd'
import { Link } from 'react-router-dom'
import { useCollection } from '../hooks/useCollection'
import { formatEuro } from '../lib/format'
import { residuo, type Partecipante, type Servizio } from '../lib/incassiServizi'

export function usePromemoriaIncassi() {
  const { items: servizi } = useCollection<Servizio>('serviziIncasso')
  const { items: persone } = useCollection<Partecipante>('partecipantiIncasso')
  const perId = new Map(servizi.map((servizio) => [servizio.id, servizio]))
  const saldi = persone.flatMap((persona) => {
    const servizio = perId.get(persona.servizioId)
    const importo = residuo(persona)
    return servizio && importo > 0 ? [{ persona, servizio, importo }] : []
  }).sort((a, b) => a.servizio.nome.localeCompare(b.servizio.nome, 'it') || a.persona.nome.localeCompare(b.persona.nome, 'it'))

  return (['incasso', 'pagamento'] as const).flatMap((direzione) => {
    const righe = saldi.filter(({ servizio }) => (servizio.direzione ?? 'incasso') === direzione)
    if (!righe.length) return []
    const titolo = direzione === 'incasso' ? 'Da incassare per servizio' : 'Da pagare per servizio'
    const totale = formatEuro(righe.reduce((somma, riga) => somma + riga.importo, 0) / 100)
    return [{
      key: direzione,
      label: <><Typography.Text strong>{titolo}</Typography.Text> · {totale} ({righe.length})</>,
      children: <List size="small" rowKey={({ persona }) => persona.id} dataSource={righe}
        pagination={righe.length > 5 ? { pageSize: 5, size: 'small', simple: true } : false}
        renderItem={({ persona, servizio, importo }) => (
          <List.Item className="dafare-saldo">
            <Link to={'/incassi/' + servizio.id}>
              {persona.nome}<span className="dafare-dettaglio">{servizio.nome}</span>
            </Link>
            <Typography.Text strong>{formatEuro(importo / 100)}</Typography.Text>
          </List.Item>
        )} />,
    }]
  })
}
