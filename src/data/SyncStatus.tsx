import {
useEffect,useState
} from 'react'
import { Button,Progress,Result,Spin } from 'antd'
import { config } from '../config'
import { PalloneSpinner } from '../shared/ui/PalloneSpinner'
import { TABELLE } from './snapshot'
/**
 * Il puntino "sto rileggendo dal Drive" in basso: compare solo se l'attesa
 * si fa sentire (l'app intanto è già tutta lì, con la copia locale).
 */
export function Aggiornamento({ attivo }: { attivo: boolean }) {
  const [visibile, setVisibile] = useState(false)
  useEffect(() => {
    if (!attivo) {
      setVisibile(false)
      return
    }
    const t = setTimeout(() => setVisibile(true), 800)
    return () => clearTimeout(t)
  }, [attivo])

  if (!visibile) return null
  return (
    <div className="sync-chip" role="status">
      <Spin size="small" />
      <span>Aggiorno dal Drive…</span>
    </div>
  )
}

export function DriveSplash({
  errore,
  onRiprova,
  lette = 0,
}: {
  lette?: number
  errore?: string
  onRiprova?: () => void
}) {
  if (errore) {
    return (
      <div className="startup-screen"><div className="startup-card startup-error"><Result
        status="warning"
        title="Sincronizzazione non completata"
        subTitle={errore}
        extra={
          onRiprova && (
            <Button type="primary" onClick={onRiprova}>
              Riprova
            </Button>
          )
        }
      /></div></div>
    )
  }
  return (
    <div className="startup-screen" role="status" aria-live="polite">
      <div className="startup-card">
        <img className="startup-logo" src={`${import.meta.env.BASE_URL}logo.png`} alt={config.clubName} />
        <span className="hero-eyebrow">{config.clubName}</span>
        <h1>Sincronizzazione iniziale</h1>
        <p>Carico tutte le tabelle dal Drive prima di aprire il gestionale.</p>
        <PalloneSpinner />
        <Progress percent={Math.round(lette / TABELLE.length * 100)} showInfo={false} strokeColor="var(--rosso)" />
        <span className="startup-progress">{lette} di {TABELLE.length} tabelle verificate</span>
        <small>Documenti e foto si caricano dopo l’apertura.</small>
      </div>
    </div>
  )
}

