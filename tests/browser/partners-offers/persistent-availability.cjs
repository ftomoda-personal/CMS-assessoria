const assert = require('node:assert/strict');
const { chromium } = require(process.env.CMS_PLAYWRIGHT_PATH || 'playwright');
const origin = 'http://127.0.0.1:4181';
(async () => {
 const browser = await chromium.launch({channel:'chrome', headless:true});
 const page = await browser.newPage({viewport:{width:1400,height:900}});
 const errors=[],external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin||['data:','blob:'].includes(u.protocol))return r.continue();external.push(u.origin);return r.abort();});
 const load = async mode => {
  await page.goto(`${origin}/tests/browser/partners-offers/fixture.html${mode ? '?availability=persistent-contract' : ''}`);
  await page.getByRole('table').waitFor();
  await page.evaluate(async()=>{const {navigate}=await import('/src/app/routes.tsx');navigate('/partners/10000000-0000-0000-0000-000000000003/edit');});
  await page.getByRole('button',{name:'Desabilitar parceiro',exact:true}).waitFor();
 };
 const change = async label => {
  await page.getByRole('button',{name:label,exact:true}).click();
  const d=page.getByRole('dialog',{name:label+'?'});await d.waitFor();
  await d.getByRole('button',{name:'Confirmar',exact:true}).click();
  await d.waitFor({state:'hidden'});
 };
 const snapshot = () => page.evaluate(async()=>{
  const source=await (await fetch('/tests/browser/partners-offers/fixture.tsx')).text();
  const path=source.match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1];
  const {lab,scheduleCancellationHistory}=await import(path);
  return {offers:lab.offers,partners:lab.partners,history:scheduleCancellationHistory()};
 });
 try {
  // Existing approved fixture explicitly keeps its simulation path.
  await load(false);await change('Desabilitar parceiro');
  await page.getByText('Simulação confirmada',{exact:true}).waitFor();
  assert.equal((await snapshot()).offers.find(o=>o.id.endsWith('007')).effective_status,'draft');
  console.log('Explicit existing synthetic seam: PASS');
  // No synthetic availability context: actual provider -> repository -> receipt.
  await load(true);const before=await snapshot();await change('Desabilitar parceiro');
  await page.getByText('Disponibilidade confirmada',{exact:true}).waitFor();
  await page.getByText('1 ofertas desativadas; 1 agendamentos cancelados; 3 ofertas não afetadas. Histórico preservado.',{exact:true}).waitFor();
  const disabled=await snapshot();
  assert.equal(disabled.partners.find(p=>p.id.endsWith('003')).available,false);
  assert.equal(disabled.offers.find(o=>o.id.endsWith('006')).effective_status,'inactive');
  assert.equal(disabled.offers.find(o=>o.id.endsWith('007')).effective_status,'draft');
  assert.deepEqual(disabled.history[0].before,before.offers.find(o=>o.id.endsWith('007')));
  for(const width of [375,768,1400]){
   await page.setViewportSize({width,height:900});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   assert.ok(await page.getByRole('button',{name:'Reativar parceiro',exact:true}).isEnabled());
  }
  await change('Reativar parceiro');await page.getByText('Disponibilidade confirmada',{exact:true}).waitFor();
  const reenabled=await snapshot();assert.deepEqual(reenabled.offers,disabled.offers);assert.deepEqual(reenabled.history,disabled.history);
  console.log('Persistent application seam over synthetic RPC contract; counts/history/reactivation/three widths: PASS');
  // A new failed command cannot expose the previous successful receipt message.
  await page.getByLabel('Resultado sintético',{exact:true}).selectOption('rejected');
  await change('Desabilitar parceiro');
  assert.equal(await page.getByText('Disponibilidade confirmada',{exact:true}).count(),0);
  assert.equal(await page.getByText('Parceiro reativado. Ofertas e agendamentos foram preservados, sem reativação ou restauração automática.',{exact:true}).count(),0);

  for(const outcome of ['rejected','uncertain']){
   await load(true);const prior=await snapshot();
   await page.getByLabel('Resultado sintético',{exact:true}).selectOption(outcome);
   await change('Desabilitar parceiro');
   assert.equal(await page.getByText('Disponibilidade confirmada',{exact:true}).count(),0);
   assert.deepEqual((await snapshot()).offers,prior.offers);
   if(outcome==='uncertain')assert.ok(await page.getByRole('button',{name:'Desabilitar parceiro',exact:true}).isDisabled());
  }
  console.log('Rejection/uncertainty without false success or local cascade: PASS');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  console.log('pageerrors=0; external requests=0; DB behavior NOT validated by this test');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
