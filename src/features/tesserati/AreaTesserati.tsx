import { useEffect, useRef, useState } from 'react'
import { Alert, Button, Card, Input, Space, Tabs, Typography } from 'antd'
import { config } from '../../config'

type Gara = {
  data: string
  ora: string
  avversario: string
  inCasa: boolean
  giocata: boolean
  fatti: number
  subiti: number
  amichevole: boolean
}
type Dati = {
  stagione: string
  scheda: { nome: string; cognome: string; ruolo: string; maglia: number }
  stats: { presenze: number; gol: number; assist: number; vinte: number; pari: number; perse: number }
  partite: Gara[]
  classifica: null | { data: string; righe: { squadra: string; punti: number; giocate: number | null }[] }
}

function Gare({ gare }: { gare: Gara[] }) {
  if (!gare.length) return <p>Nessuna partita.</p>
  return gare.map((g, i) => (
    <div key={i} style={{ paddingBlock: 12, borderBottom: '1px solid #8884' }}>
      <Typography.Text type="secondary">
        {g.data.split('-').reverse().join('/')} · {g.inCasa ? 'Casa' : 'Trasferta'}{' '}
        {g.amichevole ? '· Amichevole' : ''}
      </Typography.Text>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <strong>{g.avversario}</strong>
        <b style={{ whiteSpace: 'nowrap' }}>
          {g.giocata
            ? (g.inCasa ? [g.fatti, g.subiti] : [g.subiti, g.fatti]).join(' – ')
            : g.ora || 'Da definire'}
        </b>
      </div>
    </div>
  ))
}

export default function AreaTesserati() {
  const [code, setCode] = useState(config.demo ? 'demo' : '')
  const [data, setData] = useState<Dati>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const controller = useRef<AbortController | null>(null)
  function esci() {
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
        body: JSON.stringify({ action: 'tesseratoLeggi', codice: code.trim() }),
      })
      const r = await response.json()
      if (task.signal.aborted) return
      if (!response.ok || !r.ok || !r.scheda) {
        esci()
        setError('Codice non valido, scaduto o revocato. Contatta la dirigenza.')
      } else setData(r)
    } catch {
      if (!task.signal.aborted) {
        setData(undefined)
        setError('Servizio non disponibile. Riprova.')
      }
    } finally {
      if (!task.signal.aborted) setBusy(false)
    }
  }
  if (!data)
    return (
      <main className="gate">
        <Card className="gate-card" variant="borderless">
          <div className="gate-bar" />
          <img className="gate-logo" src={config.logo} alt={config.clubName} />
          <h1 className="gate-title">Area tesserati</h1>
          <p>
            {config.demo ? 'Codice di prova · demo' : 'Incolla il codice personale ricevuto dalla dirigenza.'}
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
  const { scheda: g, stats: s, classifica: c } = data
  const gare = [...data.partite].sort((a, b) => (a.data + a.ora).localeCompare(b.data + b.ora))
  return (
    <main style={{ maxWidth: 720, margin: 'auto', padding: '24px 12px', overflowWrap: 'anywhere' }}>
      <Space wrap>
        <img width={38} src={config.logo} alt="" />
        <strong>{config.clubName}</strong>
        <span>{data.stagione.replace('-', '/')} · Sola lettura</span>
      </Space>
      <h1>
        {g.nome} {g.cognome}
      </h1>
      <Space wrap>
        <Button loading={busy} onClick={carica}>
          Aggiorna
        </Button>
        <Button onClick={esci}>Esci</Button>
      </Space>
      <Tabs
        items={[
          {
            key: 'io',
            label: 'Scheda',
            children: (
              <Card>
                <h2>La mia scheda</h2>
                <p>Ruolo · {g.ruolo || 'Da definire'}</p>
                <p>Maglia · {g.maglia || 'Da assegnare'}</p>
                <p>
                  {s.presenze} presenze · {s.gol} gol · {s.assist} assist
                </p>
              </Card>
            ),
          },
          {
            key: 'gare',
            label: 'Partite',
            children: (
              <Card>
                <h2>In programma</h2>
                <Gare gare={gare.filter((m) => !m.giocata)} />
                <h2>Risultati</h2>
                <small>Gol in ordine casa – trasferta</small>
                <Gare gare={gare.filter((m) => m.giocata).reverse()} />
              </Card>
            ),
          },
          {
            key: 'class',
            label: 'Classifica',
            children: (
              <Card>
                {c ? (
                  <>
                    <p>Pubblicata il {new Date(c.data).toLocaleDateString('it-IT')}</p>
                    <table style={{ width: '100%', textAlign: 'left' }}>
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
                    </table>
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
              <Card>
                <h2>Le mie statistiche</h2>
                <p>Presenze · {s.presenze}</p>
                <p>Gol · {s.gol}</p>
                <p>Assist · {s.assist}</p>
                <h2>Squadra</h2>
                <p>Vittorie · {s.vinte}</p>
                <p>Pareggi · {s.pari}</p>
                <p>Sconfitte · {s.perse}</p>
                <small>Tutte le partite disputate, amichevoli incluse.</small>
              </Card>
            ),
          },
        ]}
      />
    </main>
  )
}
