const env = import.meta.env ?? {}
export const demoMode = env.MODE === 'demo'
export const clubId = demoMode ? 'us-demo' : (env.VITE_CLUB_ID || 'usriolunato')
if (!/^[a-z0-9][a-z0-9-]{0,48}$/.test(clubId) || (!demoMode && clubId === 'us-demo'))
  throw Error('Identificativo società non valido')
export const prefix = clubId + ':'
export const clubName: string = demoMode ? 'Società demo' : env.VITE_CLUB_NAME || 'U.S. Riolunato'
if (/[<>&"\r\n]/.test(clubName)) throw Error('Nome società non valido per la stampa')
export const clubLabel = clubName === 'U.S. Riolunato' ? 'Riolunato' : clubName
export const clubSlug = clubId === 'usriolunato' ? 'riolunato' : clubId
export const slogan = env.VITE_CLUB_SLOGAN || '#FORZA' + clubLabel.toUpperCase().replace(/[^A-Z0-9]/g, '')
const logo = env.VITE_CLUB_LOGO || 'logo.png'
if (!/^[a-zA-Z0-9_-]+\.(png|webp|svg)$/.test(logo)) throw Error('Logo non valido')
export const logoUrl = (env.BASE_URL || '/') + logo
export const primary = /^#[a-f0-9]{6}$/i.test(env.VITE_PRIMARY || '') ? env.VITE_PRIMARY : undefined
export const accent = /^#[a-f0-9]{6}$/i.test(env.VITE_ACCENT || '') ? env.VITE_ACCENT : undefined
