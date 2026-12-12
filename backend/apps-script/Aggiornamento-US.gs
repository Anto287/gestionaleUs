// BEGIN GESTIONALE US V2
// Versione 9955cc9592a3
// Facoltativo. Aggiungere una sola volta, dopo l'ottimizzazione di avvio.
// La lettura autorizzata avviene sempre, anche per tabelle invariate.
listAllItems = (function (leggi) {
  return function (richieste) {
    var liste = leggi(richieste);
    if (!Array.isArray(richieste)) return liste;
    var richiestePerNome = Object.create(null);
    richieste.forEach(function (r) {
      richiestePerNome[r.collection] = richiestePerNome[r.collection] ? { duplicata: true } : r;
    });
    return liste.map(function (riga) {
      var req = richiestePerNome[riga.collection];
      if (!req || req.duplicata || req.delta !== 1 || !Array.isArray(riga.items)) return riga;
      try {
        var versione = Utilities.base64Encode(Utilities.computeDigest(
          Utilities.DigestAlgorithm.SHA_256, JSON.stringify(riga.items), Utilities.Charset.UTF_8));
        if (req.versione === versione) return { collection: riga.collection, versione: versione, invariata: true };
        return { collection: riga.collection, versione: versione, items: riga.items };
      } catch (e) { return riga; }
    });
  };
})(listAllItems);

// Facoltativo, da aggiungere in fondo al sorgente completo con Management.
// Le nuove azioni passano sempre dal router originale e dalla sua autenticazione.
route = (function (originale) {
  return function (p) {
    if (!p || (p.action !== 'putChecked' && p.action !== 'deleteChecked')) return originale(p);
    if (!Object.prototype.hasOwnProperty.call(p, 'atteso') || p.collection === 'documenti')
      return json({ ok: false, error: 'Controllo versione non disponibile' });
    var q = Object.assign({}, p, { action: p.action === 'putChecked' ? 'put' : 'delete', verificaVersione: true });
    return originale(q);
  };
})(route);

// mgmtMutation_ invoca lo snapshot sotto lock dopo il controllo delle ricevute.
// Per richieste identiche già riuscite viene restituita la ricevuta originale.
mgmtSnapshot_ = (function (originale) {
  function normalizza(x) {
    if (!x || typeof x !== 'object') return x;
    if (Array.isArray(x)) return x.map(normalizza);
    return Object.keys(x).sort().filter(function (k) {
      return k !== '_versionePromemoriaTessera';
    }).map(function (k) { return [k, normalizza(x[k])]; });
  }
  return function (p) {
    if (p.verificaVersione === true && (p.action === 'put' || p.action === 'delete')) {
      if (!mgmtLockHeld_) throw new Error('Verifica versione fuori dal blocco di scrittura');
      var id = p.action === 'put' ? p.record.id : p.id;
      var righe = listDalFoglio_(p.collection, p.season);
      var corrente = righe.filter(function (r) { return r.id === id; })[0] || null;
      if (JSON.stringify(normalizza(corrente)) !== JSON.stringify(normalizza(p.atteso)))
        throw new Error('Conflitto. Il dato è cambiato sul Drive. Copia le modifiche locali e ricarica la pagina prima di riprovare.');
    }
    return originale(p);
  };
})(mgmtSnapshot_);

// Restituisce al client soltanto messaggi applicativi definiti qui.
function usErroreCopia_(message) {
  var err = new Error(message);
  err.usMessaggioPubblico = message;
  return err;
}
// Schema 2. Solo le tabelle gestionali. Nessun allegato o registro Management.
var US_GLOBALI_ = ['conti','serviziIncasso','partecipantiIncasso','speseCondivise','avversari','loghi','manutenzioniPeriodiche','confermeCompleanni'];
var US_STAGIONALI_ = ['giocatori','allenamenti','partite','appuntamenti','promemoria','distinte','calciPiazzati','magazzino','materiale','manutenzione','borsaMedica','divise','tornei','liste','righeLista'];

function usValidaRighe_(rows) {
  var ids = Object.create(null);
  if (!Array.isArray(rows)) throw usErroreCopia_('Tabella non valida');
  rows.forEach(function (r) {
    if (!r || typeof r.id !== 'string' || !r.id || ids[r.id]) throw usErroreCopia_('Identificativo assente o duplicato');
    ids[r.id] = true;
  });
  return rows;
}

// La conversione avviene sulla copia letta, senza riscrivere fogli.
function usMigra_(input) {
  var data = JSON.parse(JSON.stringify(input));
  if (data.versione === 1 && Array.isArray(data.items)) {
    data = { versione: 2, data: data.data, tabelle: [{ collection:'conti', season:'globale', rows:data.items }] };
  }
  if (data.versione !== 2 || !Array.isArray(data.tabelle) || !data.data) throw usErroreCopia_('Schema di backup non supportato');
  var seen = Object.create(null);
  data.tabelle.forEach(function (t) {
    var k = t.season + '/' + t.collection;
    if (seen[k] || typeof t.season !== 'string' || !t.season || (t.season === 'globale' ? US_GLOBALI_ : US_STAGIONALI_).indexOf(t.collection) < 0) throw usErroreCopia_('Sezione non valida');
    seen[k] = true;
    usValidaRighe_(t.rows);
  });
  return data;
}

function usSnapshot_() {
  var cfg = readSeasons();
  var seasons = cfg.stagioni.map(seasonKey_);
  if (!seasons.length) {
    var fallback = mgmtProps_().getProperty('US_STAGIONE');
    if (!fallback) throw usErroreCopia_('Impostare US_STAGIONE se manca il foglio Stagioni');
    seasons.push(seasonKey_(fallback));
  }
  var tables = [];
  function add(season, names) {
    names.forEach(function (collection) {
      tables.push({ season:season, collection:collection, rows:listDalFoglio_(collection, season) });
    });
  }
  add('globale',US_GLOBALI_);
  seasons.forEach(function (season) { add(season,US_STAGIONALI_); });
  return usMigra_({ versione:2, data:new Date().toISOString(), stagioni:cfg, tabelle:tables });
}

function usSlot_(slot) {
  if (!/^(giorno[0-6]|manuale|sicurezza)$/.test(slot)) throw usErroreCopia_('Copia non valida');
  return 'US_COPIA_' + slot;
}
function usLeggi_(slot) {
  var meta = JSON.parse(mgmtProps_().getProperty(usSlot_(slot)) || 'null');
  if (!meta) throw usErroreCopia_('Copia mancante');
  var text = DriveApp.getFileById(meta.id).getBlob().getDataAsString('UTF-8');
  if (mgmtDigest_(text) !== meta.digest) throw usErroreCopia_('Copia danneggiata');
  return usMigra_(JSON.parse(text));
}
function usSalva_(slot) {
  var key = usSlot_(slot), props = mgmtProps_();
  var prev = JSON.parse(props.getProperty(key) || 'null');
  var snapshot = usSnapshot_(), text = JSON.stringify(snapshot);
  var folderId = props.getProperty('US_CARTELLA_COPIE');
  var folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.createFolder('Gestionale - copie private');
  if (!folderId) props.setProperty('US_CARTELLA_COPIE',folder.getId());
  var file = folder.createFile(Utilities.newBlob(text,'application/json',slot+'-'+Date.now()+'.json'));
  var digest = mgmtDigest_(text);
  if (mgmtDigest_(file.getBlob().getDataAsString('UTF-8')) !== digest) throw usErroreCopia_('Verifica copia fallita');
  props.setProperty(key,JSON.stringify({id:file.getId(),nome:file.getName(),digest:digest,data:snapshot.data}));
  // Solo la precedente copia dello stesso slot, mai un foglio sorgente.
  if (prev && prev.id !== file.getId()) {
    try {
      var old = folder.getFilesByName(prev.nome || '');
      while (old.hasNext()) {
        var f = old.next();
        if (f.getId() === prev.id && f.getMimeType() === 'application/json') f.setTrashed(true);
      }
    } catch (ignore) { console.warn('Conservata anche la copia precedente'); }
  }
  return snapshot.data;
}
function usBackupGiornaliero_() {
  return withLock_(function () { return usSalva_('giorno'+new Date().getUTCDay()); });
}
function usBackupAdmin_(p) {
  var props = mgmtProps_();
  var triggers = ScriptApp.getProjectTriggers().filter(function (t) { return t.getHandlerFunction() === 'usBackupGiornaliero_'; });
  if (p.operazione === 'attiva' && !triggers.length)
    ScriptApp.newTrigger('usBackupGiornaliero_').timeBased().inTimezone('Europe/Rome').atHour(2).everyDays(1).create();
  if (p.operazione === 'ferma') triggers.forEach(function(t) { ScriptApp.deleteTrigger(t); });
  if (p.operazione === 'crea') usSalva_('manuale');
  if (p.operazione === 'vedi' || p.operazione === 'ripristina') {
    var copy = usLeggi_(p.slot);
    if (p.operazione === 'vedi') return { ok:true, data:copy.data, tabelle:copy.tabelle.map(function(t) {
      return {collection:t.collection,season:t.season,count:t.rows.length,revisione:mgmtDigest_(JSON.stringify(listDalFoglio_(t.collection,t.season)))};
    }) };
    var t = copy.tabelle.filter(function(x) { return x.collection === p.collection && x.season === p.season; })[0];
    if (!t || p.conferma !== 'RIPRISTINA' || copy.data !== p.data) throw usErroreCopia_('Anteprima scaduta o conferma assente');
    if (t.season !== 'globale' && readSeasons().stagioni.map(seasonKey_).indexOf(t.season) < 0 &&
      t.season !== seasonKey_(props.getProperty('US_STAGIONE') || '')) throw usErroreCopia_('Stagione non disponibile');
    if (p.revisione !== mgmtDigest_(JSON.stringify(listDalFoglio_(t.collection,t.season)))) throw usErroreCopia_('Tabella modificata dopo l’anteprima');
    usSalva_('sicurezza');
    cacheDimentica_(t.collection,t.season);
    putAllItems(t.collection,t.season,t.rows);
    SpreadsheetApp.flush();
    return {ok:true};
  }
  var copie = [];
  ['manuale','sicurezza','giorno0','giorno1','giorno2','giorno3','giorno4','giorno5','giorno6'].forEach(function(slot){
    var meta = JSON.parse(props.getProperty(usSlot_(slot)) || 'null');
    if (meta) copie.push({slot:slot,data:meta.data});
  });
  return {ok:true,copie:copie,automatico:p.operazione === 'attiva' || (p.operazione !== 'ferma' && triggers.length > 0)};
}
route = (function (original) {
  return function (p) {
    if (!p || p.action !== 'managementBackupUS') return original(p);
    try {
      if (!SECRET || !secretOk_(p.secret) || !mgmtSession_(p)) return json({ok:false,code:'ADMIN_AUTH',error:'Accesso Management richiesto'});
      if (['stato','attiva','ferma','crea','vedi','ripristina'].indexOf(p.operazione) < 0)
        return json({ok:false,error:'Operazione non valida'});
      return withLock_(function () {
        // La sessione potrebbe essere stata revocata durante l'attesa.
        if (!mgmtSession_(p)) return json({ok:false,code:'ADMIN_AUTH',error:'Accesso Management revocato'});
        return json(usBackupAdmin_(p));
      });
    } catch (e) { return json({ok:false,error:(e && e.usMessaggioPubblico) || 'Operazione di backup non riuscita'}); }
  };
})(route);
// END GESTIONALE US V2
