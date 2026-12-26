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

function usEventoAccesso_(deviceId,azione,sezione,stagione,elemento) {
  var id = Utilities.getUuid();
  mgmtWrite_(mgmtSheet_('Attivita',true),0,id,{activity:{
    id:id, deviceId:deviceId, data:new Date().toISOString(), azione:azione,
    sezione:sezione, stagione:stagione, elemento:elemento, esito:'riuscita', dettagli:[]
  }});
}

function usRimuoviDispositivo_(p) {
  var id = String(p.id || '');
  if (!/^[a-f0-9-]{36}$/i.test(id) || id === mgmtDeviceId_(p))
    return json({ok:false,error:'Dispositivo non rimovibile'});
  var sheet = mgmtSheet_('Dispositivi',false), row = sheet && mgmtRow_(sheet,id);
  if (!row) return json({ok:false,error:'Dispositivo non trovato'});
  var dispositivo = mgmtRead_(sheet,row);
  if (dispositivo.ultimoAccesso !== p.ultimoAccesso)
    return json({ok:false,error:'Il dispositivo è tornato attivo. Aggiorna la lista.'});
  mgmtProps_().deleteProperty('MANAGEMENT_SESSION_' + id);
  CacheService.getScriptCache().remove('mgmt-device-' + id);
  sheet.deleteRows(row,1);
  usEventoAccesso_(mgmtDeviceId_(p),'Rimozione dispositivo','management','',dispositivo.nome || id.slice(0,8));
  return json({ok:true});
}

route = (function(original){
  return function(p){
    if (!p || (p.action !== 'tesseratoLeggi' && p.action !== 'managementTesserati' && p.action !== 'managementRemoveDevice')) return original(p);
    try {
      if (p.action === 'tesseratoLeggi') {
        var dati = usLeggiTesserato_(p.codice);
        if (p.ingresso === true && dati.ok) {
          withLock_(function(){
            usEventoAccesso_('tesserato','Accesso tesserato','tesserati',dati.stagione,
              (dati.scheda.nome + ' ' + dati.scheda.cognome).trim());
          });
        }
        return json(dati);
      }
      function denied(){return json({ok:false,code:'ADMIN_AUTH',error:'Accesso Management richiesto'})}
      if (!SECRET || !secretOk_(p.secret) || !mgmtSession_(p)) return denied();
      return withLock_(function(){if (!mgmtSession_(p)) return denied(); return p.action === 'managementRemoveDevice' ? usRimuoviDispositivo_(p) : json(usGestisciTesserati_(p))});
    } catch(e) {return json({ok:false,error:'Accesso o operazione non disponibile'})}
  };
})(route);
