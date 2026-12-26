import type { ReactNode } from 'react'

/** Le pagine dedicate a un solo elenco mantengono lo scorrimento della pagina. */
export function ListaSezione({ nome, totale, children }: {
  nome: string
  totale: number
  children: ReactNode
}) {
  if (!totale) return <>{children}</>
  return (
    <details className="lista-sezione" open>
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
