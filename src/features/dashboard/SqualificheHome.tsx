import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Card, Tag } from 'antd'
import { RightOutlined, StopOutlined, WarningOutlined } from '@ant-design/icons'
import { useCollection } from '../../shared/hooks/useCollection'
import { calcolaDisciplina, descriviStato, regoleDi } from '../../lib/disciplina'

/** In home: chi salta la prossima partita e chi è diffidato. Nascosta se non c'è nessuno. */
export function SqualificheHome() {
  const partite = useCollection('partite')
  const giocatori = useCollection('giocatori')
  const tornei = useCollection('tornei')
  const disciplina = useCollection('disciplina')
  const regole = regoleDi(disciplina.items)
  const stati = useMemo(() => calcolaDisciplina(partite.items, regole), [partite.items, regole.diffidaGialli, regole.squalificaGialli, regole.giornateGialli, regole.giornateRosso]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!stati.length) return null

  const nomi = new Map(giocatori.items.map((g) => [g.id, `${g.cognome} ${g.nome}`.trim()]))
  // il nome della competizione serve solo se le partite ne usano più d'una
  const competizioni = new Set(partite.items.filter((p) => !p.amichevole).map((p) => p.torneoId ?? ''))
  const nomeTorneo = (id: string) => competizioni.size > 1 ? tornei.items.find((t) => t.id === id)?.nome ?? (id ? 'Competizione eliminata' : 'Senza competizione') : ''
  const squalificati = stati.filter((s) => s.rimanenti > 0).length

  return (
    <Card
      title={<span><StopOutlined aria-hidden="true" style={{ color: 'var(--rosso-testo)', marginRight: 8 }} />Squalifiche e diffide</span>}
      style={{ marginTop: 16 }}
      styles={{ body: { padding: '4px 0' } }}
      extra={<Link to="/impostazioni">Regole</Link>}
    >
      <ul className="squalifiche-home" aria-label={`${squalificati} squalificati, ${stati.length - squalificati} diffidati`}>
        {stati.map((s) => {
          const { etichetta, dettaglio } = descriviStato(s, regole)
          const squalificato = s.rimanenti > 0
          const torneo = nomeTorneo(s.competizione)
          return (
            <li key={s.competizione + s.giocatoreId}>
              <Link to={`/rosa/${s.giocatoreId}`} className="dafare-riga">
                <span className="dafare-icona" style={{ color: squalificato ? 'var(--rosso-testo)' : 'var(--ocra)' }}>
                  {squalificato ? <StopOutlined /> : <WarningOutlined />}
                </span>
                <span className="dafare-testo">
                  {nomi.get(s.giocatoreId) ?? 'Ex tesserato'}
                  <span className="dafare-dettaglio">{[torneo, dettaglio].filter(Boolean).join(' · ')}</span>
                </span>
                <Tag color={squalificato ? 'red' : 'orange'} style={{ marginInlineEnd: 0 }}>{etichetta}</Tag>
                <RightOutlined style={{ color: 'var(--testo-2)', fontSize: 12 }} />
              </Link>
            </li>
          )
        })}
      </ul>
    </Card>
  )
}
