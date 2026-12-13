# Guida al branch di prova

## Provare senza collegarsi al Drive

Usa Node 24. Esegui `npm ci` e poi `npm run demo`. Apri [la demo](http://127.0.0.1:5199/tests/demo.html). Il server è vincolato a localhost. Per una prova senza server esegui anche `npm run preview:pr` e apri `dist-demo/Anteprima.html` in Chromium. La pipeline delle PR conserva questo HTML interattivo per sette giorni. Non inserire dati reali.

1. In **Demo · Cerca e verifica**, cerca “Gianmarco” e apri il profilo.
2. Cambia una partita o aggiungi un movimento di prova. Verifica i filtri di Conti e il saldo.
3. Cancella un elemento, attendi il termine della finestra di annullamento e ricarica. Apri **Cestino** nel pannello demo.
4. Controlla la tabella e l'orario prima di ripristinare. La demo ripristina l'intera versione precedente della tabella. Rifiuta il ripristino se nel frattempo sono cambiate altre righe della stessa tabella.
5. Apri [il catalogo](http://127.0.0.1:5199/tests/catalogo.html) per provare intestazioni, statistiche, filtri, importi, date ed elenchi. [La pagina per testi lunghi e grafici](http://127.0.0.1:5199/tests/resilience.html) completa gli esempi.

La demo scrive le tabelle nel prefisso locale `us-demo:` e conserva le ultime 50 versioni nel database IndexedDB `us-demo-archivio`, schema 1. Se IndexedDB è momentaneamente indisponibile, il registro riprova dopo cinque secondi e all'avvio successivo. Il registro esclude le operazioni dirette sui file. Un ripristino non annulla automaticamente altri movimenti correlati. Per ripartire da zero cancella i dati del sito sulla sola origine di prova 127.0.0.1 porta 5199.

## Compatibilità

La configurazione normale usa le chiavi esistenti, le rotte hash originali e l'indirizzo Drive già configurato. La cache non consente l'accesso prima della conferma delle tabelle. I documenti possono arrivare dopo. In configurazione standard restano disattivati offline, coda persistente e backup estesi. La funzione di backup dei Conti già presente continua a dipendere dai trigger installati sullo script reale.

Per la prova normale non occorre aggiornare Apps Script. I quattro sorgenti precedenti sono stati spostati, senza modifiche, in `backend/apps-script/`. I file di aggiornamento storici sono alternative parziali al sorgente completo. Non concatenare l'intera cartella.

## Funzioni facoltative

Imposta le variabili in `.env.local` e riavvia Vite o ricrea la build. Di default tutte le opzioni sperimentali sono spente. Le variabili VITE sono visibili al client e non devono contenere segreti.

| Variabile | Effetto |
| --- | --- |
| `VITE_GLOBAL_SEARCH=true` | Ricerca locale tra tesserati, partite, liste, movimenti e nomi dei documenti caricati. Al massimo 30 risultati. |
| `VITE_HIDE_MODULES=/social,/piazzati` | Nasconde le voci dal menu e dalle scorciatoie. Le rotte restano disponibili. Non concede né revoca permessi. |
| `VITE_CLUB_NAME` e `VITE_CLUB_SHORT` | Personalizzano il nome dove si usa la configurazione. Per ogni società prepara una build distinta con `VITE_CLUB_ID` univoco e URL Drive dedicato. Configura `VITE_CLUB_LOGO` (nome in public), `VITE_PRIMARY`, `VITE_ACCENT` (#RRGGBB), `VITE_CLUB_SLOGAN` e `VITE_SEASON`. Verifica anche le immagini con marchi incorporati. |
| `VITE_DRIVE_URL` | URL del deployment di prova. Un valore esplicitamente vuoto attiva il ripiego locale. Una variabile assente usa il Drive predefinito. |
| `VITE_INCREMENTAL=true` | Richiede la conferma delle tabelle già ricevute in questa sessione. |
| `VITE_CHECK_WRITES=true` | Verifica le modifiche concorrenti per le singole righe gestite dal DataProvider. Richiede il blocco conflitti. |
| `VITE_MODULES=true` | Personalizzazione locale del menu. Le autorizzazioni restano invariate. |
| `VITE_OFFLINE=true` | Abilita ricerca, scritture controllate e coda persistente per le singole righe supportate. |
| `VITE_TABLE_BACKUPS=true` | Pannello amministratore per backup e ripristino delle tabelle. |

### Prova offline

Installa prima l'aggiornamento nel progetto di prova. Usa HTTPS o localhost. Al primo accesso online attendi la sincronizzazione completa e l'installazione della PWA, che precarica anche i moduli pesanti. Scollega la rete, modifica una riga di prova, riapri e riconnetti. Verifica lo stato della coda ed eventuali conflitti. Per file, allegati, importazioni massive e funzioni dirette dello script serve la rete.

IndexedDB conserva sul dispositivo dati in chiaro separati per società e URL, con migrazione locale allo schema 2 e storico limitato a 100 operazioni. Usa solo dispositivi fidati. Prima di uscire, cambiare ambiente, disattivare la funzione o cancellare i dati del browser, verifica che la coda sia vuota. Il logout cancella l'archivio offline.

## Estensioni Apps Script

Prima prova su una copia con dati fittizi e un deployment separato. Mantieni gli ID, le proprietà e la configurazione del tuo ambiente. Usa il sorgente completo con Management e avvio rapido. Rimuovi eventuali vecchi blocchi opzionali delta e conflitti. Incolla una sola volta in fondo [Aggiornamento-US.gs](../backend/apps-script/Aggiornamento-US.gs), sostituendo l’eventuale blocco BEGIN/END GESTIONALE US V2. I singoli moduli elencati sotto sono già inclusi. Salva e crea una nuova versione del deployment di prova. Attiva il relativo flag nel frontend di prova solo dopo la pubblicazione.

- [delta-opzionale.gs](../backend/apps-script/delta-opzionale.gs) avvolge la lettura multipla. Lo script legge le tabelle come prima e calcola un'impronta SHA-256. Se coincide, risponde senza le righe. Riduce i dati trasmessi nelle riletture. Non riduce il numero di fogli letti. Con il vecchio script arrivano ancora le liste complete.
- [conflitti-opzionale.gs](../backend/apps-script/conflitti-opzionale.gs) richiede il sorgente completo con Management, ricevute e lock. Per creazione, modifica, ripristino ed eliminazione di una riga confronta lo stato atteso con quello sul foglio sotto lock. Esclude documenti, operazioni dirette fuori dal provider e sostituzioni di massa. Un vecchio server non riconosce le nuove azioni e le rifiuta. Il client non riprova con una scrittura senza controllo. In caso di timeout o errore di rete il client effettua un solo nuovo tentativo con lo stesso ID se la sessione è ancora valida. In caso di conflitto copia la modifica locale, ricarica e verifica i dati più recenti prima di reinserirla.

- `backup-tabelle.gs` gestisce una copia manuale e sette giornaliere a rotazione, con trigger attivabile da amministratore. Imposta la proprietà script `US_STAGIONE` (es. 2026/27) se manca il foglio Stagioni. Controlla cartella, autorizzazioni e quote nel progetto demo. Il ripristino riguarda una tabella alla volta, verifica la versione e crea una copia di sicurezza. Le copie precedenti vengono convertite in memoria. Sono esclusi i file binari.

### Verificare e pubblicare su un progetto di prova

`npm run backend:build` rigenera il blocco unificato. `npm run backend:check` verifica che corrisponda ai sorgenti. I test usano un sostituto locale di clasp. La pipeline non pubblica Apps Script.

In alternativa all’incolla manuale, solo per progetti a sorgente unico con clasp 3.4.1 autenticato, imposta `US_SCRIPT_ID`, `US_DEPLOYMENT_ID` e `US_PROJECT_HASH` (SHA-256 esadecimale dell’intero sorgente scaricato con clasp clone e revisionato). `npm run backend:deploy` clona in una directory temporanea, controlla l’impronta, aggiorna il codice e ripubblica il deployment indicato. Conserva una copia originale. Se il push riesce e la pubblicazione fallisce, verifica il progetto prima di riprovare.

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

## Area tesserati

Per una prova isolata, esegui `npm run demo` e apri Impostazioni → Prova come giocatore. Il codice `demo` funziona esclusivamente nella demo locale con un profilo fittizio. Per verificare anche la gestione amministrativa con risposte simulate esegui `node tests/tesserati-browser.mjs` con Chromium disponibile.

Per l’ambiente Google separato di prova aggiorna il blocco unificato come descritto sopra e usa una build collegata al relativo deployment. Il modulo tesserati è incluso in Aggiornamento-US.gs. Non incollarlo una seconda volta.

1. Accedi al Management. Seleziona la stagione e apri Impostazioni → Accessi tesserati. Scegli un giocatore della rosa e genera il codice. Sono esclusi ospiti, extra e dirigenti senza ruolo di giocatore.
2. Verifica l’identità del destinatario e consegna privatamente il link e il codice personale. Non condividere la chiave della società. Il codice è una credenziale trasferibile, chi ne dispone vede la scheda associata. Usa un dispositivo senza sessione della dirigenza.
3. Il link termina in `#/tesserati`. Il codice è valido 90 giorni per quella stagione. La generazione di un nuovo codice annulla il vecchio. Revoca l’accesso prima di rimuovere un giocatore dalla rosa. La revoca blocca le successive letture. I dati già visualizzati possono restare a schermo fino all’aggiornamento, all’uscita o per 15 minuti dall’ultima lettura.
4. Per aggiornare la classifica apri Classifica, verifica la tabella UISP o API e premi **Pubblica per i tesserati**. Ripeti dopo ogni aggiornamento. La tabella pubblicata contiene squadra, gare e punti. La funzione non supporta widget esterni.
5. Le partite e le statistiche vengono rilette all’accesso o con Aggiorna. I risultati sono in ordine casa–trasferta. Le statistiche includono le amichevoli. La scheda non comprende documenti, dati sanitari, contatti, quote o valutazioni.

La vista usa solo la richiesta `tesseratoLeggi`. Il server ricava ID e stagione dalla concessione, ricontrolla la rosa e restituisce un elenco esplicito di campi. Codice e risposta restano in memoria nel client. Le proprietà del progetto Apps Script conservano impronta, ID, stagione e scadenza oltre alle classifiche pubblicate. La vista richiede rete e non usa la coda offline.

## Opzioni su GitHub Pages

In Settings → Secrets and variables → Actions → Variables crea una Repository variable per ciascuna opzione che vuoi abilitare. Il valore è la stringa minuscola `true`. Se assente, o con valore `false`, il flag resta spento.

- `VITE_GLOBAL_SEARCH` e `VITE_MODULES` si possono abilitare indipendentemente.
- Installa e verifica il blocco unificato prima di abilitare `VITE_INCREMENTAL`, `VITE_CHECK_WRITES`, `VITE_TABLE_BACKUPS` o `VITE_OFFLINE`. Offline abilita automaticamente ricerca e controllo scritture.
- Per applicare i cambiamenti usa Actions → Deploy su GitHub Pages → Run workflow → main. Avvia una nuova esecuzione. Le opzioni sono incorporate in fase di build. Controlla il job deploy e riapri la PWA.
- Nessuna password, chiave o codice tesserato va inserito nelle variabili VITE. L'area tesserati richiede il backend aggiornato e non ha un flag separato.

### Scheda sportiva e presenze

La scheda mostra le statistiche del titolare del codice, la prossima gara e l’ultimo risultato. La sezione Partite integra gli appuntamenti, separa i rinvii e mostra solo i dati individuali del titolare per le partite già giocate. I totali di squadra sono aggregati.

La classifica allenamenti è visibile ai giocatori abilitati della stessa stagione. Comprende la rosa ordinaria, esclude ospiti, extra e soli dirigenti e conta le sedute fino a oggi in Italia. A pari presenze assegna la stessa posizione. Il server restituisce solo cognome e iniziale, conteggio e indicazione della propria riga. I compagni possono comunque riconoscersi. Non condividere il codice e revocarlo quando non è più necessario.

Al ritorno in primo piano la pagina ricontrolla il codice. Dopo 15 minuti dall’ultima lettura si chiude. L’area dipende dalla connessione e dal blocco aggiornato di Apps Script. Nessun trigger o flag aggiuntivo per le presenze. Prima di distribuire il frontend e il blocco unificato usa un progetto di prova con soli file fittizi.
