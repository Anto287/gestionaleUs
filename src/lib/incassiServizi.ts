export interface Servizio {
  id: string
  nome: string
  direzione?: 'incasso' | 'pagamento'
}

export interface Partecipante {
  id: string
  servizioId: string
  giocatoreId?: string
  nome: string
  previsto: number
  contanti: number
  bonifico: number
  consegna: 'completa' | 'in-attesa'
  daConsegnare?: string
}

const centesimi = (valore: number) => Math.round(valore * 100)
export const pagato = (p: Partecipante) => centesimi(p.contanti) + centesimi(p.bonifico)
export const residuo = (p: Partecipante) => Math.max(0, centesimi(p.previsto) - pagato(p))
export const statoPagamento = (p: Partecipante) => residuo(p) === 0 ? 'Saldato' : pagato(p) > 0 ? 'Acconto' : 'Da pagare'
