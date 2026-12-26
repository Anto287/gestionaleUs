# Gestionale US • Mappa del progetto

Apri la riga relativa alla modifica e segui gli import del modulo interessato. Per le istruzioni di configurazione consulta [Architettura e prove](docs/architettura.md). Per le convenzioni di interfaccia vedi [AGENTS.md](AGENTS.md).

Il frontend è una PWA React, TypeScript e Vite pubblicata su GitHub Pages. Google Apps Script gestisce le operazioni su Drive e Fogli Google. Il deploy del sito e la pubblicazione dello script sono indipendenti.

## Dove iniziare

| Intervento | File o cartella di partenza | Da verificare insieme |
| --- | --- | --- |
| Avvio, nuova pagina, menu | [main.tsx](src/main.tsx), [App.tsx](src/app/App.tsx) | [Layout](src/app/Layout.tsx), [nav](src/app/nav.ts), [moduli](src/features/) |
| Componenti, grafica e accessibilità | [UI condivisa](src/shared/ui/), [hook](src/shared/hooks/) | [CSS globale](src/styles/global.css), [tema](src/theme/TemaProvider.tsx), CSS del modulo |
| Login società | [Gate](src/shared/ui/Gate.tsx), [AuthContext](src/core/auth/AuthContext.tsx) | [Configurazione](src/config.ts), [profilo società](src/club.ts), [API Drive](src/core/api/driveStore.ts) |
| Amministratori e registro | [ManagementContext](src/management/ManagementContext.tsx), [schermate](src/features/management/) | [Guida Management](docs/management.md), controlli lato Apps Script |
| Tesserati in sola lettura | [AreaTesserati](src/features/tesserati/AreaTesserati.tsx), [stili](src/features/tesserati/tesserati.css) | [Codici e revoca](src/features/impostazioni/AccessiTesserati.tsx), [risposta del server](backend/apps-script/tesserati.gs) |
| Campo o raccolta dati | [Tipi](src/types.ts), [mappa delle raccolte](src/collections.ts) | [Stagione e cache](src/data/snapshot.ts), [SeasonContext](src/season/SeasonContext.tsx), fogli e backup |
| Salvataggi e conflitti | [useCollection](src/shared/hooks/useCollection.ts), [DataProvider](src/data/DataProvider.tsx) | [useScritture](src/data/useScritture.ts), [sincronizzazione](src/core/sync/), [API Drive](src/core/api/driveStore.ts) |
| Offline, rientro e aggiornamenti | [IndexedDB](src/core/storage/offline.ts), [coda visibile](src/data/SyncQueue.tsx) | [Registrazione PWA](src/pwa.ts), [Workbox](vite.config.ts), [archivio locale](src/core/storage/) |
| Allegati e documenti | [ArchivioProvider](src/data/ArchivioProvider.tsx), [archivio](src/features/archivio/) | [Documenti](src/features/documenti/), permessi e cartelle sul server |
| Backup e ripristino | [Pannello admin](src/features/impostazioni/BackupTabelle.tsx) | [Backup tabelle](backend/apps-script/backup-tabelle.gs), trigger Google e proprietà del progetto |

## Moduli funzionali

Le cartelle sono sotto [src/features](src/features/). Le funzioni di dominio riutilizzate da più pagine sono in [src/lib](src/lib/).

- **Squadra** — rosa, allenamenti, statistiche, tesserati. Confronta [presenze](src/lib/allenamenti.ts) con il calcolo nel backend dei tesserati se cambiano le regole.
- **Campionato e preparazione** — partite, calendario, avversari, classifica, formazione, piazzati, distinte. Per rinvii e duplicati consulta [partita.ts](src/lib/partita.ts). La pubblicazione della classifica avviene da [Classifica.tsx](src/features/classifica/Classifica.tsx).
- **Società** — conti, incassiServizi, spese, magazzino, manutenzioniPeriodiche, liste, datiSocieta, archivio, documenti.
- **Comunicazione e servizi** — social, loghi, dashboard, strumenti, impostazioni, management.

## Percorsi dei dati

1. **Dirigenza.** La pagina usa useCollection. DataProvider coordina caricamento, aggiornamento ottimistico e scritture. driveStore invia le richieste a Apps Script. Controlla se una tabella è globale o stagionale prima di cambiare chiavi o formati.
2. **Tesserati.** La rotta `#/tesserati` usa `tesseratoLeggi` separatamente dai provider della dirigenza. Il server determina giocatore e stagione dal codice. Mantieni espliciti i campi restituiti e prova revoca, scadenza e separazione dei profili. La visibilità nel menu non concede permessi.
3. **Backend.** In [backend/apps-script](backend/apps-script/) trovi il sorgente base e i blocchi storici. Modifica i moduli delta-opzionale, conflitti-opzionale, backup-tabelle, tesserati, management o classifica. Esegui `npm run backend:build` e `npm run backend:check` e includi nella modifica anche il file generato `Aggiornamento-US.gs`. Questo file sostituisce il blocco V2 in fondo al sorgente completo. Evita duplicati. Conserva chiavi e ID privati fuori da Git.

## Prove e rilascio

- **Ambiente isolato.** Node 24, `npm ci`, poi `npm run demo` per dati fittizi o `npm run preview:pr` per la demo HTML autonoma. Con `npm run dev`, se manca `VITE_DRIVE_URL`, il client usa il deployment predefinito. Per prove integrate usa uno script e cartelle di prova separati.
- **Controlli mirati.** Vedi [test](tests/) e [comandi](package.json). Per l’area giocatore esegui `node --test tests/management-script.test.mjs` e `node tests/tesserati-browser.mjs`. Per l’offline esegui `npm run test:demo`. Per la UI usa `npm run test:layout`. La suite completa `npm run verify` richiede Chromium.
- **Opzioni.** [deploy.yml](.github/workflows/deploy.yml) passa alla build le variabili VITE_GLOBAL_SEARCH, VITE_MODULES, VITE_INCREMENTAL, VITE_CHECK_WRITES, VITE_OFFLINE e VITE_TABLE_BACKUPS. Dopo una modifica rilancia il workflow su main. Verifica i valori effettivi nei log della build. Le variabili VITE sono pubbliche.
- **Versione.** [versione-app.mjs](scripts/versione-app.mjs) legge il primo ramo della cronologia. Usa un titolo PR con prefisso `feat:`, `fix:`, `perf:` o `feat!:` e conservalo nello squash. Verifica su main anche il job deploy di Pages.

Aggiorna questa mappa quando sposti un modulo, cambi il flusso dei dati o introduci un nuovo punto di ingresso. Le versioni e lo stato delle opzioni cambiano con i rilasci e vanno verificati nella pipeline.

### Rosa attiva e archivio storico
Il comando di [archiviazione](src/features/rosa/AzioneArchiviazione.tsx) usa lo stesso record/ID del giocatore. La categoria tecnica `archiviato` esclude il profilo anche dall'accesso tesserati nel backend esistente; la categoria precedente e i periodi di inattività restano nel JSON. Il DataProvider separa rosa, ospiti, archivio e storico: nuove attività usano la rosa attiva; classifiche, tabellini e documenti usano i dati storici. Le presenze già registrate rimangono valide, i periodi archiviati sono esclusi dalle sedute attese. La cancellazione dalla UI è bloccata quando rimangono riferimenti storici; non sostituisce le autorizzazioni lato server.

### Liste e accessi

- [ListaSezione](src/shared/ui/ListaSezione.tsx) raccoglie gli elenchi secondari in sezioni richiudibili con conteggio e scorrimento. Le pagine dedicate a una lista mantengono lo scorrimento naturale.
- [management.gs](backend/apps-script/management.gs) registra gli ingressi dei tesserati e gestisce managementRemoveDevice. Rigenerare e sostituire il blocco [Aggiornamento-US.gs](backend/apps-script/Aggiornamento-US.gs) nel progetto Google e aggiornare il deployment esistente.
- In Management, **Accessi tesserati** filtra il registro per nome associato al codice, data e stagione. La lettura ripetuta della scheda non genera un nuovo ingresso. Il registro identifica il codice usato, non prova chi lo abbia digitato.
- **Rimuovi** revoca la sessione Management dell'altro browser e rimuove la registrazione. Conserva lo storico e consente una nuova registrazione in caso di riutilizzo. Non revoca la password condivisa.

### Punto di partenza del 26 dicembre 2026

Il sorgente Google fornito corrispondeva ad apps-script.gs e al blocco V2 bc9c5972e112. Il nuovo blocco e1e29146711e include [management.gs](backend/apps-script/management.gs). Lo stato del deployment Google va verificato separatamente. Per confrontare una copia futura separare la base dal commento BEGIN GESTIONALE US V2. Non sovrascrivere eventuali personalizzazioni o proprietà private. Testare con node --test tests/management-script.test.mjs e npm run backend:check. Sostituire una sola volta il blocco V2 e aggiornare il deployment esistente.

- [Riepilogo](src/features/management/Riepilogo.tsx) richiede managementOverview solo quando aperto. Legge al massimo le ultime 500 attività e mostra fino a 6 accessi. Le aperture sono eventi, non utenti distinti. La soglia di inattività è 90 giorni e non comporta eliminazioni automatiche.
- [useSezioni](src/shared/hooks/useSezioni.ts) conserva le preferenze nel browser. Per mantenere lo stato usare un nome stabile per ogni lista della pagina. Le pagine di sola consultazione di un elenco restano a scorrimento naturale.
- Panoramica riusa le anomalie della Rosa. Classifica segnala dati assenti o più vecchi di 14 giorni. Controllare questi percorsi con npm run test:layout e npm run test:browser.
