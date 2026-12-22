// BEGIN GESTIONALE US V2
// Versione 03e28e06825a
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
var US_STAGIONALI_ = ['giocatori','allenamenti','partite','appuntamenti','promemoria','distinte','calciPiazzati','magazzino','materiale','manutenzione','borsaMedica','divise','tornei','disciplina','liste','righeLista'];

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

// Credenziali indipendenti dalla chiave del gestionale. Un solo codice per scheda e stagione.
function usTesseraValida_(g) {
  return g && !g.soloAllenamento && (!g.categoria || ['giocatore','entrambi'].indexOf(g.categoria) >= 0);
}
function usTesseraKey_(season,id) {
  return mgmtDigest_(JSON.stringify([season,id])).replace(/=+$/,'');
}
function usGestisciTesserati_(p) {
  var props = mgmtProps_(), season = seasonKey_(p.season || '');
  if (!season || season.length > 60) throw Error();
  if (p.operazione === 'pubblica') {
    if (!Array.isArray(p.righe) || !p.righe.length || p.righe.length > 100) throw Error();
    var righe = p.righe.map(function(r) {
      if (typeof r.squadra !== 'string' || !r.squadra.trim() || r.squadra.length > 150 || !Number.isFinite(r.punti)) throw Error();
      return {squadra:r.squadra,punti:r.punti,giocate:Number.isFinite(r.giocate)?r.giocate:null};
    });
    props.setProperty('US_CLASS_'+mgmtDigest_(season),JSON.stringify({righe:righe,data:new Date().toISOString()}));
    return {ok:true};
  }
  if (typeof p.id !== 'string' || !p.id) throw Error();
  var selector = usTesseraKey_(season,p.id), key = 'US_TESS_'+selector;
  if (p.operazione === 'revoca') {
    props.deleteProperty(key);
    return {ok:true};
  }
  if (p.operazione !== 'crea') throw Error();
  var matches = listDalFoglio_('giocatori',season).filter(function(g){return g.id === p.id});
  if (matches.length !== 1 || !usTesseraValida_(matches[0])) throw Error();
  var codice = selector + '.' + Utilities.getUuid().replace(/-/g,'') + Utilities.getUuid().replace(/-/g,'');
  var scadenza = Date.now()+90*86400000;
  props.setProperty(key,JSON.stringify({id:p.id,season:season,hash:mgmtDigest_(codice),scadenza:scadenza}));
  return {ok:true,codice:codice,scadenza:scadenza};
}

function usLeggiTesserato_(codice) {
  if (typeof codice !== 'string' || !/^[a-zA-Z0-9_-]{43}\.[a-f0-9]{64}$/.test(codice)) throw Error();
  var key = 'US_TESS_'+codice.split('.')[0], props = mgmtProps_(), raw = props.getProperty(key);
  var grant = JSON.parse(raw || 'null');
  if (!grant || !(grant.scadenza > Date.now()) || !mgmtEqual_(grant.hash,mgmtDigest_(codice))) throw Error();
  var season = grant.season, id = grant.id;
  if (key !== 'US_TESS_'+usTesseraKey_(season,id)) throw Error();
  var rosa = listDalFoglio_('giocatori',season);
  var matches = rosa.filter(function(g){return g.id === id});
  var g = matches[0];
  if (matches.length !== 1 || !usTesseraValida_(g)) throw Error();
  function testo(v){return typeof v === 'string' ? v : ''}
  function numero(v){return Number.isFinite(v) ? v : 0}
  function eventi(lista) {
    return (lista || []).reduce(function(sum,e){ return sum + (e.giocatoreId === id ? numero(e.quantita) : 0) },0);
  }
  var stats = {presenze:0,gol:0,assist:0,vinte:0,pari:0,perse:0};
  // Solo i totali della rosa ordinaria. Non inviare registri, identificativi o note.
  var oggi = Utilities.formatDate(new Date(),'Europe/Rome','yyyy-MM-dd');
  var sedute = listDalFoglio_('allenamenti',season).filter(function(a){
    return /^\d{4}-\d{2}-\d{2}$/.test(a.data) && a.data<=oggi;
  });
  var righe = rosa.filter(usTesseraValida_).map(function(t){
    var n = sedute.filter(function(a){
      return (a.presenze && a.presenze[t.id]) || (a.presenzeOspiti && a.presenzeOspiti[t.id]);
    }).length;
    var iniziale = testo(t.nome).trim().slice(0,1);
    return {nome:(testo(t.cognome).trim()+(iniziale?' '+iniziale+'.':'')).trim(),presenze:n,io:t.id===id};
  }).sort(function(a,b){return b.presenze-a.presenze || a.nome.localeCompare(b.nome,'it')});
  var allenamenti = {totale:sedute.length,righe:sedute.length?righe:[]};
  function chiave(data,nome){return testo(data)+'|'+testo(nome).trim().toLowerCase().replace(/\s+/g,' ')}
  var viste = Object.create(null);
  var partite = listDalFoglio_('partite',season).map(function(m){
    var r = {data:testo(m.data),ora:testo(m.ora),avversario:testo(m.avversario),inCasa:m.inCasa===true,giocata:m.giocata!==false,amichevole:m.amichevole===true};
    viste[chiave(r.data,r.avversario)]=true;
    var rinvii = Array.isArray(m.rinvii) ? m.rinvii : [];
    rinvii.forEach(function(v){viste[chiave(v.dataPrecedente,r.avversario)]=true});
    if (!r.giocata && rinvii.length && !rinvii[rinvii.length-1].dataRecupero) r.rinviata=true;
    if (r.giocata) {
      r.mia = {titolare:(m.titolari||[]).indexOf(id)>=0,subentrato:(m.subentrati||[]).indexOf(id)>=0,
        gol:eventi(m.marcatori),assist:eventi(m.assist),giallo:(m.ammoniti||[]).indexOf(id)>=0,rosso:(m.espulsi||[]).indexOf(id)>=0};
      r.fatti = numero(m.golFatti);
      r.subiti = numero(m.golSubiti);
      if ((m.titolari || []).concat(m.subentrati || []).indexOf(id)>=0) stats.presenze++;
      stats.gol += r.mia.gol;
      stats.assist += r.mia.assist;
      stats[r.fatti > r.subiti ? 'vinte' : r.fatti < r.subiti ? 'perse' : 'pari']++;
    }
    return r;
  });
  listDalFoglio_('appuntamenti',season).forEach(function(a){
    var k=chiave(a.data,a.avversario);
    if (!viste[k] && testo(a.avversario) && testo(a.data)){
      viste[k]=true;
      partite.push({data:a.data,ora:testo(a.ora),avversario:a.avversario,inCasa:a.inCasa===true,giocata:false});
    }
  });
  var classifica = JSON.parse(props.getProperty('US_CLASS_'+mgmtDigest_(season)) || 'null');
  if (props.getProperty(key)!==raw || grant.scadenza<=Date.now()) throw Error();
  return {ok:true,stagione:season,allenamenti:allenamenti,scheda:{nome:testo(g.nome),cognome:testo(g.cognome),ruolo:testo(g.ruoloPreferito),maglia:numero(g.numeroMaglia)},stats:stats,partite:partite,classifica:classifica};
}

route = (function(original){
  return function(p){
    if (!p || (p.action !== 'tesseratoLeggi' && p.action !== 'managementTesserati')) return original(p);
    try {
      if (p.action === 'tesseratoLeggi') return json(usLeggiTesserato_(p.codice));
      function denied(){return json({ok:false,code:'ADMIN_AUTH',error:'Accesso Management richiesto'})}
      if (!SECRET || !secretOk_(p.secret) || !mgmtSession_(p)) return denied();
      return withLock_(function(){return mgmtSession_(p) ? json(usGestisciTesserati_(p)) : denied()});
    } catch(e) {return json({ok:false,error:'Accesso o operazione non disponibile'})}
  };
})(route);

// Classifica UISP (UISP non offre API, solo comunicati PDF).
// - Da Impostazioni → Classifica un admin può indicare da dove prendere il comunicato
//   (config.fonteUrl): la pagina con l'elenco dei comunicati, di cui si prende il più
//   recente, oppure il link diretto al PDF. Vuoto = ricerca automatica su UISP Modena.
// - I link ai PDF non hanno un formato fisso: si raccolgono gli indirizzi della pagina
//   che si riferiscono al comunicato e si tiene il primo che scarica davvero un PDF.
// - La classifica elaborata resta sul server: il PDF è letto da un solo dispositivo per
//   comunicato. Se la fonte non è leggibile si mostra l'ultima copia salvata, e dall'app
//   si può caricare il PDF a mano.
var UISP_SITO_ = 'https://calcio.uispmodena.it';
function uispOrigine_(url) {
  var m = String(url || '').match(/^(https:\/\/[a-z0-9.-]+(?::\d+)?)(?:[\/?#]|$)/i);
  return m ? m[1].toLowerCase() : '';
}
function uispUrlValido_(url) {
  return typeof url === 'string' && url.length < 1000 && !/[\s"'<>\\]/.test(url) && !!uispOrigine_(url);
}
function uispUrlOk_(url, origine) {
  return uispUrlValido_(url) && uispOrigine_(url) === (origine || UISP_SITO_);
}
// Rende assoluto un indirizzo trovato nella pagina `base`.
function uispAssoluto_(url, base) {
  base = base || UISP_SITO_ + '/';
  url = String(url || '').replace(/&amp;/g, '&').trim();
  if (!url || /^(javascript|mailto|data|tel):|^#/i.test(url)) return '';
  if (/^\/\//.test(url)) return 'https:' + url;
  if (/^https?:\/\//i.test(url)) return url.replace(/^http:/i, 'https:');
  var origine = uispOrigine_(base);
  if (!origine) return '';
  if (url.charAt(0) === '/') return origine + url;
  if (url.charAt(0) === '?') return base.split(/[?#]/)[0] + url;
  if (!/^[a-z0-9_.~%-]/i.test(url)) return '';
  var dir = base.split(/[?#]/)[0];
  dir = dir.slice(0, dir.lastIndexOf('/') + 1);
  if (dir.length <= origine.length + 1) dir = origine + '/';
  return dir + url;
}
// Segue al massimo tre reindirizzamenti, solo verso indirizzi https.
function uispScarica_(url) {
  for (var i = 0; i < 4; i++) {
    if (!uispUrlValido_(url)) throw new Error('Indirizzo dei comunicati non ammesso');
    var r;
    try { r = UrlFetchApp.fetch(url, { followRedirects: false, muteHttpExceptions: true, validateHttpsCertificates: true }); }
    catch (e) { throw new Error('Sito dei comunicati non raggiungibile'); }
    var code = r.getResponseCode();
    if (code >= 300 && code < 400) {
      var h = r.getHeaders ? r.getHeaders() || {} : {};
      url = uispAssoluto_(h.Location || h.location, url);
      continue;
    }
    if (code !== 200) throw new Error('Sito dei comunicati: HTTP ' + code);
    return r;
  }
  throw new Error('Sito dei comunicati: troppi reindirizzamenti');
}
function uispPdfBytes_(bytes) {
  return bytes.length >= 5 && bytes.length <= 10000000 && bytes.slice(0, 5).map(function (b) { return String.fromCharCode((b + 256) % 256); }).join('') === '%PDF-';
}
// Prova un indirizzo una volta ogni 6 ore al massimo.
function uispEPdf_(url) {
  var cache = CacheService.getScriptCache(), key = 'UISP_OK_' + mgmtDigest_(url).slice(0, 40), hit = cache.get(key);
  if (hit) return hit === '1';
  var ok = false;
  try { ok = uispPdfBytes_(uispScarica_(url).getBlob().getBytes()); } catch (e) { ok = false; }
  cache.put(key, ok ? '1' : '0', ok ? 21600 : 1800);
  return ok;
}
function uispData_(testo) {
  var d = String(testo || '').replace(/<[^>]*>/g, ' ').match(/COMUNICATO[^<]*?(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{4})/i);
  if (!d) return '';
  var pad = function (n) { return ('0' + n).slice(-2); };
  return d[3] + '-' + pad(d[2]) + '-' + pad(d[1]);
}
// Ogni comunicato della pagina con data e indirizzi candidati (stesso sito della pagina).
function uispDocumenti_(html, pagina) {
  pagina = pagina || UISP_SITO_ + '/';
  var origine = uispOrigine_(pagina), docs = {}, add = function (data, url) {
    url = uispAssoluto_(url, pagina);
    if (!data || !uispUrlOk_(url, origine) || /\.(png|jpe?g|gif|webp|svg|css|js)(\?|$)/i.test(url)) return;
    var d = docs[data] || (docs[data] = { comunicato: data, candidati: [] });
    if (d.candidati.indexOf(url) < 0) d.candidati.push(url);
  };
  // Indirizzi tra virgolette (href, script) e indirizzi scritti come testo.
  var stringhe = (html.match(/["'][^"'<>\s]{4,}["']/g) || []).map(function (q) { return q.slice(1, -1); })
    .concat(html.match(/https:\/\/[^\s"'<>]+/g) || []);
  // 1. Elementi "allegato_N" con il titolo del comunicato: indirizzi che citano N.
  var ids = /id=["']allegato_(\d+)["']/g, item;
  while ((item = ids.exec(html))) {
    var id = item[1], close = html.indexOf('</li>', item.index);
    var data = uispData_(html.slice(item.index, close < 0 ? item.index + 4000 : close));
    var rif = new RegExp('(?:[=/_-])' + id + '(?:\\D|$)');
    stringhe.forEach(function (u) { if (rif.test(u) && u.indexOf('allegato_') < 0) add(data, u); });
  }
  // 2. Qualsiasi link il cui testo o titolo sia un comunicato datato.
  var anchors = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi, a;
  while ((a = anchors.exec(html))) {
    var href = a[1].match(/href=["']([^"']+)["']/i), titolo = a[1].match(/title=["']([^"']+)["']/i);
    if (href) add(uispData_(a[2]) || uispData_(titolo && titolo[1]), href[1]);
  }
  var lista = Object.keys(docs).map(function (k) { return docs[k]; });
  lista.forEach(function (d) {
    var peso = function (u) { return /download|\.pdf|\/file\//i.test(u) ? 0 : 1; };
    d.candidati.sort(function (x, y) { return peso(x) - peso(y); });
  });
  lista.sort(function (x, y) { return y.comunicato.localeCompare(x.comunicato); });
  return lista;
}
// Il comunicato più recente di una pagina-elenco, con un link che scarica davvero un PDF.
function uispUltimo_(pagina, html) {
  var documents = uispDocumenti_(html == null ? uispScarica_(pagina).getContentText() : html, pagina);
  if (!documents.length) throw new Error('Nessun comunicato trovato nella pagina ' + pagina + '. Controlla l’indirizzo in Impostazioni → Classifica oppure carica il PDF dalla pagina Classifica.');
  var ultimo = documents[0], pdfUrl = '';
  for (var i = 0; i < ultimo.candidati.length && i < 6 && !pdfUrl; i++) if (uispEPdf_(ultimo.candidati[i])) pdfUrl = ultimo.candidati[i];
  if (!pdfUrl) throw new Error('Comunicato del ' + ultimo.comunicato.split('-').reverse().join('/') + ' non scaricabile. Controlla l’indirizzo in Impostazioni → Classifica oppure carica il PDF dalla pagina Classifica.');
  return { pdfUrl: pdfUrl, comunicato: ultimo.comunicato, fonte: pagina };
}
// Indirizzo scelto dall'admin: link diretto al PDF oppure pagina con l'elenco.
function uispDaFonte_(fonte) {
  var r = uispScarica_(fonte), bytes = r.getBlob().getBytes();
  if (!uispPdfBytes_(bytes)) return uispUltimo_(fonte, r.getContentText());
  // Link diretto: la data è quella dell'ultima modifica del file, oppure il giorno in cui
  // questo contenuto è stato visto la prima volta (lo stesso link può cambiare PDF).
  var impronta = mgmtDigest_(Utilities.base64Encode(bytes)).slice(0, 32);
  var props = mgmtProps_(), chiave = 'UISP_VISTO_' + impronta, visto = props.getProperty(chiave);
  if (!visto) {
    var h = r.getHeaders ? r.getHeaders() || {} : {}, modifica = new Date(h['Last-Modified'] || h['last-modified'] || '');
    visto = isNaN(modifica.getTime()) ? new Date().toISOString().slice(0, 10) : modifica.toISOString().slice(0, 10);
    props.setProperty(chiave, visto);
  }
  return { pdfUrl: fonte, comunicato: visto, versione: impronta, fonte: fonte, diretto: true };
}
uispLatest_ = function (season) {
  var normalized = String(season).replace(/-/g, '/');
  var m = normalized.match(/^(\d{4})\/(\d{2}|\d{4})$/);
  if (!m) throw new Error('Stagione UISP non valida');
  var year = Number(m[1]), end = m[2].length === 2 ? Math.floor(year / 100) * 100 + Number(m[2]) : Number(m[2]);
  if (end !== year + 1) throw new Error('La stagione UISP deve coprire due anni consecutivi');
  var fonte = String(standingsConfig_(season).fonteUrl || '');
  var cache = CacheService.getScriptCache(), key = 'UISP_INDEX_V4_' + year + (fonte ? '_' + mgmtDigest_(fonte).slice(0, 32) : ''), hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var result;
  if (fonte) result = uispDaFonte_(fonte);
  else {
    var home = uispScarica_(UISP_SITO_ + '/').getContentText();
    var etichette = ['COMUNICATI ' + year + '/' + end, 'COMUNICATI ' + year + '/' + String(end).slice(2), 'COMUNICATI ' + year + '-' + end];
    var anchors = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, a, directory = '';
    while ((a = anchors.exec(home))) {
      var label = a[2].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim().toUpperCase();
      if (etichette.indexOf(label) >= 0) { directory = uispAssoluto_(a[1], UISP_SITO_ + '/'); break; }
    }
    if (!uispUrlOk_(directory)) throw new Error('Archivio comunicati UISP non trovato per questa stagione: indica l’indirizzo in Impostazioni → Classifica');
    result = uispUltimo_(directory);
  }
  cache.put(key, JSON.stringify(result), result.diretto ? 900 : 300);
  return result;
};
uispPdf_ = function (season) {
  var c = standingsConfig_(season);
  if (c.tipo !== 'uisp') throw new Error('Fonte UISP non configurata');
  var meta = uispLatest_(season), bytes = uispScarica_(meta.pdfUrl).getBlob().getBytes();
  if (!uispPdfBytes_(bytes)) throw new Error('Comunicato PDF non valido o troppo grande');
  return json({ ok: true, dataBase64: Utilities.base64Encode(bytes), pdfUrl: meta.pdfUrl });
};
// L'indirizzo dei comunicati si salva con la fonte (solo admin: lo garantisce il router).
standingsSave_ = (function (originale) {
  return function (p) {
    var c = (p && p.config) || {}, fonte = String(c.fonteUrl || '').trim();
    if (c.tipo === 'uisp' && fonte && !uispUrlValido_(fonte)) throw new Error('Indirizzo dei comunicati non valido: usa un link https');
    if (c.tipo === 'api') {
      // Configurazione per stagione. Il contratto JSON resta esplicito: nessun
      // endpoint privato o scraping di TuttoCampo viene assunto.
      var url = String(c.url || '').trim(), token = String(c.apiKey || '').trim(), old = standingsConfig_(p.season);
      var fornitore = c.fornitore || 'json';
      if (['json', 'tuttocampo'].indexOf(fornitore) < 0 || url.length > 2000 || token.length > 500 || /[\r\n]/.test(token)) throw new Error('Configurazione API non valida');
      standingsUrl_(url, false);
      if (/\/WidgetV2\//i.test(url)) throw new Error('Serve un endpoint API JSON, non un widget');
      var saved = { tipo: 'api', url: url, fornitore: fornitore, apiKey: token === 'RIMUOVI' ? '' : token || (old.tipo === 'api' && old.url === url ? old.apiKey : '') || '' };
      ['categoria', 'girone', 'squadra'].forEach(function (k) {
        var v = c[k] == null ? '' : String(c[k]).trim();
        if (v.length > 150 || /[\x00-\x1f]/.test(v) || (fornitore === 'tuttocampo' && !v)) throw new Error('Inserisci categoria, girone e squadra validi');
        if (v) saved[k] = v;
      });
      // Prima leggiamo e convalidiamo la nuova fonte. Se non funziona,
      // la configurazione precedente resta attiva (anche se è UISP).
      var lettura;
      try { lettura = usApiLeggiFonte_(saved); }
      catch (e) { throw new Error('API non verificata: fonte precedente mantenuta. Controlla endpoint, chiave e squadra.'); }
      return withLock_(function () {
        if (usApiImpronta_(standingsConfig_(p.season)) !== usApiImpronta_(old)) throw new Error('Configurazione cambiata: ricarica e riprova');
        mgmtProps_().setProperty(standingsKey_(p.season), JSON.stringify(saved));
        usApiMemorizza_(p.season, saved, lettura);
        return json({ ok: true, verificata: true, squadre: lettura.righe.length });
      });
    }
    var risposta = originale(p);
    if (c.tipo !== 'uisp' || !JSON.parse(risposta.getContent()).ok) return risposta;
    return withLock_(function () {
      var salvata = standingsConfig_(p.season);
      if (fonte) salvata.fonteUrl = fonte; else delete salvata.fonteUrl;
      mgmtProps_().setProperty(standingsKey_(p.season), JSON.stringify(salvata));
      return risposta;
    });
  };
})(standingsSave_);

function usUispKey_(season, c) {
  return 'US_UISP_' + mgmtDigest_([standingsKey_(season), c.categoria, c.girone].join('|')).replace(/=+$/, '');
}
function usUispIntero_(v, min) {
  if (typeof v !== 'number' || !isFinite(v) || Math.floor(v) !== v || v < min || v > 9999) throw new Error('Classifica non valida');
  return v;
}
function usUispTesto_(v, max) {
  if (typeof v !== 'string' || !v.trim() || v.length > max) throw new Error('Classifica non valida');
  return v.trim();
}
function usUispPulisci_(p) {
  if (!Array.isArray(p.righe) || p.righe.length < 2 || p.righe.length > 40) throw new Error('Classifica non valida');
  var nomi = {};
  var righe = p.righe.map(function (r) {
    var out = { squadra: usUispTesto_(r && r.squadra, 150), punti: usUispIntero_(r.punti, -999) };
    if (nomi['_' + out.squadra]) throw new Error('Squadra duplicata');
    nomi['_' + out.squadra] = true;
    ['giocate', 'vinte', 'pareggiate', 'perse', 'golFatti', 'golSubiti'].forEach(function (k) { out[k] = usUispIntero_(r[k], 0); });
    return out;
  });
  var risultati = p.risultati == null ? [] : p.risultati;
  if (!Array.isArray(risultati) || risultati.length > 200) throw new Error('Risultati non validi');
  risultati = risultati.map(function (r) {
    if (!r || !/^\d{4}-\d{2}-\d{2}$/.test(String(r.data))) throw new Error('Risultati non validi');
    return {
      id: usUispTesto_(r.id, 400), data: r.data, ora: typeof r.ora === 'string' ? r.ora.slice(0, 10) : '',
      casa: usUispTesto_(r.casa, 150), ospite: usUispTesto_(r.ospite, 150),
      golCasa: usUispIntero_(r.golCasa, 0), golOspite: usUispIntero_(r.golOspite, 0),
      giornata: typeof r.giornata === 'string' ? r.giornata.slice(0, 60) : '',
    };
  });
  var avviso = typeof p.avvisoRisultati === 'string' && p.avvisoRisultati ? p.avvisoRisultati.slice(0, 300) : undefined;
  return { righe: righe, risultati: risultati, avvisoRisultati: avviso };
}
// Chiunque abbia la chiave del gestionale può condividere la lettura del comunicato:
// automatica solo per l'ultimo comunicato trovato sul sito, oppure a mano (PDF caricato
// dall'app), valida finché il sito non pubblica un comunicato più recente.
function usUispSalva_(p) {
  var c = standingsConfig_(p.season);
  if (c.tipo !== 'uisp') throw new Error('Fonte UISP non configurata');
  var dati = usUispPulisci_(p), copia;
  if (p.manuale === true) {
    copia = { manuale: true, pdfUrl: '', comunicato: new Date().toISOString().slice(0, 10) };
  } else {
    var meta = uispLatest_(p.season);
    if (p.pdfUrl !== meta.pdfUrl || p.comunicato !== meta.comunicato || (p.versione || '') !== (meta.versione || '')) throw new Error('Comunicato non più attuale');
    copia = { pdfUrl: meta.pdfUrl, comunicato: meta.comunicato, versione: meta.versione || '' };
  }
  copia.categoria = c.categoria; copia.girone = c.girone;
  copia.righe = dati.righe; copia.risultati = dati.risultati; copia.avvisoRisultati = dati.avvisoRisultati;
  copia.letto = new Date().toISOString();
  var testo = JSON.stringify(copia);
  // Le Proprietà script accettano circa 9 KB per valore: i risultati sono facoltativi.
  if (testo.length > 8500) { copia.risultati = []; copia.avvisoRisultati = 'Risultati non condivisi: troppo lunghi'; testo = JSON.stringify(copia); }
  if (testo.length > 8500) throw new Error('Classifica troppo grande');
  withLock_(function () { mgmtProps_().setProperty(usUispKey_(p.season, c), testo); });
  try { uispStoricoAggiungi_(p.season, c, copia.comunicato, { righe: copia.righe, risultati: copia.risultati, manuale: copia.manuale || undefined }); }
  catch (e) { console.warn('Storico classifica non aggiornato: ' + e); }
  return { ok: true, comunicato: copia.comunicato };
}
function usUispLeggiCopia_(season, c) {
  var copia = JSON.parse(mgmtProps_().getProperty(usUispKey_(season, c)) || 'null');
  return copia && copia.categoria === c.categoria && copia.girone === c.girone && Array.isArray(copia.righe) ? copia : null;
}
function usUispRisposta_(copia, avviso) {
  var out = { ok: true, tipo: 'uisp', categoria: copia.categoria, girone: copia.girone, pdfUrl: copia.pdfUrl || '', comunicato: copia.comunicato, versione: copia.versione || undefined,
    righe: copia.righe, risultati: copia.risultati || [], elaborata: copia.letto };
  if (copia.avvisoRisultati) out.avvisoRisultati = copia.avvisoRisultati;
  if (copia.manuale) out.manuale = true;
  if (avviso) out.avviso = avviso;
  return out;
}
function usUispStandings_(p, body) {
  var c = standingsConfig_(p.season);
  if (c.tipo !== 'uisp') return null;
  var copia = usUispLeggiCopia_(p.season, c);
  if (!body.ok) {
    // Sito UISP non leggibile: l'ultima classifica salvata, dichiarandolo.
    if (copia) return usUispRisposta_(copia, 'Il sito UISP non è leggibile in questo momento (' + String(body.error || '').replace(/^Error:\s*/, '').slice(0, 200) + '). Mostriamo l’ultima classifica salvata; puoi caricare il PDF del comunicato a mano.');
    return { ok: false, error: String(body.error || '').replace(/^Error:\s*/, ''), tipo: 'uisp', categoria: c.categoria, girone: c.girone };
  }
  // La risposta base non riporta l'impronta del PDF diretto (indice in cache: nessun download).
  if (body.pdfUrl && String(c.fonteUrl || '') === body.pdfUrl) body.versione = uispLatest_(p.season).versione || undefined;
  if (!copia) return body;
  if (copia.manuale && copia.comunicato >= body.comunicato) return usUispRisposta_(copia);
  if (copia.pdfUrl === body.pdfUrl && copia.comunicato === body.comunicato && (copia.versione || '') === (body.versione || '')) return usUispRisposta_(copia);
  return body;
}

// Cache durevole delle API autorizzate, separata per stagione e configurazione.
function usApiCopiaKey_(season) { return 'US_API_LAST_' + standingsKey_(season); }
function usApiImpronta_(c) { return mgmtDigest_(JSON.stringify(c)); }
function usApiCopia_(season, c) {
  try {
    var copia = JSON.parse(mgmtProps_().getProperty(usApiCopiaKey_(season)) || 'null');
    return copia && copia.impronta === usApiImpronta_(c) && copia.dati && copia.dati.righe.length ? copia.dati : null;
  } catch (e) { return null; }
}
function usApiNome_(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
function usApiLeggiFonte_(c) {
  standingsUrl_(c.url, false);
  var response = UrlFetchApp.fetch(c.url, { headers: c.apiKey ? { Authorization: 'Bearer ' + c.apiKey } : {}, followRedirects: false, muteHttpExceptions: true, validateHttpsCertificates: true });
  if (response.getResponseCode() !== 200) throw new Error('API HTTP non valida');
  var testo = response.getContentText();
  if (testo.length > 500000) throw new Error('API troppo grande');
  var body = JSON.parse(testo), rows = Array.isArray(body) ? body : body.righe;
  if (!Array.isArray(rows) || !rows.length || rows.length > 100) throw new Error('Nessuna classifica valida');
  ['categoria', 'girone'].forEach(function (k) {
    if (c[k] && !Array.isArray(body) && body[k] != null && usApiNome_(body[k]) !== usApiNome_(c[k])) throw new Error('Girone non corrispondente');
  });
  var names = {};
  var clean = rows.map(function (r) {
    if (!r || typeof r.squadra !== 'string' || !r.squadra.trim() || r.squadra.length > 150 || typeof r.punti !== 'number' || !isFinite(r.punti) || Math.floor(r.punti) !== r.punti || Math.abs(r.punti) > 9999) throw new Error('Riga classifica non valida');
    var name = r.squadra.trim(), norm = usApiNome_(name);
    if (!norm || names['_' + norm]) throw new Error('Squadra duplicata o non valida');
    names['_' + norm] = true;
    var out = { squadra: name, punti: r.punti };
    ['giocate', 'vinte', 'pareggiate', 'perse', 'golFatti', 'golSubiti'].forEach(function (k) {
      if (r[k] == null) return;
      out[k] = usUispIntero_(r[k], 0);
    });
    return out;
  });
  if (c.squadra && clean.filter(function (r) { return usApiNome_(r.squadra) === usApiNome_(c.squadra); }).length !== 1) throw new Error('Squadra non presente nel girone');
  var b = { ok: true, tipo: 'api', righe: clean, aggiornato: new Date().toISOString() };
  ['fornitore', 'categoria', 'girone', 'squadra'].forEach(function (k) { if (c[k]) b[k] = c[k]; });
  return b;
}
function usApiCacheKey_(season,c) { return usApiCopiaKey_(season) + '_' + usApiImpronta_(c); }
// Chiamata solo con il lock già acquisito. Nessuna credenziale nella copia.
function usApiMemorizza_(season,c,b) {
  try {
    var copia = JSON.stringify({ impronta: usApiImpronta_(c), dati: b });
    if (Utilities.newBlob ? Utilities.newBlob(copia).getBytes().length <= 8000 : copia.length <= 7500) mgmtProps_().setProperty(usApiCopiaKey_(season), copia);
    CacheService.getScriptCache().put(usApiCacheKey_(season,c), JSON.stringify(b), 300);
  } catch (e) { console.warn('Copia API non salvata'); }
}
standingsRead_ = (function (originale) {
  return function (season) {
    var c = standingsConfig_(season);
    if (c.tipo !== 'api') return originale(season);
    try {
      var hit = CacheService.getScriptCache().get(usApiCacheKey_(season,c));
      if (hit) return json(JSON.parse(hit));
      var b = usApiLeggiFonte_(c);
      withLock_(function () {
        if (usApiImpronta_(standingsConfig_(season)) === usApiImpronta_(c)) usApiMemorizza_(season, c, b);
      });
      return json(b);
    } catch (e) {
      var last = usApiCopia_(season, c);
      if (last) { last.avviso = 'La fonte API non è disponibile o non restituisce il girone configurato. Mostriamo l’ultima classifica valida.'; return json(last); }
      return json({ ok: false, tipo: 'api', error: 'API classifica non disponibile o dati non coerenti con la configurazione' });
    }
  };
})(standingsRead_);

// ===== Storico del girone (statistiche nella pagina Classifica) =====
// La classifica di ogni comunicato resta in un file JSON nella cartella della stagione,
// separata per categoria e girone. I comunicati già usciti si recuperano una volta sola:
// l'app legge i PDF mancanti e li salva qui per tutti i dispositivi.
var UISP_STORICO_ = 'Classifica storico.json';
function uispStoricoFile_(season, crea) {
  var nome = seasonKey_(season);
  var cartella = crea ? ensureChildFolder_(parentFolder_(), nome) : findChildFolder_(parentFolder_(), nome);
  if (!cartella) return null;
  var it = cartella.getFilesByName(UISP_STORICO_);
  if (it.hasNext()) return it.next();
  return crea ? cartella.createFile(UISP_STORICO_, JSON.stringify({ versione: 1, gironi: {} }), MimeType.PLAIN_TEXT) : null;
}
function uispStoricoDati_(file) {
  var d = null;
  try { d = file ? JSON.parse(file.getBlob().getDataAsString('UTF-8')) : null; } catch (e) { d = null; }
  return d && d.versione === 1 && d.gironi && typeof d.gironi === 'object' ? d : { versione: 1, gironi: {} };
}
function uispStoricoGirone_(c) { return 'C' + c.categoria + c.girone; }
// voce = { righe, risultati, manuale? } oppure { vuoto: true } (comunicato senza questo girone)
function uispStoricoAggiungi_(season, c, comunicato, voce) {
  return withLock_(function () {
    var file = uispStoricoFile_(season, true), dati = uispStoricoDati_(file), g = uispStoricoGirone_(c);
    var girone = dati.gironi[g] || (dati.gironi[g] = {});
    // un PDF caricato a mano non sostituisce il comunicato letto dal sito
    if (voce.manuale && girone[comunicato] && !girone[comunicato].manuale) return;
    girone[comunicato] = voce;
    file.setContent(JSON.stringify(dati));
  });
}
// Il periodo di una stagione: da luglio del primo anno a luglio del secondo.
function uispPeriodo_(season) {
  var m = String(season).match(/^(\d{4})/);
  if (!m) throw new Error('Stagione UISP non valida');
  return { da: m[1] + '-07-01', a: (Number(m[1]) + 1) + '-07-31' };
}
// Tutti i comunicati della pagina-elenco della stagione (vuoto con un link diretto al PDF).
function uispElenco_(season) {
  var meta = uispLatest_(season);
  if (meta.diretto || !meta.fonte) return [];
  var cache = CacheService.getScriptCache(), key = 'UISP_ELENCO_' + mgmtDigest_(meta.fonte).slice(0, 32), hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  var periodo = uispPeriodo_(season);
  var docs = uispDocumenti_(uispScarica_(meta.fonte).getContentText(), meta.fonte).filter(function (d) {
    return d.comunicato >= periodo.da && d.comunicato <= periodo.a;
  });
  var testo = JSON.stringify(docs);
  if (testo.length < 90000) cache.put(key, testo, 600);
  return docs;
}
function usUispStorico_(p) {
  var c = standingsConfig_(p.season);
  if (c.tipo !== 'uisp') throw new Error('Fonte UISP non configurata');
  var girone = uispStoricoDati_(uispStoricoFile_(p.season, false)).gironi[uispStoricoGirone_(c)] || {};
  var storico = Object.keys(girone).sort().filter(function (k) { return !girone[k].vuoto && Array.isArray(girone[k].righe); }).map(function (k) {
    var v = girone[k], out = { comunicato: k, righe: v.righe, risultati: v.risultati || [] };
    if (v.manuale) out.manuale = true;
    return out;
  });
  var out = { ok: true, categoria: c.categoria, girone: c.girone, storico: storico, mancanti: [] };
  try {
    out.mancanti = uispElenco_(p.season).map(function (d) { return d.comunicato; })
      .filter(function (d) { return !girone[d]; }).sort();
  } catch (e) {
    out.avviso = 'Elenco dei comunicati non leggibile: ' + String(e && e.message || e).slice(0, 200);
  }
  return out;
}
// Il PDF di un comunicato già uscito (solo se compare nella pagina-elenco della stagione).
function usUispPdfDi_(p) {
  var c = standingsConfig_(p.season);
  if (c.tipo !== 'uisp') throw new Error('Fonte UISP non configurata');
  var doc = uispElenco_(p.season).filter(function (d) { return d.comunicato === p.comunicato; })[0];
  if (!doc) throw new Error('Comunicato non trovato');
  for (var i = 0; i < doc.candidati.length && i < 6; i++) {
    if (!uispEPdf_(doc.candidati[i])) continue;
    var bytes = uispScarica_(doc.candidati[i]).getBlob().getBytes();
    if (uispPdfBytes_(bytes)) return { ok: true, dataBase64: Utilities.base64Encode(bytes), pdfUrl: doc.candidati[i], comunicato: doc.comunicato };
  }
  throw new Error('Comunicato del ' + doc.comunicato.split('-').reverse().join('/') + ' non scaricabile');
}
function usUispStoricoSalva_(p) {
  var c = standingsConfig_(p.season);
  if (c.tipo !== 'uisp') throw new Error('Fonte UISP non configurata');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(p.comunicato))) throw new Error('Comunicato non valido');
  if (uispElenco_(p.season).every(function (d) { return d.comunicato !== p.comunicato; })) throw new Error('Comunicato non trovato');
  var voce = { vuoto: true };
  if (p.vuoto !== true) { var d = usUispPulisci_(p); voce = { righe: d.righe, risultati: d.risultati }; }
  uispStoricoAggiungi_(p.season, c, p.comunicato, voce);
  return { ok: true };
}

route = (function (original) {
  return function (p) {
    if (p && p.action === 'managementStandingsConfig') {
      var conf = original(p);
      try {
        var b = JSON.parse(conf.getContent());
        if (!b.ok || !b.config) return conf;
        var cfg = standingsConfig_(p.season);
        b.config.fonteUrl = String(cfg.fonteUrl || '');
        if (cfg.tipo === 'api') {
          b.config.fornitore = cfg.fornitore || 'json';
          ['categoria', 'girone', 'squadra'].forEach(function (k) { b.config[k] = cfg[k] || ''; });
        }
        return json(b);
      } catch (e) { return conf; }
    }
    var storico = p && (p.action === 'standingsStorico' || p.action === 'standingsStoricoSalva' || (p.action === 'standingsPdf' && p.comunicato != null));
    if (!p || (p.action !== 'standings' && p.action !== 'standingsSalva' && !storico)) return original(p);
    if (!SECRET || !secretOk_(p.secret)) {
      if (p.action === 'standings') return original(p);
      Utilities.sleep(1000);
      return json({ ok: false, error: 'non autorizzato' });
    }
    if (p.action === 'standings') {
      var risposta = original(p);
      try {
        var out = usUispStandings_(p, JSON.parse(risposta.getContent()));
        return out ? json(out) : risposta;
      } catch (e) { return risposta; }
    }
    if (storico) {
      try { return json(p.action === 'standingsStorico' ? usUispStorico_(p) : p.action === 'standingsPdf' ? usUispPdfDi_(p) : usUispStoricoSalva_(p)); }
      catch (e) { return json({ ok: false, error: e && e.message ? e.message : 'Storico non disponibile' }); }
    }
    try { return json(usUispSalva_(p)); }
    catch (e) { return json({ ok: false, error: e && e.message ? e.message : 'Classifica non salvata' }); }
  };
})(route);
// END GESTIONALE US V2
