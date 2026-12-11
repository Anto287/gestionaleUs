// --- scrittura (serializzata per evitare corse) ---

let coda: Promise<unknown> = Promise.resolve()
export function inCoda<T>(fn: () => Promise<T>): Promise<T> {
  const run = coda.then(fn, fn)
  coda = run.catch(() => undefined)
  return run as Promise<T>
}

/**
 * Si risolve quando le scritture in coda adesso sono finite (bene o male).
 * Da NON chiamare dentro una funzione messa in coda: aspetterebbe se stessa.
 */
export function attendiScritture(): Promise<void> {
  return coda.then(
    () => undefined,
    () => undefined,
  )
}
