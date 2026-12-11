/** Colore del conguaglio: verde se entra, rosso se esce. */
export function coloreConto(dovuto: number): string | undefined {
  if (dovuto > 0) return 'var(--verde)'
  if (dovuto < 0) return 'var(--rosso-testo)'
  return undefined
}
