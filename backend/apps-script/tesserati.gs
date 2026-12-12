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
  var matches = listDalFoglio_('giocatori',season).filter(function(g){return g.id === id});
  var g = matches[0];
  if (matches.length !== 1 || !usTesseraValida_(g)) throw Error();
  function testo(v){return typeof v === 'string' ? v : ''}
  function numero(v){return Number.isFinite(v) ? v : 0}
  function eventi(lista) {
    return (lista || []).reduce(function(sum,e){ return sum + (e.giocatoreId === id ? numero(e.quantita) : 0) },0);
  }
  var stats = {presenze:0,gol:0,assist:0,vinte:0,pari:0,perse:0};
  var partite = listDalFoglio_('partite',season).map(function(m){
    var r = {data:testo(m.data),ora:testo(m.ora),avversario:testo(m.avversario),inCasa:m.inCasa===true,giocata:m.giocata!==false,amichevole:m.amichevole===true};
    if (r.giocata) {
      r.fatti = numero(m.golFatti);
      r.subiti = numero(m.golSubiti);
      if ((m.titolari || []).concat(m.subentrati || []).indexOf(id)>=0) stats.presenze++;
      stats.gol += eventi(m.marcatori);
      stats.assist += eventi(m.assist);
      stats[r.fatti > r.subiti ? 'vinte' : r.fatti < r.subiti ? 'perse' : 'pari']++;
    }
    return r;
  });
  var classifica = JSON.parse(props.getProperty('US_CLASS_'+mgmtDigest_(season)) || 'null');
  if (props.getProperty(key)!==raw || grant.scadenza<=Date.now()) throw Error();
  return {ok:true,stagione:season,scheda:{nome:testo(g.nome),cognome:testo(g.cognome),ruolo:testo(g.ruoloPreferito),maglia:numero(g.numeroMaglia)},stats:stats,partite:partite,classifica:classifica};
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
