const assert = require('node:assert/strict');
const { chromium } = require(process.env.CMS_PLAYWRIGHT_PATH || 'playwright');
const origin = 'http://127.0.0.1:4181';
(async () => {
 const browser = await chromium.launch({channel:'chrome',headless:true}); const page = await browser.newPage({viewport:{width:1400,height:909}}); const errors=[], external=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const u=new URL(r.request().url()); if(u.origin===origin||['data:','blob:'].includes(u.protocol)) return r.continue(); external.push(u.href); return r.abort();});
 await page.clock.setFixedTime(new Date('2026-12-03T15:00:00Z'));
 const go=async path=>{await page.waitForFunction(()=>!/Salvando alteração|Atualizando dados/.test(document.querySelector('main')?.textContent??'')); await page.evaluate(async path=>{(await import('/src/app/routes.tsx')).navigate(path); await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));},path); await page.waitForURL(origin+path);};
 const reset=async()=>{await page.getByRole('button',{name:'Reiniciar cenário',exact:true}).click();await page.getByRole('table').waitFor();};
 const field=name=>page.getByRole('textbox',{name,exact:true});
 const state=()=>page.evaluate(async()=>{const {lab,availabilitySnapshot}=await import((await (await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1]); return {offers:lab.offers,disabled:[...availabilitySnapshot().disabledIds]};});
 async function discard(path,label,name) {
  await go(path); await page.getByRole('form').waitFor(); const initial=await field(label).inputValue(); await field(label).fill(name);
  await page.getByRole('button',{name:'Cancelar',exact:true}).click(); const dialog=page.getByRole('dialog',{name:'Descartar alterações?'}); await dialog.waitFor();
  await dialog.getByRole('button',{name:'Continuar editando'}).click(); assert.equal(await field(label).inputValue(),name);
  await field(label).fill(initial); await page.getByRole('button',{name:'Cancelar',exact:true}).click(); await page.getByRole('table').waitFor(); assert.equal(await dialog.isVisible(),false);
  await go(path); await field(label).fill(name); await page.getByRole('button',{name:'Cancelar',exact:true}).click(); await dialog.getByRole('button',{name:'Descartar e voltar'}).click(); await page.getByRole('table').waitFor();
 }
 try {
  await page.goto(origin+'/tests/browser/partners-offers/fixture.html'); await page.getByRole('table').waitFor();
  await page.getByText('Mostrando 1-10 de 16 ofertas').waitFor(); assert.equal(await page.locator('tbody tr').count(),10);
  await page.getByRole('button',{name:'Página 2',exact:true}).click(); await page.getByText('Mostrando 11-16 de 16 ofertas').waitFor(); assert.equal(await page.locator('tbody tr').count(),6);
  await discard('/partners/new','Nome','Parceiro descartado'); await discard('/partners/10000000-0000-0000-0000-000000000003/edit','Nome','Outro parceiro');
  await discard('/offers/new','Título','Oferta descartada'); await discard('/offers/10000000-0000-0000-0000-000000000006/edit','Título','Outra oferta');
  console.log('R3 pagination and R6 all four forms: PASS');
  await go('/offers/10000000-0000-0000-0000-000000000006/edit'); await field('Título').fill('Edição com Toast'); await page.getByRole('button',{name:'Salvar alterações',exact:true}).click(); await page.getByRole('table').waitFor(); await page.locator('.cms-mutation-toast').waitFor(); assert.equal(await page.locator('.cms-mutation-toast').count(),1);
  for(const width of [375,768,1400]) {await page.setViewportSize({width,height:909}); await page.evaluate(()=>window.scrollTo(0,0));const r=await page.locator('.cms-mutation-toast').boundingBox();assert.ok(r.x>=0&&r.x+r.width<=width+1); if(width>600) assert.ok(Math.abs(r.x+r.width-(width-(width<=1063?24:48)))<1);}
  await page.setViewportSize({width:1400,height:909});await go('/partners');assert.equal(await page.locator('.cms-mutation-toast').count(),0);
  console.log('R5 confirmed feedback/route cleanup/three widths: PASS');
  await reset();await go('/partners/10000000-0000-0000-0000-000000000003/edit');await page.getByRole('button',{name:'Desabilitar parceiro',exact:true}).click();
  await page.getByRole('dialog').getByText(/1 ofertas ativas serão desativadas/).waitFor();await page.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}).click();await page.getByText(/Parceiro e ofertas ativas desabilitados de forma consistente/).waitFor();
  let data=await state();assert.equal(data.offers.find(o=>o.id.endsWith('006')).effective_status,'inactive');assert.equal(data.offers.find(o=>o.id.endsWith('007')).effective_status,'draft');
  await go('/offers/10000000-0000-0000-0000-000000000007/edit');assert.equal(await page.getByRole('button',{name:'Ativar agora',exact:true}).count(),0);assert.equal(await page.getByRole('button',{name:'Publicar agora',exact:true}).isDisabled(),true);
  await go('/partners/10000000-0000-0000-0000-000000000003/edit');await page.getByRole('button',{name:'Reativar parceiro',exact:true}).click();await page.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}).click();await page.getByText(/Parceiro reativado na simulação/).waitFor();assert.equal((await state()).offers.find(o=>o.id.endsWith('006')).effective_status,'inactive');
  console.log('R4 synthetic cascade/reactivation/scheduled cancellation: PASS');
  await reset();await page.evaluate(async()=>{const {setReviewClock}=await import((await (await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1]);setReviewClock(()=>new Date('2026-12-03T15:00:00Z'));});
  await go('/offers/new');await page.getByRole('combobox',{name:'Parceiro',exact:true}).click();await page.getByRole('option',{name:'Parceiro Aurora Sintético',exact:true}).click();await field('Título').fill('Publicação hoje');await field('Descrição').fill('Descrição fictícia.');await page.getByRole('button',{name:'Publicar agora',exact:true}).click();await page.getByRole('table').waitFor();assert.equal((await state()).offers.find(o=>o.title==='Publicação hoje').starts_on,'2026-12-03');
  console.log('R1 current São Paulo date under deterministic test clock: PASS');
  await go('/offers/new');await page.getByRole('radio',{name:'Agendar publicação',exact:false}).focus();await page.keyboard.press('Space');
  const start=page.locator('.spectra-date-picker').filter({has:page.locator('[name="startsOn"]')});
  // Component uses a button, not a parallel native date input.
  const trigger=start.locator('.spectra-date-picker__trigger');await trigger.waitFor();
  for(const mode of ['light','dark']) {
   if(mode==='dark') await page.getByRole('button',{name:'Ativar modo escuro'}).click();
   for(const width of [375,768,1400]) {
    await page.setViewportSize({width,height:909});await trigger.focus();await page.keyboard.press('Enter');await page.getByRole('dialog').waitFor();
    const popup=await page.getByRole('dialog').boundingBox(); assert.ok(popup.x>=0 && popup.x+popup.width<=width+1); assert.ok(await page.getByRole('grid').count()); await page.keyboard.press('ArrowRight');await page.keyboard.press('Enter');await page.getByRole('dialog').waitFor({state:'hidden'});
    assert.equal(await trigger.evaluate(el=>el===document.activeElement),true);
    const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);assert.equal(overflow,false);
    await page.getByRole('button',{name:'Limpar início',exact:true}).click();
   }
  }
  assert.equal(await page.locator('input[type="date"]').count(),0); void start;
  console.log('R2 Spectra picker selection/clear/focus/themes/six combinations: PASS');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('pageerrors=0; external requests=0');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
