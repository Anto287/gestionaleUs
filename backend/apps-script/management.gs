// Estensioni del Management. Il registro rimane privato e viene letto solo su richiesta.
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

function usRiepilogoManagement_() {
  var sheet = mgmtSheet_('Attivita', false);
  var count = sheet ? Math.max(0, sheet.getLastRow() - 1) : 0;
  var size = Math.min(count, 500);
  var stats = {ok:true, totale:count, campione:size, aperture:0, tesserati:0, admin:0, ultimi:[]};
  if (!size) return stats;
  var rows = sheet.getRange(count - size + 2, 2, size, 1).getValues();
  for (var i = rows.length - 1; i >= 0; --i) {
    var a = JSON.parse(rows[i][0]).activity;
    if (!a || a.esito !== 'riuscita') continue;
    if (a.sezione === 'tesserati' && a.azione === 'Accesso tesserato') stats.tesserati++;
    else if (a.sezione === 'accessi' && a.azione === 'Apertura app') stats.aperture++;
    else if (a.sezione === 'management' && a.azione === 'Accesso Management') stats.admin++;
    else continue;
    if (stats.ultimi.length < 6) stats.ultimi.push({
      id:a.id, data:a.data, azione:a.azione, deviceId:a.deviceId,
      giocatore:a.sezione === 'tesserati' ? a.elemento : ''
    });
  }
  return stats;
}

function usRichiestaAdmin_(p) {
  function denied() {
    return json({ok:false, code:'ADMIN_AUTH', error:'Accesso Management richiesto'});
  }
  if (!SECRET || !secretOk_(p.secret) || !mgmtSession_(p)) return denied();
  if (p.action === 'managementOverview') return json(usRiepilogoManagement_());
  return withLock_(function() {
    if (!mgmtSession_(p)) return denied();
    if (p.action === 'managementRemoveDevice') return usRimuoviDispositivo_(p);
    return json(usGestisciTesserati_(p));
  });
}

route = (function(original){
  return function(p){
    if (!p || (p.action !== 'tesseratoLeggi' && p.action !== 'managementTesserati' && p.action !== 'managementRemoveDevice' && p.action !== 'managementOverview')) return original(p);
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
      return usRichiestaAdmin_(p);
    } catch(e) {return json({ok:false,error:'Accesso o operazione non disponibile'})}
  };
})(route);
