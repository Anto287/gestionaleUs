import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'
import { fixtures } from './fixtures.mjs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const server=await createServer({server:{host:'127.0.0.1',port:5183,strictPort:true}})
await server.listen()
let browser
try {
 browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,headless:true})
 for(const width of [320,390,820,1440]){
  const ctx=await browser.newContext({viewport:{width,height:950},reducedMotion:'reduce'})
  const page=await ctx.newPage(), data=fixtures()
  const player=data.giocatori.find(g=>g.id==='g1')
  const name=player.cognome+' '+player.nome
  data.giocatori.push({id:'eliminabile',nome:'Test',cognome:'Senza storico'})
  data.allenamenti.push({id:'futura',data:'2099-12-31',presenze:{}})
  const beforeMatches=JSON.stringify(data.partite), beforeTraining=JSON.stringify(data.allenamenti)
  const writes=[]
  await page.addInitScript(()=>localStorage.setItem('usriolunato:__secret','test-only'))
  await ctx.route('https://script.google.com/**', async route=>{
   const b=route.request().postDataJSON(), res={ok:true}
   if(b.action==='seasons') Object.assign(res,{stagioni:['2026/27'],attiva:'2026/27'})
   if(b.action==='listAll')res.liste=b.richieste.map(r=>({collection:r.collection,items:data[r.collection]||[]}))
   if(b.action==='list')res.items=data[b.collection]||[]
   if(b.action==='archivioList')Object.assign(res,{documenti:[],foto:[]})
   if(b.action==='delete'){writes.push(b);assert.equal(b.collection,'giocatori');data[b.collection]=data[b.collection].filter(r=>r.id!==b.id)}
   if(b.action==='put'){writes.push(b);assert.equal(b.collection,'giocatori');data[b.collection]=[...data[b.collection].filter(r=>r.id!==b.record.id),b.record]}
   await route.fulfill({json:res})
  })
  const go=async path=>page.goto('http://127.0.0.1:5183/#/'+path)
  const visible=async path=>{await go(path);await page.getByText(name,{exact:true}).first().waitFor()}
  const put=()=>page.waitForResponse(r=>r.url().startsWith('https://script.google.com/')&&r.request().postDataJSON()?.action==='put')
  // Anagrafica senza storico eliminabile, quella con gol/presenze no.
  await go('rosa/eliminabile')
  await page.getByRole('button',{name:'Elimina giocatore',exact:true}).waitFor()
  await go('rosa/g1')
  await page.getByRole('heading',{name,exact:true}).waitFor()
  assert.equal(await page.getByRole('button',{name:'Elimina giocatore',exact:true}).count(),0)
  await page.getByRole('button',{name:'Archivia giocatore',exact:true}).click()
  const archivia=put()
  await page.getByRole('button',{name:'Archivia',exact:true}).click()
  await archivia
  assert.equal(data.giocatori.find(g=>g.id==='g1').categoria,'archiviato')
  assert.equal(data.giocatori.find(g=>g.id==='g1').tessera,player.tessera)
  assert.equal(JSON.stringify(data.allenamenti),beforeTraining)
  assert.equal(JSON.stringify(data.partite),beforeMatches)
  const archivio=page.getByText('Giocatori archiviati · 1',{exact:true})
  await archivio.waitFor()
  assert.equal(await page.getByRole(width<576?'article':'row').filter({hasText:name}).count(),0)
  await archivio.click()
  const region=page.getByRole('region',{name:'Giocatori archiviati',exact:true})
  await region.getByRole('button',{name:'Riattiva giocatore',exact:true}).waitFor()
  assert.ok(await region.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
  await page.screenshot({path:join(tmpdir(),`archive-rosa-${width}.png`)})
  await region.getByRole('button',{name:'Apri scheda',exact:true}).click()
  await page.getByRole('heading',{name,exact:true}).waitFor()
  await page.getByText('Archiviato',{exact:true}).first().waitFor()
  assert.equal(await page.getByRole('button',{name:'Elimina giocatore',exact:true}).count(),0)
  await visible('allenamenti')
  // Presenza vecchia con nome ancora visibile, seduta futura senza giocatore archiviato.
  await go('allenamenti?seduta=a1')
  await page.reload()
  const dialog=page.getByRole('dialog')
  await dialog.getByRole('button',{name,exact:true}).waitFor()
  assert.equal(await dialog.getByRole('button',{name,exact:true}).getAttribute('aria-pressed'),'true')
  await go('allenamenti?seduta=futura')
  await page.reload()
  await dialog.getByText(/presenti/).first().waitFor()
  assert.equal(await dialog.getByRole('button',{name,exact:true}).count(),0)
  await visible('statistiche')
  console.log('Statistiche della stagione presenti dopo archiviazione', width)
  await page.getByRole('tab',{name:/Albo d.oro/}).click()
  await page.locator('[role=tabpanel]:visible').getByText(name,{exact:true}).first().waitFor()
  await go('partite/p0')
  await page.getByText(name,{exact:true}).first().waitFor()
  await go('formazione')
  await page.getByRole('heading',{name:'Formazione',exact:true}).waitFor()
  assert.equal(await page.getByText(name,{exact:true}).count(),0)
  await go('rosa/g1')
  await page.getByRole('button',{name:'Riattiva giocatore',exact:true}).click()
  const riattiva=put()
  await page.getByRole('button',{name:'Riattiva',exact:true}).click()
  await riattiva
  const restored=data.giocatori.find(g=>g.id==='g1')
  assert.equal(restored.categoria,player.categoria)
  assert.equal(restored.tessera,player.tessera)
  assert.equal(restored.id,player.id)
  assert.equal(restored.archiviazioni.length,1)
  assert.ok(restored.archiviazioni[0].al)
  assert.equal(JSON.stringify(data.allenamenti),beforeTraining)
  assert.equal(JSON.stringify(data.partite),beforeMatches)
  await go('allenamenti?seduta=futura')
  await page.reload()
  await dialog.getByRole('button',{name,exact:true}).waitFor()
  assert.equal(writes.length,2)
  await ctx.close()
  console.log(`Archiviazione rosa verificata a ${width}px (storico, statistiche, nuova seduta, riattivazione)`)
 }
}finally{await browser?.close();await server.close()}
