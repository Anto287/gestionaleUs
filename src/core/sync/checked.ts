type RecordId = { id: string }
type Modifica = { collection: string; season: string; requestId: string } & (
  { action: 'put'; record: RecordId } | { action: 'delete'; id: string }
)

export function preparaScrittura(input: Modifica, atteso: RecordId | null | undefined, attivo: boolean) {
  if (!attivo || atteso === undefined || input.collection === 'documenti') return input
  return { ...input, action: input.action + 'Checked', atteso }
}

// Solo richieste con ricevuta e controllo di versione. Non ritentare conflitti o errori applicativi.
export async function inviaConRiprova<T>(invia: () => Promise<T>, valida: () => boolean, attesa = 1200) {
  try {
    return await invia()
  } catch (e) {
    if (!(e instanceof TypeError || (e instanceof Error && e.name === 'TimeoutError'))) throw e
    await new Promise(resolve => setTimeout(resolve, attesa))
    if (!valida()) throw e
    return invia()
  }
}
