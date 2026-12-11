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
