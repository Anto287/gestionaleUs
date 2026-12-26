import { ListaSezione } from '../../shared/ui/ListaSezione'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { Alert, Button, Card, Input } from 'antd'
import { RUOLO_BY_CODE } from '../../ruoli'
import './tesserati.css'
import { config } from '../../config'

type Gara = {
  data: string
  ora: string
  avversario: string
  inCasa: boolean
  giocata: boolean
  rinviata?: boolean
  mia?: {
    titolare: boolean
    subentrato: boolean
    gol: number
    assist: number
    giallo: boolean
    rosso: boolean
  }
  fatti: number
  subiti: number
  amichevole: boolean
}
type Dati = {
  stagione: string
  scheda: { nome: string; cognome: string; ruolo: string; maglia: number }
  stats: { presenze: number; gol: number; assist: number; vinte: number; pari: number; perse: number }
  allenamenti?: { totale: number; righe: { nome: string; presenze: number; io: boolean }[] }
  partite: Gara[]
  classifica: null | { data: string; righe: { squadra: string; punti: number; giocate: number | null }[] }
}

function Gare({ gare }: { gare: Gara[] }) {
  if (!gare.length) return <p>Nessuna partita.</p>
  return gare.map((g, i) => {
    const m = g.mia
    const eventi = m
      ? [
          m.titolare ? 'Titolare' : m.subentrato ? 'Subentrato' : '',
          m.gol && m.gol + ' gol',
          m.assist && m.assist + ' assist',
          m.giallo && 'Ammonizione',
          m.rosso && 'Espulsione',
        ]
          .filter(Boolean)
          .join(' · ')
      : ''
    return (
      <article className="ts-game" key={i}>
        <div>
          <small>
            {g.rinviata ? 'Rinviata' : g.data.split('-').reverse().join('/')} ·{' '}
            {g.inCasa ? 'Casa' : 'Trasferta'}
            {g.amichevole ? ' · Amichevole' : ''}
          </small>
          <strong>{g.avversario}</strong>
          {eventi && <span>{eventi}</span>}
        </div>
        <b>
          {g.giocata
            ? (g.inCasa ? [g.fatti, g.subiti] : [g.subiti, g.fatti]).join(' – ')
            : g.rinviata
              ? 'Da fissare'
              : g.ora || 'Da definire'}
        </b>
      </article>
    )
  })
}

function Numeri({ voci }: { voci: [string, number | string][] }) {
  return (
    <dl className="ts-nums">
      {voci.map(([nome, n]) => (
        <div key={nome}>
          <dt>{nome}</dt>
          <dd>{n}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function AreaTesserati() {
  const [code, setCode] = useState(config.demo ? 'demo' : '')
  const [sezione, cambia] = useState('io')
  const [data, setData] = useState<Dati>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const scade = useRef(0)
  const controller = useRef<AbortController | null>(null)
  function esci() {
    cambia('io')
    controller.current?.abort()
    setCode('')
    setData(undefined)
    setBusy(false)
    setError('')
  }
  useEffect(() => {
    window.addEventListener('pagehide', esci)
    return () => {
      window.removeEventListener('pagehide', esci)
      controller.current?.abort()
    }
  }, [])
  useEffect(() => {
    if (!data) return
    scade.current = Date.now() + 15 * 60 * 1000
    const timer = setTimeout(esci, 15 * 60 * 1000)
    return () => clearTimeout(timer)
  }, [data])
  async function carica() {
    if (busy || !code.trim()) return
    const task = new AbortController()
    controller.current = task
    setBusy(true)
    setError('')
    try {
      if (config.demo) {
        if (code !== 'demo') {
          setError('Inserisci demo')
          return
        }
        setData({
          stagione: '2026-27',
          scheda: { nome: 'Marco', cognome: 'Rossi', ruolo: 'DC', maglia: 5 },
          stats: { presenze: 2, gol: 1, assist: 0, vinte: 1, pari: 1, perse: 0 },
          allenamenti: {
            totale: 12,
            righe: [
              { nome: 'Bianchi L.', presenze: 12, io: false },
              { nome: 'Rossi M.', presenze: 10, io: true },
              { nome: 'Costa F.', presenze: 10, io: false },
              { nome: 'Neri P.', presenze: 8, io: false },
            ],
          },
          partite: [
            {
              data: '2026-12-19',
              ora: '15:00',
              avversario: 'Atletico Demo',
              inCasa: true,
              giocata: false,
              amichevole: false,
              fatti: 0,
              subiti: 0,
            },
            {
              data: '2026-12-05',
              ora: '',
              avversario: 'Sporting Blu',
              inCasa: false,
              giocata: true,
              amichevole: false,
              mia: { titolare: true, subentrato: false, gol: 1, assist: 0, giallo: false, rosso: false },
              fatti: 2,
              subiti: 1,
            },
            {
              data: '2026-11-28',
              ora: '',
              avversario: 'Unione Verde',
              inCasa: true,
              giocata: true,
              amichevole: false,
              mia: { titolare: false, subentrato: true, gol: 0, assist: 0, giallo: true, rosso: false },
              fatti: 1,
              subiti: 1,
            },
          ],
          classifica: {
            data: '2026-12-06',
            righe: [
              { squadra: 'Società demo', giocate: 2, punti: 4 },
              { squadra: 'Atletico Demo', giocate: 2, punti: 3 },
              { squadra: 'Sporting Blu', giocate: 2, punti: 3 },
              { squadra: 'Unione Verde', giocate: 2, punti: 1 },
            ],
          },
        })
        return
      }
      const response = await fetch(config.drive.url, {
        method: 'POST',
        credentials: 'omit',
        cache: 'no-store',
        referrerPolicy: 'no-referrer',
        signal: AbortSignal.any([task.signal, AbortSignal.timeout(45000)]),
        body: JSON.stringify({ action: 'tesseratoLeggi', codice: code.trim(), ingresso: !data }),
      })
      const r = await response.json()
      if (task.signal.aborted) return
      if (!response.ok || !r.ok || !r.scheda) {
        esci()
        setError('Codice non valido, scaduto o revocato. Contatta la dirigenza.')
      } else setData(r)
    } catch {
      if (!task.signal.aborted) {
        esci()
        setError('Servizio non disponibile. Riprova.')
      }
    } finally {
      if (!task.signal.aborted) setBusy(false)
    }
  }
  const [coperto, copri] = useState(false)
  const verifica = useEffectEvent(() => {
    if (data && Date.now() >= scade.current) esci()
    else if (data && !busy) void carica()
  })
  useEffect(() => {
    function visibilita() {
      copri(document.hidden)
      if (!document.hidden) verifica()
    }
    document.addEventListener('visibilitychange', visibilita)
    return () => document.removeEventListener('visibilitychange', visibilita)
  }, [])
  if (data && (coperto || busy))
    return (
      <main className="gate" role="status">
        Verifica accesso…
      </main>
    )
  if (!data)
    return (
      <main className="gate">
        <Card className="gate-card" variant="borderless">
          <div className="gate-bar" />
          <img className="gate-logo" src={config.logo} alt={config.clubName} />
          <h1 className="gate-title">Area tesserati</h1>
          <p>
            {config.demo ? 'Codice di prova · demo' : 'Incolla il codice personale ricevuto dalla dirigenza. Al tuo ingresso il Management registra nome, data e ora.'}
          </p>
          <Input.Password
            aria-label="Codice personale"
            autoComplete="off"
            value={code}
            disabled={busy}
            onChange={(e) => setCode(e.target.value)}
            onPressEnter={carica}
          />
          {error && <Alert type="error" message={error} />}
          <Button
            block
            style={{ marginTop: 16 }}
            type="primary"
            loading={busy}
            disabled={!code.trim()}
            onClick={carica}
          >
            Accedi
          </Button>
          <Button block type="link" href="#/">
            Accesso società
          </Button>
        </Card>
      </main>
    )
  const { scheda: g, stats: s, classifica: c, allenamenti: a } = data
  const gare = [...data.partite].sort((a, b) => (a.data + a.ora).localeCompare(b.data + b.ora))
  const future = gare.filter((x) => !x.giocata && !x.rinviata)
  const finite = gare.filter((x) => x.giocata).reverse()
  const rinviate = gare.filter((x) => x.rinviata)
  const mia = a?.righe.find((x) => x.io)
  const posizione = (n: number) => 1 + (a?.righe.filter((x) => x.presenze > n).length ?? 0)
  const dettagli = finite.flatMap((x) => (x.mia ? [x.mia] : []))

  const items = [
    {
      key: 'io',
      label: 'Scheda',
      children: (
        <>
          <Card>
            <h2>La mia scheda</h2>
            <Numeri
              voci={[
                ['Presenze', s.presenze],
                ['Gol', s.gol],
                ['Assist', s.assist],
              ]}
            />
            {a && mia && (
              <div className="ts-summary">
                <strong>Allenamenti</strong>
                <span>
                  {mia.presenze} su {a.totale} · {posizione(mia.presenze)}° posto
                </span>
              </div>
            )}
          </Card>
          <div className="ts-pair">
            <Card>
              <h2>Prossima partita</h2>
              {future.length ? <Gare gare={future.slice(0, 1)} /> : <p>Nessuna gara in programma.</p>}
            </Card>
            <Card>
              <h2>Ultimo risultato</h2>
              <Gare gare={finite.slice(0, 1)} />
            </Card>
          </div>
        </>
      ),
    },
    {
      key: 'training',
      label: 'Allenamenti',
      children: (
        <Card>
          <h2>Classifica presenze</h2>
          {!a ? (
            <p>Classifica non disponibile con questa versione del servizio.</p>
          ) : !a.totale ? (
            <p>Nessuna seduta registrata fino a oggi.</p>
          ) : (
            <>
              <p>{a.totale} sedute fino a oggi · Rosa della stagione</p>
              <ListaSezione nome="Giocatori" totale={a.righe.length}>{a.righe.map((r, i) => (
                <div className={'ts-rank' + (r.io ? ' ts-me' : '')} key={i}>
                  <b>{posizione(r.presenze)}°</b>
                  <div>
                    <strong>{r.io ? 'Tu' : r.nome}</strong>
                    <progress value={r.presenze} max={a.totale} aria-label={'Presenze ' + r.nome} />
                  </div>
                  <div>
                    <strong>
                      {r.presenze}/{a.totale}
                    </strong>
                    <small>{Math.round((100 * r.presenze) / a.totale)}%</small>
                  </div>
                </div>
              ))}</ListaSezione>
            </>
          )}
        </Card>
      ),
    },
    {
      key: 'games',
      label: 'Partite',
      children: (
        <>
          <Card>
            <h2>In programma</h2>
            <ListaSezione nome="Prossime gare" totale={future.length}><Gare gare={future} /></ListaSezione>
          </Card>
          {!!rinviate.length && (
            <Card>
              <h2>In attesa di recupero</h2>
              <ListaSezione nome="Gare rinviate" totale={rinviate.length}><Gare gare={rinviate} /></ListaSezione>
            </Card>
          )}
          <Card>
            <h2>Risultati</h2>
            <small>Gol in ordine casa – trasferta</small>
            <ListaSezione nome="Gare disputate" totale={finite.length}><Gare gare={finite} /></ListaSezione>
          </Card>
        </>
      ),
    },
    {
      key: 'class',
      label: 'Classifica',
      children: (
        <Card>
          <h2>Campionato</h2>
          {c ? (
            <>
              <p>Pubblicata il {new Date(c.data).toLocaleDateString('it-IT')}</p>
              <ListaSezione nome="Squadre" totale={c.righe.length}><table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Squadra</th>
                    <th>G</th>
                    <th>Pt</th>
                  </tr>
                </thead>
                <tbody>
                  {c.righe.map((r, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>{r.squadra}</td>
                      <td>{r.giocate ?? '–'}</td>
                      <td>
                        <strong>{r.punti}</strong>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table></ListaSezione>
            </>
          ) : (
            'Classifica non ancora pubblicata.'
          )}
        </Card>
      ),
    },
    {
      key: 'stats',
      label: 'Statistiche',
      children: (
        <>
          <Card>
            <h2>Le mie statistiche</h2>
            <p>Presenze · {s.presenze}</p>
            <Numeri
              voci={[
                ['Gol', s.gol],
                ['Assist', s.assist],
                ['Gol + assist', s.gol + s.assist],
              ]}
            />
            {!!dettagli.length && (
              <>
                <Numeri
                  voci={[
                    ['Da titolare', dettagli.filter((x) => x.titolare).length],
                    ['Subentri', dettagli.filter((x) => x.subentrato).length],
                    [
                      'Cartellini',
                      dettagli.filter((x) => x.giallo).length +
                        ' G / ' +
                        dettagli.filter((x) => x.rosso).length +
                        ' R',
                    ],
                  ]}
                />
              </>
            )}
          </Card>
          <Card>
            <h2>Risultati di squadra</h2>
            <Numeri
              voci={[
                ['Vittorie', s.vinte],
                ['Pareggi', s.pari],
                ['Sconfitte', s.perse],
              ]}
            />
            <small>Stagione completa, amichevoli incluse</small>
          </Card>
        </>
      ),
    },
  ]
  return (
    <main className="ts-area">
      <header>
        <img src={config.logo} alt="" />
        <div>
          <strong>{config.clubName}</strong>
          <small>Stagione {data.stagione.replace('-', '/')}</small>
        </div>
        <Button onClick={carica}>Aggiorna</Button>
        <Button onClick={esci}>Esci</Button>
      </header>
      <section className="ts-pass">
        <div>
          <small>Area tesserati · Sola lettura</small>
          <h1>
            {g.nome} {g.cognome}
          </h1>
          <span>{RUOLO_BY_CODE[g.ruolo]?.label || g.ruolo || 'Ruolo da assegnare'}</span>
        </div>
        <div className="ts-shirt" aria-label={'Maglia ' + (g.maglia || 'da assegnare')}>
          {g.maglia || '–'}
        </div>
      </section>
      <div role="tablist" className="ts-nav" aria-label="Area sportiva">
        {items.map(({ key, label }, i) => (
          <button
            type="button"
            key={key}
            id={'tab-' + key}
            role="tab"
            aria-selected={sezione === key}
            aria-controls="ts-panel"
            tabIndex={sezione === key ? 0 : -1}
            onClick={() => cambia(key)}
            onKeyDown={(e) => {
              const move = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
              if (!move) return
              e.preventDefault()
              const next = items[(i + items.length + move) % items.length]
              cambia(next.key)
              document.getElementById('tab-' + next.key)?.focus()
            }}
          >
            {label}
          </button>
        ))}
      </div>
      <div role="tabpanel" className="ts-panel" id="ts-panel" aria-labelledby={'tab-' + sezione}>
        {items.find((x) => x.key === sezione)?.children}
      </div>
      <footer>Accesso personale · La sessione si chiude dopo 15 minuti dall’ultima lettura.</footer>
    </main>
  )
}
