import { App, Button, Popconfirm } from 'antd'
import { SwapOutlined } from '@ant-design/icons'
import { puoPassareSoloAllenamento } from '../../lib/categoria'
import type { Giocatore } from '../../types'

export function AzioneSoloAllenamento({ g, compatta = false, tipo = 'text', className, onSposta }: {
  g: Giocatore
  compatta?: boolean
  tipo?: 'text' | 'default'
  className?: string
  onSposta: () => boolean
}) {
  const { message } = App.useApp()
  if (!puoPassareSoloAllenamento(g)) return null
  const etichetta = 'Passa a solo allenamento'
  return (
    <Popconfirm
      title={`Spostare ${g.nome} ${g.cognome} in «Solo allenamento»?`}
      description="Le presenze restano salvate. Scheda, quote e dati delle partite tornano visibili se lo riporti in rosa."
      okText="Sposta"
      cancelText="Annulla"
      onConfirm={() => {
        if (!onSposta()) message.warning('Spostamento non consentito: verifica che il giocatore non abbia una tessera UISP.')
      }}
    >
      <Button className={className} type={tipo} icon={<SwapOutlined aria-hidden />} aria-label={etichetta} title={compatta ? etichetta : undefined}>
        {!compatta && etichetta}
      </Button>
    </Popconfirm>
  )
}
