import { useState } from 'react'
import { Button, Empty, Modal, Tag, Typography } from 'antd'
import { ExportOutlined, GithubOutlined, HistoryOutlined } from '@ant-design/icons'
import './changelog-app.css'

const { Text } = Typography
const STORICO_GITHUB = 'https://github.com/Anto287/gestionaleUs/commits/main/'
const URL_VOCE = /^https:\/\/github\.com\/Anto287\/gestionaleUs\/(?:pull\/\d+|commit\/[a-f0-9]{40})$/
const TIPI = { feat: 'Novità', fix: 'Correzione', perf: 'Prestazioni' } as const
const COLORI = { feat: 'green', fix: undefined, perf: 'gold' } as const

type Tipo = keyof typeof TIPI
type Voce = { versione: string; tipo: Tipo; nota: string; giorno: string; url: string }

function voceValida(value: unknown): value is Voce {
  if (!value || typeof value !== 'object') return false
  const v = value as Partial<Voce>
  return typeof v.versione === 'string' && /^\d+\.\d+\.\d+$/.test(v.versione)
    && typeof v.tipo === 'string' && Object.hasOwn(TIPI, v.tipo)
    && typeof v.nota === 'string' && v.nota.length > 0
    && typeof v.giorno === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v.giorno)
    && typeof v.url === 'string' && URL_VOCE.test(v.url)
}

function leggiStorico(raw: string | undefined): Voce[] {
  try {
    const dati: unknown = JSON.parse(raw || '[]')
    return Array.isArray(dati) ? dati.filter(voceValida).slice(0, 20) : []
  } catch {
    return []
  }
}

const storico = leggiStorico(import.meta.env.VITE_APP_CHANGELOG)
const meseGiorno = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

function formattaData(giorno: string) {
  const data = new Date(giorno)
  return Number.isNaN(data.getTime()) ? giorno : meseGiorno.format(data)
}

export function ChangelogApp() {
  const [aperto, impostaAperto] = useState(false)

  return (
    <>
      <Button icon={<HistoryOutlined />} onClick={() => impostaAperto(true)}>
        Novità e aggiornamenti
      </Button>
      <Modal
        open={aperto}
        title="Novità e aggiornamenti"
        width={600}
        className="changelog-app"
        onCancel={() => impostaAperto(false)}
        footer={<Button onClick={() => impostaAperto(false)}>Chiudi</Button>}
      >
        <Text type="secondary">Le modifiche delle ultime versioni, dal repository GitHub del gestionale.</Text>
        {storico.length > 0 ? (
          <ol className="changelog-app__lista" aria-label="Storico delle versioni">
            {storico.map(({ versione, tipo, nota, giorno, url }) => (
              <li className="changelog-app__voce" key={versione}>
                <div className="changelog-app__intestazione">
                  <strong>v{versione}</strong>
                  <Tag color={COLORI[tipo]}>{TIPI[tipo]}</Tag>
                  <time dateTime={giorno}>{formattaData(giorno)}</time>
                </div>
                <p>{nota}</p>
                <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Versione ${versione} su GitHub (si apre in una nuova scheda)`}>
                  Dettagli su GitHub <ExportOutlined aria-hidden="true" />
                </a>
              </li>
            ))}
          </ol>
        ) : <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Storico non incluso in questa build." />}
        <Button
          className="changelog-app__tutto"
          href={STORICO_GITHUB}
          target="_blank"
          rel="noopener noreferrer"
          icon={<GithubOutlined />}
        >
          Tutto lo storico su GitHub
        </Button>
      </Modal>
    </>
  )
}
