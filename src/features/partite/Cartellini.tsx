import { useState } from 'react'
import { Button, Card, InputNumber, Select, Tag, Typography } from 'antd'
import { CloseOutlined } from '@ant-design/icons'
import { isDirigente, isGiocatore } from '../../lib/categoria'
import type { Distinta, Giocatore, Partita } from '../../types'
import { chiaveGara } from '../../lib/partita'
import { useCollection } from '../../shared/hooks/useCollection'
import { giornateEspulsione, regoleDi } from '../../lib/disciplina'

/** La mappa delle giornate senza un giocatore (undefined se resta vuota). */
function senza(mappa: Record<string, number> | undefined, id: string) {
  if (!mappa) return undefined
  const { [id]: _tolto, ...resto } = mappa
  return Object.keys(resto).length ? resto : undefined
}

const tipi = [
  { campo: 'ammoniti', colore: 'giallo', azione: 'Ammonisci', nome: 'Ammonizione' },
  { campo: 'espulsi', colore: 'rosso', azione: 'Espelli', nome: 'Espulsione' },
] as const

export function Cartellini({ partita, rosa, distinte, onChange }: {
  partita: Partita
  rosa: Giocatore[]
  distinte: Distinta[]
  onChange: (patch: Partial<Partita>) => void
}) {
  const [persona, setPersona] = useState<string>()
  const regole = regoleDi(useCollection('disciplina').items)
  const gara = chiaveGara(partita.data, partita.avversario)
  const distinta = distinte.filter((d) => d.data && d.avversario && chiaveGara(d.data, d.avversario) === gara)
    .sort((a, b) => b.creata.localeCompare(a.creata))[0]
  const convocati = new Map((distinta?.convocati ?? []).map((c) => [c.id, c]))
  const titolari = new Set(partita.titolari ?? [])
  const subentrati = new Set(partita.subentrati ?? [])
  const gruppi = ['Entrati in campo', 'Convocati senza ingresso', 'Dirigenti', 'Altri giocatori']
  const nomi = new Map<string, { nome: string; dettaglio: string; gruppo: number }>()
  for (const g of rosa) {
    const ingresso = titolari.has(g.id) ? 'Titolare' : subentrati.has(g.id) ? 'Subentrato' : ''
    const convocato = convocati.get(g.id)
    const dirigente = isDirigente(g)
    const soloDirigente = !isGiocatore(g)
    const maglia = convocato?.amount ?? g.numeroMaglia
    const nome = `${g.cognome} ${g.nome}`.trim()
    const dettaglio = [ingresso || (convocato && !soloDirigente ? 'Convocato' : ''),
      dirigente ? g.ruoloDirigenza || 'Dirigente' : '', !soloDirigente && maglia ? `#${maglia}` : ''].filter(Boolean).join(' · ')
    const gruppo = ingresso ? 0 : convocato && !soloDirigente ? 1 : dirigente ? 2 : 3
    nomi.set(g.id, { nome, dettaglio, gruppo })
  }

  const registrati = [...new Set([...(partita.ammoniti ?? []), ...(partita.espulsi ?? [])])]
  const opzioni = gruppi.flatMap((label, gruppo) => {
    const options = [...nomi].filter(([, dato]) => dato.gruppo === gruppo).map(([id, dato]) => ({
      value: id,
      label: dato.dettaglio ? `${dato.nome} · ${dato.dettaglio}` : dato.nome,
      disabled: tipi.every(({ campo }) => partita[campo]?.includes(id)),
    }))
    return options.length ? [{ label, options }] : []
  })
  const mostraNome = (id: string) => nomi.get(id)?.nome ?? convocati.get(id)?.label ?? 'Ex tesserato'

  return (
    <Card title="Cartellini" size="small">
      <Typography.Paragraph type="secondary">
        Cerca un giocatore o un dirigente, poi scegli il cartellino.
      </Typography.Paragraph>
      <div className="partita-cartellini-comandi">
        <Select<string>
          aria-label="Cerca giocatore o dirigente"
          placeholder="Cerca per nome, ruolo o maglia"
          showSearch
          optionFilterProp="label"
          allowClear
          value={persona}
          options={opzioni}
          onChange={setPersona}
        />
        {tipi.map(({ campo, colore, azione }) => (
          <Button
            key={campo}
            icon={<span className={`pt-cartellino ${colore}`} aria-hidden="true" />}
            disabled={!persona || !nomi.has(persona) || !!partita[campo]?.includes(persona)}
            onClick={() => {
              if (!persona || partita[campo]?.includes(persona)) return
              onChange({ [campo]: [...(partita[campo] ?? []), persona] })
              setPersona(undefined)
            }}
          >{azione}</Button>
        ))}
      </div>
      {registrati.length === 0 ? <Typography.Text type="secondary">Nessun cartellino registrato</Typography.Text> : (
        <ul className="partita-cartellini-elenco">
          {registrati.map((id) => (
            <li key={id}>
              <div className="partita-cartellini-nome">
                <Typography.Text strong>{mostraNome(id)}</Typography.Text>
                {nomi.get(id)?.dettaglio && <Typography.Text type="secondary">{nomi.get(id)?.dettaglio}</Typography.Text>}
              </div>
              <div className="partita-cartellini-esiti">
                {tipi.filter(({ campo }) => partita[campo]?.includes(id)).map(({ campo, colore, nome }) => (
                  <span className="partita-cartellino-esito" key={campo}>
                    <Tag color={colore === 'giallo' ? 'gold' : 'red'}>{nome}</Tag>
                    <Button type="text" size="small" icon={<CloseOutlined />} aria-label={`Rimuovi ${nome.toLowerCase()} di ${mostraNome(id)}`}
                      onClick={() => onChange(campo === 'espulsi' ? { espulsi: partita.espulsi.filter((x) => x !== id), giornateSqualifica: senza(partita.giornateSqualifica, id) } : { [campo]: partita[campo].filter((x) => x !== id) })} />
                    {campo === 'espulsi' && !partita.amichevole && (
                      <label className="partita-cartellini-giornate">
                        <InputNumber size="small" min={0} max={99} precision={0} inputMode="numeric" style={{ width: 64 }}
                          aria-label={`Giornate di squalifica di ${mostraNome(id)}`}
                          value={giornateEspulsione(partita, id, regole)}
                          onChange={(v) => {
                            if (v == null) return
                            const resto = senza(partita.giornateSqualifica, id)
                            onChange({ giornateSqualifica: v === regole.giornateRosso ? resto : { ...resto, [id]: v } })
                          }} />
                        <span>{giornateEspulsione(partita, id, regole) === 1 ? 'giornata' : 'giornate'} di squalifica</span>
                      </label>
                    )}
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
