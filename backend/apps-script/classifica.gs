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

route = (function (original) {
  return function (p) {
    if (p && p.action === 'managementStandingsConfig') {
      var conf = original(p);
      try {
        var b = JSON.parse(conf.getContent());
        if (!b.ok || !b.config) return conf;
        b.config.fonteUrl = String(standingsConfig_(p.season).fonteUrl || '');
        return json(b);
      } catch (e) { return conf; }
    }
    if (!p || (p.action !== 'standings' && p.action !== 'standingsSalva')) return original(p);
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
    try { return json(usUispSalva_(p)); }
    catch (e) { return json({ ok: false, error: e && e.message ? e.message : 'Classifica non salvata' }); }
  };
})(route);
