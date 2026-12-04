const assert = require('node:assert/strict');
const { chromium } = require(process.env.CMS_PLAYWRIGHT_PATH || 'playwright');
const origin = 'http://127.0.0.1:4181';
(async () => {
 const browser = await chromium.launch({channel:'chrome',headless:true});
 const page = await browser.newPage({viewport:{width:1400,height:909}}); page.setDefaultTimeout(10000);
 const errors=[], external=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin||['data:','blob:'].includes(u.protocol))return r.continue();external.push(u.href);return r.abort();});
 const button=name=>page.getByRole('button',{name,exact:true});
 const reach=async target=>{await target.waitFor();await page.waitForFunction(el=>!el.disabled,await target.elementHandle());for(let i=0;i<100;i++){if(await target.evaluate(el=>el===document.activeElement))return;await page.keyboard.press('Tab');}throw Error('Unreachable control');};
 const press=async target=>{await reach(target);await page.keyboard.press('Enter');};
 const settle=()=>page.waitForFunction(()=>!/Atualizando dados|Carregando parceiros/.test(document.querySelector('main')?.textContent??''));
 let moduleUrl;
 const snapshot=()=>page.evaluate(async url=>{const m=await import(url);return {offers:m.lab.offers,partners:m.lab.partners,history:m.scheduleCancellationHistory(),eligible:m.isPartnerEligible(m.id(3))};},moduleUrl);
 const partner=async()=>{await press(button('Revisar parceiros'));await page.getByRole('table').waitFor();await press(button('Editar parceiro: Parceiro Aurora Sintético'));await page.getByRole('form').waitFor();await settle();};
 async function theme(mode) {
  if(await page.locator('html').getAttribute('data-theme')===mode)return;
  const toggle=button(mode==='dark'?'Ativar modo escuro':'Ativar modo claro');
  if(!await toggle.isVisible())await button('Open navigation menu').click();
  await toggle.click();const close=button('Close navigation menu');if(await close.isVisible())await close.click();
  assert.equal(await page.locator('html').getAttribute('data-theme'),mode);
 }
 try {
  for(const width of [375,768,1400])for(const mode of ['light','dark']) {
   await page.setViewportSize({width,height:909});const response=await page.goto(origin+'/tests/browser/partners-offers/fixture.html');assert.equal(response.status(),200);await page.getByRole('table').waitFor();await theme(mode);
   moduleUrl=await page.evaluate(async()=>(await(await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1]);
   await page.clock.setFixedTime(new Date('2026-12-04T15:00:00Z'));
   await page.evaluate(async url=>{const m=await import(url);m.setReviewClock(()=>new Date('2026-12-04T15:00:00Z'));const active=m.lab.offers.find(o=>o.id===m.id(6)),scheduled=m.lab.offers.find(o=>o.id===m.id(7));m.lab.offers.push({...active,id:m.id(201)},{...scheduled,id:m.id(202)},{...scheduled,id:m.id(203)});window.dispatchEvent(new Event('focus'));},moduleUrl);
   await partner();const before=await snapshot();assert.equal(before.history.length,0);
   await press(button('Desabilitar parceiro'));let dialog=page.getByRole('dialog',{name:'Desabilitar parceiro?',exact:true});await dialog.waitFor();
   await dialog.getByText(/2 ofertas ativas serão desativadas\. 3 ofertas agendadas retornarão ao rascunho/).waitFor();
   const box=await dialog.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1);
   await press(dialog.getByRole('button',{name:'Cancelar',exact:true}));await dialog.waitFor({state:'hidden'});assert.deepEqual(await snapshot(),before);
   await press(button('Desabilitar parceiro'));dialog=page.getByRole('dialog',{name:'Desabilitar parceiro?',exact:true});await press(dialog.getByRole('button',{name:'Confirmar',exact:true}));await button('Reativar parceiro').waitFor();await settle();
   const after=await snapshot();assert.equal(after.eligible,false);assert.deepEqual(after.partners,before.partners);assert.equal(after.history.length,3);
   for(const previous of before.offers){const next=after.offers.find(o=>o.id===previous.id);if(previous.partner_id?.endsWith('003')&&previous.effective_status==='active')assert.deepEqual(next,{...previous,enabled:false,effective_status:'inactive'});else if(previous.effective_status==='scheduled'){assert.deepEqual(next,{...previous,effective_status:'draft',published_at:null,starts_on:null,publication_mode:'now',enabled:true});assert.deepEqual(after.history.find(e=>e.before.id===previous.id).before,previous);}else assert.deepEqual(next,previous);}
   // A cancelled schedule is a draft in the actual form, with publication blocked.
   await press(button('Revisar ofertas'));await page.getByRole('table').waitFor();await press(button('Editar oferta: Oferta sintética scheduled 3'));await page.getByRole('form').waitFor();assert.equal(await button('Ativar agora').count(),0);assert.ok(await button('Publicar agora').isDisabled());assert.equal(await page.locator('input[name="startsOn"]').count(),0);
   await page.clock.setFixedTime(new Date('2026-12-21T15:00:00Z'));
   await page.evaluate(async url=>{const m=await import(url);m.setReviewClock(()=>new Date('2026-12-21T15:00:00Z'));window.dispatchEvent(new Event('focus'));},moduleUrl);await settle();
   assert.deepEqual(await snapshot(),after);
   await partner();assert.ok(await button('Excluir parceiro').isDisabled());await press(button('Reativar parceiro'));dialog=page.getByRole('dialog',{name:'Reativar parceiro?',exact:true});await dialog.getByText(/agendamentos cancelados não serão restaurados/).waitFor();await press(dialog.getByRole('button',{name:'Confirmar',exact:true}));await button('Desabilitar parceiro').waitFor();await settle();
   const enabled=await snapshot();assert.equal(enabled.eligible,true);assert.deepEqual(enabled.offers,after.offers);assert.deepEqual(enabled.history,after.history);assert.deepEqual(enabled.partners,after.partners);
   await press(button('Revisar ofertas'));await page.getByRole('table').waitFor();await press(button('Editar oferta: Oferta sintética scheduled 3'));await page.getByRole('form').waitFor();await reach(button('Publicar agora'));assert.equal(await button('Ativar agora').count(),0);assert.equal(await page.getByText('Rascunho',{exact:true}).count(),1);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   console.log(`Schedule policy ${width}px ${mode}: counts 2/3, cancel, atomic disable, history, date passage, reactivation without restore PASS`);
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('6/6 targeted combinations; pageerrors=0; external requests=0');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
