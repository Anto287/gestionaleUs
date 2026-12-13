# U.S. Riolunato — Gestionale

[Mappa del progetto e guida ai file](STRUTTURA.md)

Web app in React + TypeScript + Vite per gestire la società.
Design minimal, accesso protetto da password, dati destinati a Google Drive.

## Prova isolata

Con Node 24, esegui `npm ci` e `npm run demo`. Si apre una sessione locale su
[localhost](http://127.0.0.1:5199/tests/demo.html) con dati fittizi, senza collegamento al Drive.
Per una demo HTML autonoma esegui `npm run preview:pr` e apri `dist-demo/Anteprima.html`. Vedi la [guida a offline, backup, società e Apps Script](docs/architettura.md).

## Avvio

```bash
npm install
npm run dev
```

## Accesso

All'apertura viene chiesta una password. La schermata di login è solo UX: la
protezione vera sta nel backend Apps Script, che rifiuta ogni richiesta senza
la chiave giusta. La password non è scritta nel codice — si digita al login e
resta nel browser di ogni dispositivo (`localStorage`).

La chiave è la costante `SECRET` in `backend/apps-script/apps-script.gs`. Deve essere **lunga
e casuale** (20+ caratteri; genera con `openssl rand -hex 10`). Per cambiarla:
aggiorni `SECRET`, ripubblichi lo script **aggiornando il deployment esistente**
(così l'URL `/exec` non cambia) e rifai il login su ogni dispositivo.

Difese lato Apps Script: confronto della chiave a tempo costante e ritardo di
1 secondo sui tentativi con chiave errata (freno al brute force). La chiave
viaggia sempre nel corpo delle richieste POST, mai nell'URL.

## Sezioni

- **Panoramica** — colpo d'occhio: saldo cassa, articoli sotto scorta, prossima partita
- **Rosa** — giocatori e statistiche (presenze calcolate dagli allenamenti)
- **Allenamenti** — sedute e presenze dei giocatori
- **Calci piazzati** — chi batte e chi va dove sulle palle ferme, con foglio da stampare
- **Distinte** — formazioni per la partita, stampabili
- **Magazzino** — scorte del bar con soglia di riordino
- **Conti** — entrate/uscite, saldo, insoluti (da incassare / da pagare)
- **Spese condivise** — conti in comune con altre società (chi ha anticipato, percentuali, saldo)
- **Documenti** — archivio file della società
- **Archivio** — documenti (fronte/retro) e foto dei tesserati
- **Impostazioni** — gestione delle stagioni

## Stagioni

Il gestionale dura più stagioni. Da **Impostazioni** puoi:

- cambiare la stagione attiva;
- crearne una nuova (parte con le cartelle vuote), con l'opzione di copiare la
  rosa dalla stagione attiva azzerando le statistiche;
- eliminarne una (con tutti i suoi dati).

Ogni stagione tiene i suoi dati separati: la chiave di ogni raccolta è
`<stagione>/<raccolta>` (es. `2026/27/allenamenti`). Sul Drive ogni stagione
diventerà una cartella dedicata con un file per sezione. La logica sta in
`src/season/SeasonContext.tsx`.

## Calci piazzati

Chi batte angoli, punizioni e rimesse, chi attacca i pali quando battiamo noi e
chi sta in barriera (dal primo al quinto), sui pali e sul corto quando battono
loro. Il catalogo degli incarichi è in `src/lib/piazzati.ts`: aggiungerne o
toglierne uno è una riga, la pagina e il foglio stampato si adeguano da soli.

- La scheda è **una per stagione** (collezione `calciPiazzati`) e si salva a
  ogni scelta: non c'è un bottone «salva».
- «Stampa (PDF)» produce un foglio A4 (`src/features/piazzati/foglio.ts`). Con la
  casella **«Stampa il foglio vuoto»** esce lo stesso foglio senza nomi, da
  riempire a penna.
- In **Distinte**, la casella «Allega il foglio dei calci piazzati» (spenta di
  serie) aggiunge quel foglio vuoto come seconda pagina del PDF della distinta.

## Spese condivise

Le spese divise con un'altra società (campo, manutenzione, pulmino…) stanno in
una sezione loro. Di ogni spesa si segna **quanto è costata in tutto**, **chi
l'ha anticipata** e la **percentuale a carico nostro**: da lì l'app calcola chi
deve dare quanto a chi e lo tiene aperto finché non si salda.

- «Segna come saldata» chiede la data e, se vuoi, crea il **movimento gemello
  nei Conti** (entrata se ci rimborsano, uscita se paghiamo noi). Riaprendo il
  conto il movimento viene tolto, come per i versamenti delle quote.
- Lo **scontrino** si può fotografare o caricare: finisce nella cartella
  Documenti della stagione (rimpicciolito, se è una foto) con un nome
  parlante, e si rivede dalla spesa con l'anteprima di stampa.
- Come i Conti, le spese condivise **non sono divise per stagione**: un conto in
  sospeso non deve sparire al cambio di annata. Sul Drive finiscono in una
  cartella `globale` creata da sola. Il formato del foglio è definito in `backend/apps-script/apps-script.gs`.

## Archivio tesserati

Documenti e foto dei tesserati stanno in **due cartelle loro sul Drive**, fuori
dalla cartella del gestionale: sono di prima dell'app e non vanno toccate. I
loro id si impostano nello script (`ARCHIVIO_DOCUMENTI_ID`, `ARCHIVIO_FOTO_ID`).

I file si agganciano ai tesserati leggendone il nome, con la regola già in uso:

- documenti → `Nome_Cognome_fronte.jpg` (oppure `_retro`)
- foto → `NOME COGNOME.jpg`

Il confronto ignora accenti, maiuscole, apostrofi e l'ordine di nome e cognome
(`PERRA ANDREA` trova Andrea Perrà). Chi non corrisponde a nessuno in rosa
finisce in «Senza corrispondenza» e resta dov'è. Per gli **omonimi** serve la
data di nascita nel nome (`Nome_Cognome_12-05-1999_fronte.jpg`): l'app la mette
da sola quando in rosa ci sono due tesserati con lo stesso nome.

Caricando un file si scrivono solo nome, cognome e se è fronte o retro: il nome
lo compone l'app. Le immagini vengono rimpicciolite nel browser (lato max 2000
px, JPEG) prima di partire. Un file con lo stesso nome viene sostituito — nel
cestino del Drive resta comunque recuperabile.

I file **non** vengono condivisi via link: sono documenti d'identità e restano
privati, l'app li legge passando dallo script. Le funzioni dell'archivio si trovano in `backend/apps-script/apps-script.gs`.

## Dati e Google Drive

Il Drive **è** il database: non c'è nessun altro server. L'app parla con uno
script Apps Script pubblicato come web app; lo script legge e scrive i fogli
dentro la cartella della società (vedi la struttura in cima al file dello
script). Se ometti `VITE_DRIVE_URL`, l'app usa l'indirizzo predefinito.
Per la modalità locale puoi impostare esplicitamente `VITE_DRIVE_URL=` oppure avviare la demo.

- `src/shared/hooks/useCollection.ts` — l'unico modo in cui le pagine leggono/scrivono i dati
- `src/data/DataProvider.tsx` — carica tutte le raccolte della stagione e le tiene in memoria
- `src/core/api/driveStore.ts` — il ponte con lo script (POST con la chiave nel corpo)
- `src/core/storage/storage.ts` — il ripiego su localStorage quando il Drive non è configurato
- `src/types.ts` — i modelli dati (una raccolta = un foglio sul Drive)

Le raccolte sono elencate in `src/collections.ts`: aggiungerne una è sicuro,
il foglio nasce al primo salvataggio. `conti` e `speseCondivise` non sono
divise per stagione (vedi `COLLEZIONI_GLOBALI` in `src/data/snapshot.ts`).

## Provare in locale senza toccare il Drive

```bash
VITE_DRIVE_URL= npm run dev
```

Così i dati restano nel browser: il login accetta qualsiasi password e le
raccolte si possono precaricare da console con
`localStorage.setItem('usriolunato:2026/27/giocatori', '[...]')`.

## Sincronizzazione e ricevute dei Conti

- All’avvio si attende la conferma della stagione e il caricamento di tutte le
  17 tabelle da Drive prima di mostrare menu e comandi, anche con cache locale.
  Se una tabella manca o contiene una risposta non valida, resta la schermata
  di caricamento con **Riprova**. Immagini e documenti si caricano quando servono.
  Gli aggiornamenti successivi avvengono senza bloccare il lavoro.

- Le raccolte vengono rilette all'apertura, al rientro nella scheda/PWA,
  quando torna la connessione e ogni **60 secondi** mentre l'app è visibile.
  «Aggiorna» forza la lettura; lo stato indica l'ultimo aggiornamento completo.
  L'elenco dell'archivio tesserati segue gli aggiornamenti quando si usa la Rosa o l'Archivio.
- Apps Script non offre una socket in questa architettura: è polling, quindi
  le modifiche fatte da altri dispositivi non compaiono istantaneamente.
  Non occorrono servizi aggiuntivi o modifiche allo script per la rilettura.
- Le risposte remote non sovrascrivono raccolte modificate durante la lettura,
  con scritture in corso o fallite. In caso di errore usare **Riprova salvataggio**
  prima di chiudere l'app o cambiare stagione: la coda di recupero vive nella
  sessione, non è una coda offline permanente. Modifiche contemporanee allo
  stesso record da dispositivi diversi restano soggette all'ultima scrittura.
- Ogni movimento può avere fino a **10 ricevute** (foto anche oltre 10 MB; PDF massimo 10 MB
  ciascuno), da fotocamera o file. Le foto sono ridimensionate e i file salvati
  tramite l'azione `upload` già usata per le spese condivise. I metadati sono
  incorporati nel movimento, per mantenere il collegamento tra stagioni.
  Scollegare un allegato non elimina il documento originale dal Drive.
- **Esporta PDF** apre filtri indipendenti, inizializzati da quelli della lista:
  periodo inclusivo, ricerca, tipo, stato, categoria, controparte, anno/mese,
  importo e presenza di ricevute. Si possono vedere l'anteprima, scaricare il
  PDF o aprirlo per stamparlo. Il netto riguarda solo i saldati selezionati;
  crediti e debiti ancora aperti sono riepilogati separatamente.
- Su mobile i grafici dei conti sono richiusi inizialmente per dare priorità
  ai movimenti; desktop e tablet mantengono i controlli adattabili.

Verifiche locali (Node 24): `npm ci`, `npm test`, `npm run lint`, `npm run build`.

Il controllo completo dell'interfaccia usa un Drive simulato e non scrive dati
reali: `npx playwright install chromium`, poi `npm run test:browser`.
Verifica caricamento ricevute, anteprima/download PDF, cinque larghezze,
recupero dei salvataggi falliti, rientro in app e aggiornamento periodico.
`npm run test:layout` controlla 20 schermate in entrambi i temi a 320, 390,
768, 1024 e 1440 px, oltre a 56 finestre e 44 varianti di schede/editor.
Verifica sforamenti, etichette dei pulsanti, titoli e dimensioni dell’editor.
Le schermate e i PDF di prova sono temporanei in `/tmp/us-*`; in CI le
schermate sono disabilitate, ma restano tutti i controlli geometrici.


## Prestazioni

- Panoramica, grafici dei Conti ed esportazione PDF si caricano quando servono.
  Su telefono, i grafici richiusi non scaricano Recharts finché non vengono aperti.
- Foto e documenti dei tesserati si aggiornano entrando in Rosa/Archivio:
  nessuna lettura o miniatura dell'archivio mentre si lavora nei Conti.
- Un refresh con dati invariati conserva le liste e non invalida il contesto
  dei dati: evita di rifare calcoli, grafici e scritture della cache locale.
- I Conti mostrano 50 righe alla volta (paginazione desktop, Mostra altri su
  mobile). Ricerca, filtri, saldi e PDF continuano a usare tutti i movimenti.
- Il test prestazionale usa 300 movimenti, controlla il caricamento differito,
  verifica che la riapertura con cache aspetti il Drive e che i successivi
  aggiornamenti non blocchino i comandi. Non misura la latenza del backend Google reale.

## Management riservato

Cinque click sul logo entro tre secondi aprono l’accesso amministratore.
La sezione offre dispositivi rinominabili e registro condiviso delle attività,
con filtri, dettagli delle modifiche e accesso persistente fino alla disconnessione. Richiede lo
script aggiornato e la proprietà script `ADMIN_PASSWORD` (almeno 12 caratteri).
Vedi [attivazione, uso e limiti](docs/management.md). Il codice completo da
pubblicare su Google è in [backend/apps-script/apps-script.gs](backend/apps-script/apps-script.gs), con gli
ID e la chiave applicativa da ripristinare nella configurazione iniziale.

Le foto degli scontrini nei Conti sono convertite in JPEG prima dell'invio,
in scala di grigi, con lato massimo 1000 px e qualità 10%. Se superano
40 KB vengono ridotte ancora, fino a 640 px sul lato lungo. L'anteprima apre il file compresso
salvato su Drive. I PDF restano invariati; la compressione degli altri
documenti mantiene le impostazioni precedenti. Se una foto non è decodificabile,
il salvataggio viene fermato senza inviare l'originale pesante.

## Liste personalizzate e impostazioni admin

La voce **Liste** permette di creare più liste per stagione, ciascuna con nome,
descrizione e campi configurabili: testo, testo lungo, numero/importo, data, sì/no
e scelta da elenco. Campi obbligatori e ordine sono configurabili. Le voci si
possono cercare, aggiungere, modificare ed eliminare. Rinomine e riordinamenti
conservano i valori grazie agli identificativi stabili dei campi. Il tipo di un
campo già compilato resta bloccato; rimuovere un campo richiede conferma se ha
valori e lo nasconde dalle voci. Le raccolte `liste` e `righeLista` usano lo
stesso salvataggio Drive delle altre sezioni e vengono create al primo utilizzo.
Nessuna lista di esempio viene inserita automaticamente.

Nelle **Impostazioni**, le schede **Stagioni** e **Classifica** sono visibili solo
con accesso Management. La classifica è stata spostata dal Management.
Creazione, selezione e rimozione delle stagioni richiedono anche sul server una
sessione amministratore valida. La rimozione di una stagione conserva il
comportamento esistente: toglie la voce dall’elenco, senza cestinare la cartella Drive.

Per attivare il controllo server, aggiornare e ripubblicare il deployment
Google Apps Script esistente con `backend/apps-script/apps-script.gs`, conservando ID e SECRET,
oppure aggiornare il blocco aggiuntivo con `backend/apps-script/apps-script-aggiunta.gs`.
Pubblicare anche la nuova build frontend.

## Incassi per servizio e backup Conti

Da **Conti → Incassi per servizio** si crea un servizio e si aggiungono persone
dalla rosa o esterni. Il dovuto, gli importi pagati in contanti e con bonifico e
le consegne fanno parte del servizio. I movimenti di cassa si registrano a mano
nei Conti. I servizi sono condivisi tra le stagioni.

Per rendere disponibili i comandi in **Impostazioni → Backup e reset Conti**,
aggiorna il deployment esistente con il file completo
[backend/apps-script/apps-script.gs](backend/apps-script/apps-script.gs), conservando gli ID, il SECRET e
le proprietà del progetto. Pubblica una nuova versione del deployment e
autorizza l'accesso di Apps Script ai trigger se richiesto da Google.
Con una sessione Management attiva, premi **Attiva backup automatici**.
Le due copie automatiche vengono aggiornate ogni giorno tra le 3 e le 4 e la
domenica tra le 4 e le 5 (ora italiana). **Esegui backup ora** aggiorna la terza
copia. Gli snapshot del bilancio globale sono nella sottocartella **Backup Conti**
su Drive. Includono i riferimenti agli allegati già presenti su Drive.

**Ripristina Conti** sostituisce il bilancio con la copia scelta. **Reset Conti**
conserva i movimenti aperti e registra il saldo iniziale confermato dall'admin.
Il saldo proposto è quello attuale. Per poter recuperare i movimenti saldati
dopo un reset, salva una copia manuale prima di procedere.
