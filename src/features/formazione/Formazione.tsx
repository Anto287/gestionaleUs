import { prefix as clubPrefix } from '../../club'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Card, Empty, Select, Space, Tag, Typography } from 'antd'
import { ThunderboltOutlined, ClearOutlined, InstagramOutlined } from '@ant-design/icons'
import { useCollection } from '../../shared/hooks/useCollection'
import { ElencoCompatto } from '../../shared/ui/ElencoCompatto'
import { PageHeader } from '../../shared/ui/PageHeader'
import { coloreRuolo } from '../../ruoli'
import { isGiocatore } from '../../lib/categoria'
import { idPresentiAllenamento, seduteSvolte } from '../../lib/allenamenti'
import { statoCertificato } from '../../lib/certificato'
import {
  MODULI,
  generaFormazione,
  classificaModuli,
  fitGiocatore,
  qualita,
  type Assegnazione,
} from '../../lib/formazione'
import { Campo } from './Campo'
import { nomeGiocatoreBreve } from '../../lib/format'
import { calcolaDisciplina, regoleDi } from '../../lib/disciplina'

const { Text } = Typography

export function Formazione() {
  const giocatori = useCollection('giocatori')
  const allenamenti = useCollection('allenamenti')
  const partite = useCollection('partite')
  const disciplina = useCollection('disciplina')
  const navigate = useNavigate()

  const [moduloId, setModuloId] = useState(MODULI[0].id)
  const [selezione, setSelezione] = useState<Set<string>>(new Set())
  const [titolari, setTitolari] = useState<(Assegnazione | null)[] | null>(null)

  const modulo = MODULI.find((m) => m.id === moduloId) ?? MODULI[0]

  // presenze cumulative agli allenamenti (spinta minore nella scelta);
  // le sedute future create dal calendario non contano
  const presenze = useMemo(() => {
    const c: Record<string, number> = {}
    const inRosa = new Set(giocatori.items.map((g) => g.id))
    for (const a of seduteSvolte(allenamenti.items)) {
      for (const id of idPresentiAllenamento(a)) {
        if (inRosa.has(id)) c[id] = (c[id] ?? 0) + 1
      }
    }
    return c
  }, [allenamenti.items, giocatori.items])

  // chi deve ancora scontare una squalifica salta la prossima partita
  const squalifiche = useMemo(() => {
    const m = new Map<string, number>()
    for (const s of calcolaDisciplina(partite.items, regoleDi(disciplina.items)))
      if (s.rimanenti > 0) m.set(s.giocatoreId, Math.max(m.get(s.giocatoreId) ?? 0, s.rimanenti))
    return m
  }, [partite.items, disciplina.items])

  // solo i giocatori tesserati (con numero di tessera), niente dirigenti puri, infortunati né squalificati
  const tesserati = useMemo(
    () =>
      giocatori.items
        .filter((g) => isGiocatore(g) && !!g.tessera && !g.infortunato && !squalifiche.has(g.id))
        .sort((a, b) => `${a.cognome}${a.nome}`.localeCompare(`${b.cognome}${b.nome}`)),
    [giocatori.items, squalifiche],
  )
  const squalificati = useMemo(
    () => giocatori.items.filter((g) => isGiocatore(g) && !!g.tessera && !g.infortunato && squalifiche.has(g.id)),
    [giocatori.items, squalifiche],
  )
  const infortunati = useMemo(
    () => giocatori.items.filter((g) => isGiocatore(g) && !!g.tessera && g.infortunato),
    [giocatori.items],
  )
  // chi non ha ancora la tessera non si può schierare: meglio dirlo che farlo sparire
  const senzaTessera = useMemo(
    () => giocatori.items.filter((g) => isGiocatore(g) && !g.tessera?.trim()),
    [giocatori.items],
  )

  // certificato mancante o scaduto: si possono schierare lo stesso, ma lo si segnala
  const certificatoCritico = useMemo(
    () => new Set(tesserati.filter((g) => statoCertificato(g).critico).map((g) => g.id)),
    [tesserati],
  )

  const byId = useMemo(() => new Map(tesserati.map((g) => [g.id, g])), [tesserati])
  const disponibili = useMemo(() => tesserati.filter((g) => selezione.has(g.id)), [tesserati, selezione])

  // quanto rende ciascun modulo con i disponibili scelti (per consigliare)
  const valModuli = useMemo(
    () => (disponibili.length ? classificaModuli(disponibili, presenze) : []),
    [disponibili, presenze],
  )
  const valById = useMemo(() => new Map(valModuli.map((v) => [v.modulo.id, v.val])), [valModuli])
  const consigliatoId = valModuli[0]?.modulo.id
  const labelConsigliato = MODULI.find((m) => m.id === consigliatoId)?.label

  const maxPres = Math.max(0, ...Object.values(presenze))
  const panchina = useMemo(() => {
    if (!titolari) return []
    const schierati = new Set(titolari.map((a) => a?.giocatoreId).filter(Boolean) as string[])
    return disponibili
      .filter((g) => !schierati.has(g.id))
      .sort((a, b) => qualita(b, presenze, maxPres) - qualita(a, presenze, maxPres))
      .map((g) => g.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [titolari, disponibili, presenze])

  // chi viene tolto dai disponibili esce anche dai titolari (e dalla grafica IG)
  useEffect(() => {
    const ok = new Set(disponibili.map((g) => g.id))
    setTitolari((t) =>
      t && t.some((a) => a && !ok.has(a.giocatoreId)) ? t.map((a) => (a && !ok.has(a.giocatoreId) ? null : a)) : t,
    )
  }, [disponibili])

  function toggle(id: string) {
    setSelezione((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  function genera(id = moduloId) {
    const m = MODULI.find((x) => x.id === id) ?? MODULI[0]
    const f = generaFormazione(m, disponibili, presenze)
    setTitolari(f.titolari)
  }

  function cambiaModulo(id: string) {
    setModuloId(id)
    if (titolari) genera(id) // se ho già una formazione, la ricalcolo sul nuovo modulo
  }

  function rimuovi(slot: number) {
    setTitolari((t) => t?.map((a, i) => (i === slot ? null : a)) ?? null)
  }
  function assegna(slot: number, gid: string) {
    const g = byId.get(gid)
    if (!g) return
    const fit = fitGiocatore(g, modulo.slots[slot].role)
    setTitolari((t) => t?.map((a, i) => (i === slot ? { giocatoreId: gid, fit } : a)) ?? null)
  }

  const nSchierati = titolari ? titolari.filter(Boolean).length : 0
  const nVuoti = titolari ? titolari.length - nSchierati : 0

  /** Passa l'undici alla pagina Grafiche IG (tipo «Formazione»). */
  function grafIG() {
    if (!titolari) return
    const payload = {
      creata: Date.now(),
      modulo: modulo.label,
      titolari: titolari
        .map((a, i) =>
          a
            ? {
                giocatoreId: a.giocatoreId,
                nome: nomeGiocatoreBreve(byId.get(a.giocatoreId)),
                role: modulo.slots[i].role,
                numero: byId.get(a.giocatoreId)?.numeroMaglia,
                x: modulo.slots[i].x,
                y: modulo.slots[i].y,
              }
            : null,
        )
        .filter(Boolean),
      // col numero davanti, come si legge una panchina: "7 Rossi  9 Bianchi"
      panchina: panchina.map((id) => {
        const g = byId.get(id)
        const nome = nomeGiocatoreBreve(g)
        return g?.numeroMaglia != null ? `${g.numeroMaglia} ${nome}` : nome
      }),
    }
    sessionStorage.setItem(clubPrefix + 'grafFormazione', JSON.stringify(payload))
    navigate('/social?kind=formazione')
  }

  if (tesserati.length === 0) {
    return (
      <>
        <PageHeader titolo="Formazione" />
        <Empty description="Servono giocatori con tessera: aggiungili nella Rosa (con numero di tessera) e assegna loro un ruolo." />
      </>
    )
  }

  return (
    <>
      <PageHeader
        titolo="Formazione"
        sottotitolo="Scegli il modulo, spunta i disponibili e genero titolari e panchina in base a ruolo, bravura e presenze"
      />

      <Card title="Modulo" style={{ marginBottom: 16 }}>
        <div>
          <Select
            aria-label="Modulo"
            showSearch
            optionFilterProp="search"
            style={{ width: '100%', maxWidth: 320 }}
            value={moduloId}
            onChange={(v) => cambiaModulo(v as string)}
            options={MODULI.map((m) => {
              const v = valById.get(m.id)
              return {
                value: m.id,
                search: m.label,
                label: (
                  <span className="modulo-opt">
                    {m.label}
                    {v && (
                      <span className={`modulo-badge${v.vuoti === 0 && v.emergenze === 0 ? ' ok' : ''}`}>
                        {v.pieni}
                      </span>
                    )}
                  </span>
                ),
              }
            })}
          />
        </div>
        {consigliatoId && (
          <div className="modulo-consiglio">
            {consigliatoId === moduloId ? (
              <Text type="secondary">
                ✓ È il modulo che sfrutta meglio i tuoi {disponibili.length} disponibili.
              </Text>
            ) : (
              <>
                <Text type="secondary">
                  Con questi disponibili rende meglio il <b>{labelConsigliato}</b>.
                </Text>
                <Button size="small" type="link" style={{ padding: 0 }} onClick={() => cambiaModulo(consigliatoId)}>
                  Usa {labelConsigliato}
                </Button>
              </>
            )}
            <div className="modulo-hint">Il numero su ogni modulo = titolari schierabili con la tua rosa.</div>
          </div>
        )}
      </Card>

      <Card
        title={`Disponibili · ${selezione.size}/${tesserati.length}`}
        style={{ marginBottom: 16 }}
        extra={
          <Space>
            <Button size="small" onClick={() => setSelezione(new Set(tesserati.map((g) => g.id)))}>
              Tutti
            </Button>
            <Button size="small" onClick={() => setSelezione(new Set())} disabled={selezione.size === 0}>
              Nessuno
            </Button>
          </Space>
        }
      >
        <Space size={[8, 8]} wrap>
          {tesserati.map((g) => {
            const on = selezione.has(g.id)
            return (
              <button
                key={g.id}
                type="button"
                className={`presenza-chip${on ? ' on' : ''}`}
                aria-pressed={on}
                onClick={() => toggle(g.id)}
              >
                {g.cognome} {g.nome[0] ? g.nome[0] + '.' : ''}
                {certificatoCritico.has(g.id) && (
                  <span title={`Certificato: ${statoCertificato(g).label}`} style={{ marginLeft: 2 }}>
                    ⚠️
                  </span>
                )}
                {g.ruoloPreferito && (
                  <span style={{ opacity: 0.75, fontSize: 12, marginLeft: 2 }}>· {g.ruoloPreferito}</span>
                )}
              </button>
            )
          })}
        </Space>
        <div className="formazione-avvisi">
          <ElencoCompatto titolo="Infortunati esclusi" voci={infortunati.map((g) => `${g.cognome}${g.rientroInfortunio ? ` (rientro ${g.rientroInfortunio.split('-').reverse().join('/')})` : ''}`)} />
          <ElencoCompatto titolo="Squalificati esclusi" voci={squalificati.map((g) => { const n = squalifiche.get(g.id) ?? 0; return `${g.cognome} (${n === 1 ? 'salta la prossima' : `ancora ${n} giornate`})` })} />
          <ElencoCompatto titolo="Certificati da regolarizzare" voci={tesserati.filter((g) => certificatoCritico.has(g.id)).map((g) => `${g.cognome.trim()} ${g.nome.trim().charAt(0)}. (${statoCertificato(g).label.toLowerCase()})`)} />
          <ElencoCompatto titolo="Senza numero di tessera" voci={senzaTessera.map((g) => `${g.cognome.trim()} ${g.nome.trim().charAt(0)}.`)} />
        </div>
      </Card>

      <Space wrap style={{ marginBottom: 16 }}>
        <Button
          type="primary"
          icon={<ThunderboltOutlined />}
          disabled={disponibili.length === 0}
          onClick={() => genera()}
        >
          {titolari ? 'Rigenera' : 'Genera formazione'}
        </Button>
        {titolari && (
          <Button icon={<ClearOutlined />} onClick={() => setTitolari(null)}>
            Cancella
          </Button>
        )}
        {titolari && nSchierati > 0 && (
          <Button icon={<InstagramOutlined />} onClick={grafIG}>
            Grafica IG
          </Button>
        )}
        {disponibili.length > 0 && !titolari && (
          <Text type="secondary">{disponibili.length} disponibili · modulo {modulo.label}</Text>
        )}
      </Space>

      {titolari && (
        <>
          <Space wrap style={{ marginBottom: 12 }}>
            <Tag color="green">{nSchierati} titolari</Tag>
            {nVuoti > 0 && <Tag color="orange">{nVuoti} da scegliere</Tag>}
            <Tag>{panchina.length} in panchina</Tag>
          </Space>

          <Campo
            modulo={modulo}
            formazione={{ titolari, panchina }}
            byId={byId}
            presenze={presenze}
            onRimuovi={rimuovi}
            onAssegna={assegna}
          />

          <Card title="Panchina" style={{ marginTop: 16 }}>
            {panchina.length === 0 ? (
              <Text type="secondary">Nessuno in panchina.</Text>
            ) : (
              <Space size={[8, 8]} wrap>
                {panchina.map((id) => {
                  const g = byId.get(id)
                  if (!g) return null
                  return (
                    <span key={id} className="panchina-chip">
                      <b>{nomeGiocatoreBreve(g)}</b>
                      {g.ruoloPreferito && (
                        <Tag color={coloreRuolo(g.ruoloPreferito)} style={{ margin: 0 }}>
                          {g.ruoloPreferito}
                        </Tag>
                      )}
                      {g.bravura ? <span className="panchina-stelle">★{g.bravura}</span> : null}
                    </span>
                  )
                })}
              </Space>
            )}
          </Card>
        </>
      )}
    </>
  )
}
