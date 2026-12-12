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
