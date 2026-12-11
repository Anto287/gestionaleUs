# Guida al branch di prova

## Provare senza collegarsi al Drive

Usa Node 24. Esegui `npm ci` e poi `npm run demo`. Apri [la demo](http://127.0.0.1:5199/tests/demo.html). Il server è vincolato a localhost. La modalità demo è disponibile solo in sviluppo. Non inserire dati reali.

1. In **Demo · Cerca e verifica**, cerca “Gianmarco” e apri il profilo.
2. Cambia una partita o aggiungi un movimento di prova. Verifica i filtri di Conti e il saldo.
3. Cancella un elemento, attendi il termine della finestra di annullamento e ricarica. Apri **Cestino** nel pannello demo.
4. Controlla la tabella e l'orario prima di ripristinare. La demo ripristina l'intera versione precedente della tabella. Rifiuta il ripristino se nel frattempo sono cambiate altre righe della stessa tabella.
5. Apri [il catalogo](http://127.0.0.1:5199/tests/catalogo.html) per provare intestazioni, statistiche, filtri, importi, date ed elenchi. [La pagina per testi lunghi e grafici](http://127.0.0.1:5199/tests/resilience.html) completa gli esempi.

La demo scrive le tabelle nel prefisso locale `us-demo:` e conserva le ultime 50 versioni nel database IndexedDB `us-demo-archivio`, schema 1. Se IndexedDB è momentaneamente indisponibile, il registro riprova dopo cinque secondi e all'avvio successivo. Il registro esclude le operazioni dirette sui file. Un ripristino non annulla automaticamente altri movimenti correlati. Per ripartire da zero cancella i dati del sito sulla sola origine di prova 127.0.0.1 porta 5199.

## Compatibilità

La configurazione normale usa le chiavi esistenti, le rotte hash originali e l'indirizzo Drive già configurato. La cache non consente l'accesso prima della conferma delle tabelle. I documenti possono arrivare dopo. L'accesso offline ai dati reali, il ripristino generalizzato e la ripetizione di scritture dopo la chiusura del browser restano esclusi. La funzione di backup dei Conti già presente continua a dipendere dai trigger installati sullo script reale.

Per la prova normale non occorre aggiornare Apps Script. I quattro sorgenti precedenti sono stati spostati, senza modifiche, in `backend/apps-script/`. I file di aggiornamento storici sono alternative parziali al sorgente completo. Non concatenare l'intera cartella.

## Funzioni facoltative

Imposta le variabili in `.env.local` e riavvia Vite o ricrea la build. Di default tutte le opzioni sperimentali sono spente. Le variabili VITE sono visibili al client e non devono contenere segreti.

| Variabile | Effetto |
| --- | --- |
| `VITE_GLOBAL_SEARCH=true` | Ricerca locale tra tesserati, partite, liste, movimenti e nomi dei documenti caricati. Al massimo 30 risultati. |
| `VITE_HIDE_MODULES=/social,/piazzati` | Nasconde le voci dal menu e dalle scorciatoie. Le rotte restano disponibili. Non concede né revoca permessi. |
| `VITE_CLUB_NAME` e `VITE_CLUB_SHORT` | Personalizzano il nome dove si usa la configurazione. Il tema, il manifest e i modelli con marchi incorporati sono ancora specifici per la società. |
| `VITE_DRIVE_URL` | URL del deployment di prova. Un valore esplicitamente vuoto attiva il ripiego locale. Una variabile assente usa il Drive predefinito. |
| `VITE_INCREMENTAL=true` | Richiede la conferma delle tabelle già ricevute in questa sessione. |
| `VITE_CHECK_WRITES=true` | Verifica le modifiche concorrenti per le singole righe gestite dal DataProvider. Richiede il blocco conflitti. |

## Estensioni Apps Script

Prima prova su una copia con dati fittizi e un deployment separato. Mantieni gli ID, le proprietà e la configurazione del tuo ambiente. Per ogni estensione desiderata aggiungi il contenuto una sola volta in fondo al sorgente completo, dopo gli aggiornamenti precedenti. Salva e crea una nuova versione del deployment di prova. Attiva il relativo flag nel frontend di prova solo dopo la pubblicazione.

- [delta-opzionale.gs](../backend/apps-script/delta-opzionale.gs) avvolge la lettura multipla. Lo script legge le tabelle come prima e calcola un'impronta SHA-256. Se coincide, risponde senza le righe. Riduce i dati trasmessi nelle riletture. Non riduce il numero di fogli letti. Con il vecchio script arrivano ancora le liste complete.
- [conflitti-opzionale.gs](../backend/apps-script/conflitti-opzionale.gs) richiede il sorgente completo con Management, ricevute e lock. Per creazione, modifica, ripristino ed eliminazione di una riga confronta lo stato atteso con quello sul foglio sotto lock. Esclude documenti, operazioni dirette fuori dal provider e sostituzioni di massa. Un vecchio server non riconosce le nuove azioni e le rifiuta. Il client non riprova con una scrittura senza controllo. In caso di timeout o errore di rete il client effettua un solo nuovo tentativo con lo stesso ID se la sessione è ancora valida. In caso di conflitto copia la modifica locale, ricarica e verifica i dati più recenti prima di reinserirla.

Per tornare al funzionamento precedente, disattiva prima i flag e ricrea la build. I client precedenti continuano a usare le stesse azioni. Se necessario ripristina il deployment Google precedente. Nessuna migrazione dei fogli è richiesta.

## Dove intervenire

| Percorso | Responsabilità |
| --- | --- |
| `src/app` | Navigazione, layout e rotte lazy |
| `src/features/<modulo>` | Pagine e componenti di dominio |
| `src/shared` | Componenti e hook riutilizzati |
| `src/collections.ts` | Elenco delle raccolte e tipi dei record |
| `src/data` | Stato React, snapshot della stagione, blocco di avvio e messaggi di sincronizzazione |
| `src/core` | Autenticazione, API, cache e coda sincronizzata |
| `src/lib` | Funzioni di dominio riutilizzate da più moduli |

Per una nuova raccolta aggiorna sia COLLECTIONS sia CollectionMap e verifica se è globale o stagionale. Usa useCollection con il nome letterale. Il tipo dei record è dedotto. Per condividere una dipendenza tra moduli estraila in shared o lib e verifica il grafo con `npm run test:architecture`.

## Verifiche

Con Chromium disponibile tramite `npx playwright install chromium` o `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`, esegui `npm run verify`. La pipeline separa build, browser, layout e demo. I limiti della build sono 550.000 byte per file JS/CSS e 5.900.000 byte totali prima della compressione. La copertura di `npm run test:coverage` riguarda i file caricati dai test Node. Le prove Playwright sono separate.

Per il confronto visivo, prepara un secondo checkout con le dipendenze installate ed esegui `npm run test:visual -- ../baseline`. Le immagini diverse vengono scritte in `/tmp/us-visual`. La verifica usa viewport di 390, 768 e 1440 pixel. L'anteprima della PR è un artefatto di build, senza pubblicazione su Pages.
