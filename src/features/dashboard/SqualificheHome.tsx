import { useSezioni } from '../../shared/hooks/useSezioni'
import { isArchiviato } from '../../lib/categoria'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Card, Collapse, Tag } from 'antd'
import { RightOutlined, StopOutlined, WarningOutlined } from '@ant-design/icons'
import { useCollection } from '../../shared/hooks/useCollection'
import { calcolaDisciplina, descriviStato, regoleDi, type StatoDisciplina } from '../../lib/disciplina'

/** In home: chi salta la prossima partita e chi è diffidato. Nascosta se non c'è nessuno. */
export function SqualificheHome() {
  const [aperte, salva] = useSezioni('disciplina')
  const partite = useCollection('partite')
  const giocatori = useCollection('giocatori', 'storico')
  const tornei = useCollection('tornei')
  const disciplina = useCollection('disciplina')
  const regole = regoleDi(disciplina.items)
  const stati = useMemo(() => calcolaDisciplina(partite.items, regole), [partite.items, regole.diffidaGialli, regole.squalificaGialli, regole.giornateGialli, regole.giornateRosso]) // eslint-disable-line react-hooks/exhaustive-deps
  if (!stati.length) return null

  const nomi = new Map(giocatori.items.map((g) => [g.id, `${g.cognome} ${g.nome}`.trim()]))
  // il nome della competizione serve solo se le partite ne usano più d'una
  const competizioni = new Set(partite.items.filter((p) => !p.amichevole).map((p) => p.torneoId ?? ''))
  const nomeTorneo = (id: string) => competizioni.size > 1 ? tornei.items.find((t) => t.id === id)?.nome ?? (id ? 'Competizione eliminata' : 'Senza competizione') : ''
  const archiviati = new Set(giocatori.items.filter(isArchiviato).map(g => g.id))
  const gruppi = [
    { key: 'squalificati', titolo: 'Squalificati', righe: stati.filter((s) => s.rimanenti > 0 && !archiviati.has(s.giocatoreId)) },
    { key: 'diffidati', titolo: 'Diffidati', righe: stati.filter((s) => s.rimanenti === 0 && !archiviati.has(s.giocatoreId)) },
  ].filter((g) => g.righe.length > 0)

  if (!gruppi.length) return null

  function elenco(titolo: string, righe: StatoDisciplina[]) {
    return (
      <ul className="squalifiche-home" aria-label={titolo}>
        {righe.map((s) => {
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
    )
  }

  return (
    <Card
      title={<span><StopOutlined aria-hidden="true" style={{ color: 'var(--rosso-testo)', marginRight: 8 }} />Squalifiche e diffide</span>}
      style={{ marginTop: 16 }}
      styles={{ body: { padding: '4px 0' } }}
      extra={<Link to="/impostazioni">Regole</Link>}
    >
      <Collapse ghost activeKey={[...aperte]} onChange={salva} className="disciplina-home" items={gruppi.map((g) => ({
        key: g.key,
        label: `${g.titolo} · ${g.righe.length}`,
        children: elenco(g.titolo, g.righe),
      }))} />
    </Card>
  )
}
