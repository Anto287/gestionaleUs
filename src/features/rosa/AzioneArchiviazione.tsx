import { App, Button, Popconfirm } from 'antd'
import { InboxOutlined, UndoOutlined } from '@ant-design/icons'
import type { Giocatore } from '../../types'
import { isArchiviato } from '../../lib/categoria'

import { archiviaGiocatore, riattivaGiocatore } from '../../lib/archiviazioneRosa'
import { oggiIso } from '../../lib/format'

export function AzioneArchiviazione({ g, compatta = false, tipo = 'default', className, onCambia }: {
  g: Giocatore
  compatta?: boolean
  tipo?: 'text' | 'default'
  className?: string
  onCambia: (patch: Partial<Giocatore>) => boolean
}) {
  const { message } = App.useApp()
  const archiviato = isArchiviato(g)
  const etichetta = archiviato ? 'Riattiva giocatore' : 'Archivia giocatore'
  return <Popconfirm title={`${archiviato ? 'Riattivare' : 'Archiviare'} ${g.nome} ${g.cognome}?`}
    description={archiviato ? 'Torna disponibile con lo stesso storico e la categoria precedente.' : 'Scompare dalla rosa attiva e dalle nuove convocazioni. Presenze, statistiche e dati restano salvati.'}
    okText={archiviato ? 'Riattiva' : 'Archivia'} cancelText="Annulla"
    onConfirm={() => {
      if (onCambia(archiviato ? riattivaGiocatore(g, oggiIso()) : archiviaGiocatore(g, oggiIso()))) {
        message.success(archiviato ? 'Giocatore riattivato' : 'Giocatore archiviato')
      } else message.warning('Operazione non riuscita. Aggiorna la rosa e riprova.')
    }}>
    <Button className={className} type={tipo} icon={archiviato ? <UndoOutlined aria-hidden /> : <InboxOutlined aria-hidden />}
      aria-label={etichetta} title={compatta ? etichetta : undefined}>{!compatta && etichetta}</Button>
  </Popconfirm>
}
