import {
Select,Tag
} from 'antd'
import { statoQuota } from '../../lib/quota'
import type { Giocatore } from '../../types'

const STATI_QUOTA = [
  { value: 'no', label: 'Da pagare', color: 'red' },
  { value: 'pagata', label: 'Pagata', color: 'green' },
  { value: 'esente', label: 'Esente', color: 'blue' },
] as const

/**
 * La quota nella lista: con l'importo impostato lo stato deriva dai
 * versamenti (si vede e basta, si gestisce nella scheda); altrimenti si
 * sceglie qui fra da pagare, pagata ed esente.
 */
export function CellaQuota({ g, onCambia }: { g: Giocatore; onCambia: (patch: Partial<Giocatore>) => void }) {
  const q = statoQuota(g)
  if (q.totale && !q.esente)
    return (
      <Tag color={q.completa ? 'green' : q.parziale ? 'orange' : 'red'} style={{ marginInlineEnd: 0 }}>
        {q.label}
      </Tag>
    )
  const valore = g.quotaEsente ? 'esente' : g.quotaPagata ? 'pagata' : 'no'
  return (
    <Select
      size="small"
      variant="borderless"
      value={valore}
      popupMatchSelectWidth={false}
      style={{ minWidth: 104 }}
      labelRender={({ value }) => {
        const s = STATI_QUOTA.find((x) => x.value === value)
        return <Tag color={s?.color} style={{ marginInlineEnd: 0 }}>{s?.label}</Tag>
      }}
      options={STATI_QUOTA.map((x) => ({ value: x.value, label: x.label }))}
      onChange={(v) =>
        onCambia(
          v === 'esente'
            ? { quotaEsente: true, quotaPagata: undefined }
            : { quotaEsente: undefined, quotaPagata: v === 'pagata' },
        )
      }
    />
  )
}

