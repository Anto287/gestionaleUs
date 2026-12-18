import { execFileSync } from 'node:child_process'

const REPO = 'https://github.com/Anto287/gestionaleUs'
const VERSIONE_INIZIALE = '1.2.0'
const MAX_VOCI = 20

// Le note di una funzionalità ritirata non devono più descriverla come disponibile.
const noteRiviste = new Map([
  [26, 'Rinnova il promemoria compleanni e uniforma le scorciatoie di Panoramica'],
  [27, 'Ripristina il comportamento precedente dei campi di Rosa e Dati società'],
])

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim()
}

// Commit che non cambiano l’app (prove, documentazione, manutenzione): non spostano la versione.
const SENZA_RILASCIO = /^(test|docs|chore|ci|build|style|refactor)(?:\([^)]+\))?:\s+\S/

function modifica(titolo) {
  const match = /^(fix|feat|perf)(?:\([^)]+\))?(!)?:\s+(\S.*)$/.exec(titolo)
  if (!match || (match[1] !== 'feat' && match[2])) {
    throw new Error(`Titolo o commit non valido: «${titolo}». Inizia con fix:, feat:, feat!: o perf: e aggiungi una descrizione.`)
  }
  return { tipo: match[1], salto: match[2] ? 'major' : match[1] === 'feat' ? 'minor' : 'patch', nota: match[3] }
}

if (process.argv[2] === '--titolo') {
  modifica(process.argv[3] ?? '')
  process.exit(0)
}

// Il commit che introduce questo script sulla linea principale è il rilascio 1.2.0.
const partenza = git('log', '--first-parent', '--diff-filter=A', '--format=%H', '-1', '--', 'scripts/versione-app.mjs')
if (!partenza) throw new Error('Impossibile trovare il commit iniziale della versione dell’app')

let [major, minor, patch] = VERSIONE_INIZIALE.split('.').map(Number)
const novita = [{
  versione: VERSIONE_INIZIALE,
  tipo: 'feat',
  nota: 'Introduzione del numero di versione del gestionale',
  giorno: git('show', '-s', '--format=%cs', partenza),
  url: `${REPO}/commit/${partenza}`,
}]

const messaggi = git('log', '--first-parent', '--reverse', '--format=%H%x00%cs%x00%B%x00', `${partenza}..HEAD`)
const campi = messaggi ? messaggi.split('\0') : []
for (let i = 0; i + 2 < campi.length; i += 3) {
  const [hash, giorno, messaggio] = campi.slice(i, i + 3).map((campo) => campo.trim())
  const [oggetto, ...corpo] = messaggio.split('\n')
  const merge = /^Merge pull request #(\d+) from /.exec(oggetto)
  const titolo = merge ? corpo.find((riga) => riga.trim())?.trim() ?? oggetto : oggetto
  if (SENZA_RILASCIO.test(titolo)) continue
  const { tipo, salto, nota } = modifica(titolo)
  const squash = / \(#(\d+)\)$/.exec(nota)
  const numero = Number(merge?.[1] ?? squash?.[1] ?? 0)

  if (salto === 'major') {
    major += 1
    minor = 0
    patch = 0
  } else if (salto === 'minor') {
    minor += 1
    patch = 0
  } else {
    patch += 1
  }

  novita.push({
    versione: `${major}.${minor}.${patch}`,
    tipo,
    nota: numero
      ? (noteRiviste.get(numero) ?? nota.replace(/ \(#\d+\)$/, '')).slice(0, 180)
      : 'Aggiornamento del gestionale',
    giorno,
    url: numero ? `${REPO}/pull/${numero}` : `${REPO}/commit/${hash}`,
  })
}

if (process.argv[2] === '--changelog') {
  console.log(JSON.stringify(novita.reverse().slice(0, MAX_VOCI)))
} else {
  console.log(`${major}.${minor}.${patch}`)
}
