import { useSezioni } from '../hooks/useSezioni'
import { useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'

/** Le pagine dedicate a un solo elenco mantengono lo scorrimento della pagina. */
export function ListaSezione({ nome, totale, children }: {
  nome: string
  totale: number
  children: ReactNode
}) {
  const pagina = useLocation().pathname.split('/')[1]
  const [stato, salva] = useSezioni(pagina + ':' + nome, ['aperta'])
  if (!totale) return <>{children}</>
  return (
    <details className="lista-sezione" open={stato.length > 0}
      onToggle={(ev) => {
        const aperta = ev.currentTarget.open
        if (aperta !== !!stato.length) salva(aperta ? ['aperta'] : [])
      }}>
      <summary aria-label={nome + ' · ' + totale}>
        <span>{nome}</span>
        <b>{totale}</b>
        <span className="lista-riduci">Chiudi</span>
        <span className="lista-apri">Apri</span>
      </summary>
      <div className="lista-finestra" role="region" aria-label={nome} tabIndex={0}>
        {children}
      </div>
    </details>
  )
}
