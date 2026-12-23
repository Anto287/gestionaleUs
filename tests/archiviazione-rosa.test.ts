import { riepilogoQuote } from '../src/lib/quota.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { archiviaGiocatore, riattivaGiocatore, attivoAllaData, haStoricoGiocatore } from '../src/lib/archiviazioneRosa.ts'
import { isArchiviato, isGiocatore, isDirigente, puoPassareSoloAllenamento, OPZIONI_CATEGORIA } from '../src/lib/categoria.ts'
import type { Giocatore, Allenamento, Partita, Distinta } from '../src/types.ts'
const base: Giocatore = {id:'g',nome:'Test',cognome:'Prova',categoria:'entrambi',tessera:'TEST',ruoloDirigenza:'Presidente'}
const seduta: Allenamento = {id:'s',data:'2026-10-10',presenze:{g:true}}
const partita: Partita = {id:'p',data:'2026-10-10',avversario:'Test',inCasa:true,golFatti:1,golSubiti:0,marcatori:[],assist:[],ammoniti:[],espulsi:[]}
test('archivia e riattiva mantenendo id, dati e periodi di inattività', () => {
 const g = {...base,...archiviaGiocatore(base,'2026-12-01')}
 assert.equal(g.id,base.id)
 assert.equal(g.tessera,base.tessera)
 assert.equal(isArchiviato(g),true)
 assert.equal(isDirigente(g),true)
 assert.equal(isGiocatore(g),true)
 assert.equal(puoPassareSoloAllenamento({...g,tessera:''}),false)
 assert.equal(OPZIONI_CATEGORIA.some(x=>x.value==='archiviato'),false)
 assert.equal(attivoAllaData(g,'2026-11-30'),true)
 assert.equal(attivoAllaData(g,'2026-12-01'),false)
 const r = {...g,...riattivaGiocatore(g,'2026-12-10')}
 assert.equal(isArchiviato(r),false)
 assert.equal(r.categoria,'entrambi')
 assert.equal(r.id,'g')
 assert.equal(attivoAllaData(r,'2026-12-09'),false)
 assert.equal(attivoAllaData(r,'2026-12-10'),true)
 const s={...r,...archiviaGiocatore(r,'2026-12-20')}
 assert.equal(attivoAllaData(s,'2026-12-15'),true)
 assert.equal(attivoAllaData(s,'2026-12-25'),false)
 assert.equal(s.archiviazioni?.length,2)
})
test('protezione eliminazione: presenze normali e ospiti, gol, assist, cartellini, formazione, distinta e quote', () => {
 assert.equal(haStoricoGiocatore(base,[],[]),false)
 assert.equal(haStoricoGiocatore(base,[seduta],[]),true)
 assert.equal(haStoricoGiocatore(base,[{...seduta,presenze:{g:false}}],[]),true)
 assert.equal(haStoricoGiocatore(base,[{...seduta,presenze:{},presenzeOspiti:{g:true}}],[]),true)
 for(const patch of [
  {marcatori:[{giocatoreId:'g',quantita:1}]},{assist:[{giocatoreId:'g',quantita:1}]},
  {ammoniti:['g']},{espulsi:['g']},{titolari:['g']},{subentrati:['g']},
  {formazione:{modulo:'4-3-3',posti:['g'],cambi:[]}},
 ]) assert.equal(haStoricoGiocatore(base,[],[{...partita,...patch}]),true)
 const distinta: Distinta={id:'d',creata:'2026-10-10',testata:{},convocati:[{id:'g',label:'Test',raw:{},amount:4}]}
 assert.equal(haStoricoGiocatore(base,[],[],[distinta]),true)
 assert.equal(haStoricoGiocatore({...base,quotaPagata:true},[],[]),true)
 assert.equal(haStoricoGiocatore({...base,...archiviaGiocatore(base,'2026-12-01')},[],[]),true)
})

test('saldo stagionale blocca solo l’archiviazione, anche con interruttore', () => {
 const oggi = '2026-12-01'
 const saldo = {...base, quotaImporto: 50, versamentiQuota: [{id:'v',data:oggi,importo:50}]}
 assert.deepEqual(archiviaGiocatore(saldo, oggi), {})
 assert.deepEqual(archiviaGiocatore({...base,quotaPagata:true}, oggi), {})
 assert.equal(archiviaGiocatore({...base,quotaEsente:true}, oggi).categoria, 'archiviato')
 assert.equal(archiviaGiocatore({...saldo,versamentiQuota:[],quotaPagata:false}, oggi).categoria, 'archiviato')
 const archivio = {...base, ...archiviaGiocatore(base, oggi)}
 const pagato = {...archivio, quotaPagata:true}
 assert.equal(riattivaGiocatore(pagato, oggi).categoria, 'entrambi')
 const q = riepilogoQuote([base, archivio, pagato, {...archivio,quotaEsente:true},
   {...archivio,quotaImporto:50,versamentiQuota:[{id:'a',data:oggi,importo:20}]}])
 assert.deepEqual([q.saldati,q.totali,q.esenti,q.aperte,q.raccolto,q.mancante],[1,2,0,1,20,0])
})
