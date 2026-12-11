/**
 * Impostazioni della società.
 */
export interface ClubConfig {
  clubName: string
  clubShort: string
  logo: string
  season: string
  drive: { url: string }
  hiddenModules: readonly string[]
  demo: boolean
  checked: boolean
  incremental: boolean
  search: boolean
}

const demo = import.meta.env.DEV && import.meta.env.MODE === 'demo'
export const config = {
  demo,
  checked: !demo && import.meta.env.VITE_CHECK_WRITES === 'true',
  incremental: import.meta.env.VITE_INCREMENTAL === 'true',
  search: demo || import.meta.env.VITE_GLOBAL_SEARCH === 'true',
  hiddenModules: (import.meta.env.VITE_HIDE_MODULES ?? '')
    .split(',')
    .map((x: string) => x.trim())
    .filter(Boolean) as string[],
  logo: `${import.meta.env.BASE_URL}logo.png`,
  clubName: demo ? 'Società demo' : import.meta.env.VITE_CLUB_NAME || 'U.S. Riolunato',
  clubShort: import.meta.env.VITE_CLUB_SHORT || 'US',
  season: '2026/27',

  /**
   * Collegamento al Drive del Riolunato tramite lo script Apps Script.
   * - url: l'indirizzo del web app (finisce con /exec). È solo un indirizzo:
   *   senza la chiave risponde "non autorizzato", quindi non è un segreto.
   *   Se vuoto, l'app salva solo nel browser (offline / sviluppo).
   *
   * La CHIAVE (secret) NON sta qui: si inserisce al login come password e
   * resta nel browser del dispositivo. Vedi src/core/api/driveStore.ts.
   */
  drive: {
    url: demo
      ? ''
      : ((import.meta.env.VITE_DRIVE_URL ??
          'https://script.google.com/macros/s/AKfycbx3YlsHy770N-0ppMC1iB_oBciIi11tiNdUC1TVCj-FWNWKpU9BpUOFBZtUH-Vm96fz/exec') as string),
  },
} as const satisfies ClubConfig
