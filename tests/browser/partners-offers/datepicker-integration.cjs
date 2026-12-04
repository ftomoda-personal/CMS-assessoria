const assert=require('node:assert/strict');
const {chromium}=require(process.env.CMS_PLAYWRIGHT_PATH||'playwright');
const origin='http://127.0.0.1:4181';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const context=await browser.newContext({permissions:['clipboard-read','clipboard-write'],timezoneId:'America/Sao_Paulo'});
 const page=await context.newPage();page.setDefaultTimeout(10000);
 const errors=[],external=[];let combinations=0;
 page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin||['data:','blob:'].includes(u.protocol))return r.continue();external.push(u.href);return r.abort();});
 const button=name=>page.getByRole('button',{name,exact:true});
 const date=name=>page.getByRole('combobox',{name,exact:true});
 const popup=()=>page.locator('.spectra-date-picker__popover:popover-open');
 const iso=name=>page.locator(`input[type=hidden][name="${name}"]`).inputValue();
 const go=async(path='/offers/new')=>{await page.goto(origin+path);await page.getByRole('form').waitFor();};
 const state=()=>page.evaluate(async()=>{const url=(await(await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1];const {lab}=await import(url);return{offers:lab.offers,writes:lab.requests.filter(r=>r.startsWith('POST '))};});
 const theme=async mode=>{if(await page.locator('html').getAttribute('data-theme')===mode)return;const toggle=button(mode==='dark'?'Ativar modo escuro':'Ativar modo claro');if(!await toggle.isVisible())await button('Open navigation menu').click();await toggle.click();if(await button('Close navigation menu').isVisible())await button('Close navigation menu').click();assert.equal(await page.locator('html').getAttribute('data-theme'),mode);};
 const geometry=()=>popup().evaluate(p=>{const r=p.getBoundingClientRect(),field=p.closest('.spectra-date-picker').querySelector('.spectra-date-picker__trigger').getBoundingClientRect();return{top:r.top,bottom:r.bottom,height:r.height,fieldTop:field.top,fieldBottom:field.bottom,scrollY,scrollWidth:p.scrollWidth,clientWidth:p.clientWidth,cells:[...p.querySelectorAll('tbody tr:first-child button')].map(b=>({left:b.getBoundingClientRect().left,right:b.getBoundingClientRect().right})),left:r.left+p.clientLeft,right:r.left+p.clientLeft+p.clientWidth};});
 const stable=async()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 async function complete(){await page.getByRole('combobox',{name:'Parceiro',exact:true}).click();await page.getByRole('option',{name:'Parceiro Aurora Sintético',exact:true}).click();await page.getByRole('textbox',{name:'Título',exact:true}).fill('Oferta DatePicker sintética');await page.getByRole('textbox',{name:'Descrição',exact:true}).fill('Somente validação local da integração de datas.');await page.getByText('Agendar publicação',{exact:true}).click();}
 try{
 await page.clock.setFixedTime(new Date('2026-12-04T15:00:00Z'));
 if(process.env.CMS_DATEPICKER_PHASE!=='historical')for(const width of [375,768,1400])for(const mode of ['light','dark']){
  await page.setViewportSize({width,height:700});await go();await theme(mode);await complete();
  await date('Início').fill('');await date('Início').pressSequentially('15012027');assert.equal(await date('Início').inputValue(),'15/01/2027');assert.equal(await iso('startsOn'),'2027-01-15');
  await date('Início').evaluate(e=>e.setSelectionRange(0,2));await date('Início').pressSequentially('16');assert.equal(await date('Início').inputValue(),'16/01/2027');
  await date('Início').selectText();await page.evaluate(()=>navigator.clipboard.writeText('15012027'));await date('Início').press('ControlOrMeta+V');assert.equal(await iso('startsOn'),'2027-01-15');
  const beforeWrites=(await state()).writes.length;
  for(const invalid of ['31/02/2027','29/02/2027','15/13/2027','15/01/20','03/12/2026']){
   await date('Início').fill(invalid);assert.equal(await iso('startsOn'),'');
   await button('Salvar rascunho').click();assert.equal((await state()).writes.length,beforeWrites);assert.equal(await date('Início').getAttribute('aria-invalid'),'true');
   await button('Agendar publicação').click();assert.equal((await state()).writes.length,beforeWrites);assert.equal(await date('Início').inputValue(),invalid);
  }
  await date('Início').fill('29/02/2028');assert.equal(await iso('startsOn'),'2028-02-29');
  await date('Início').press('Enter');assert.equal((await state()).writes.length,beforeWrites,'Enter must not submit');
  await button('Escolher início').click();assert.equal(await popup().locator('[data-selected]').getAttribute('data-date'),'2028-02-29');
  await popup().locator('[data-date="2028-02-28"]').click();assert.equal(await date('Início').inputValue(),'28/02/2028');assert.equal(await date('Início').evaluate(e=>e===document.activeElement),true);
  await date('Início').fill('15/01/2027');await page.getByText('Data de expiração',{exact:true}).click();await date('Expiração').fill('14/01/2027');assert.equal(await iso('expiresOn'),'');await button('Salvar rascunho').click();assert.equal((await state()).writes.length,beforeWrites);
  await date('Expiração').fill('20/01/2027');await date('Início').fill('21/01/2027');assert.equal(await iso('startsOn'),'');await button('Agendar publicação').click();assert.equal((await state()).writes.length,beforeWrites);
  await date('Início').fill('15/01/2027');await date('Expiração').fill('');assert.equal(await iso('expiresOn'),'');await date('Expiração').fill('20/01/2027');
  await date('Expiração').fill('');
  // Navigation away from the separately recorded disabled-chevron boundary issue.
  await button('Escolher início').click();await stable();const start=await geometry();
  for(const name of ['Próximo mês','Próximo mês','Mês anterior','Mês anterior']){
   await button(name).click();await stable();const g=await geometry();assert.equal(g.scrollY,start.scrollY);assert.ok(Math.abs(g.top-start.top)<1);assert.equal(await iso('startsOn'),'2027-01-15');
   assert.ok(g.scrollWidth<=g.clientWidth+1);assert.equal(g.cells.length,7);assert.ok(g.cells.every(c=>c.left>=g.left-1&&c.right<=g.right+1));assert.ok(g.top>=g.fieldBottom+7||g.bottom<=g.fieldTop-7);
  }
  await page.keyboard.press('Escape');assert.equal(await date('Início').evaluate(e=>e===document.activeElement),true);
  await date('Início').press('ArrowDown');await page.keyboard.press('PageDown');await page.keyboard.press('PageUp');await page.keyboard.press('Escape');
  // Short available space: legitimate internal scrolling does not move the document.
  await page.setViewportSize({width,height:400});await date('Início').scrollIntoViewIfNeeded();await button('Escolher início').click();await stable();const short=await geometry();
  await popup().hover();await page.mouse.wheel(0,120);await page.waitForFunction(()=>document.querySelector('.spectra-date-picker__popover:popover-open').scrollTop>0);assert.equal(await page.evaluate(()=>scrollY),short.scrollY);await page.keyboard.press('Escape');
  // One actual save proves canonical dates reach the existing synthetic mutation path.
  await page.setViewportSize({width,height:700});await date('Expiração').fill('20/01/2027');await button('Salvar rascunho').click();await page.getByRole('table').waitFor();const saved=(await state()).offers.find(o=>o.title==='Oferta DatePicker sintética');assert.equal(saved.starts_on,'2027-01-15');assert.equal(saved.expires_on,'2027-01-20');
  assert.equal(await page.locator('.cms-mutation-toast').count(),1);await stable();assert.equal(await page.evaluate(()=>scrollY),0);
  const toast=await page.locator('.cms-mutation-toast').boundingBox();assert.ok(toast.y>=0&&toast.y+toast.height<=700);
  combinations++;console.log(`Manual input, paste/edit/clear, invalid draft/publication blocking, dynamic bounds, calendar, geometry, scroll and actual draft save PASS: ${width}/${mode}`);
 }
 // Existing published historical values survive an unrelated edit without coercion.
 await go('/offers/10000000-0000-0000-0000-000000000008/edit');assert.equal(await iso('startsOn'),'2026-10-01');assert.equal(await iso('expiresOn'),'2026-10-13');assert.equal(await date('Início').isDisabled(),true);await page.getByRole('textbox',{name:'Título',exact:true}).fill('Histórico preservado sintético');await button('Salvar alterações').click();await page.getByRole('table').waitFor();const historical=(await state()).offers.find(o=>o.id.endsWith('000008'));assert.equal(historical.starts_on,'2026-10-01');assert.equal(historical.expires_on,'2026-10-13');
 // An untouched historical scheduled draft can still be saved under its existing rules.
 await go('/offers/10000000-0000-0000-0000-000000000005/edit');
 await page.evaluate(async()=>{const url=(await(await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1];const {lab}=await import(url);Object.assign(lab.offers.find(o=>o.id.endsWith('000005')),{publication_mode:'scheduled',starts_on:'2026-12-01',has_expiration:true,expires_on:'2026-12-03'});window.dispatchEvent(new Event('focus'));});
 await page.waitForFunction(()=>!document.querySelector('main')?.textContent.includes('Atualizando dados'));
 // Reload from fixture state via normal navigation, without reseeding the document.
 await button('Cancelar').click();await page.getByRole('table').waitFor();await button('Editar oferta: Oferta sintética draft 1').click();await page.getByRole('form').waitFor();
 assert.equal(await date('Início').inputValue(),'01/12/2026');assert.equal(await date('Expiração').inputValue(),'03/12/2026');
 await page.getByRole('textbox',{name:'Título',exact:true}).fill('Rascunho histórico sintético');await button('Salvar rascunho').click();await page.getByRole('table').waitFor();const draftHistorical=(await state()).offers.find(o=>o.id.endsWith('000005'));assert.equal(draftHistorical.starts_on,'2026-12-01');assert.equal(draftHistorical.expires_on,'2026-12-03');
 // A partial edit of an initially empty date still participates in discard confirmation.
 await page.goto(origin+'/offers');await page.getByRole('table').waitFor();
 await page.evaluate(async()=>{const url=(await(await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1];const {lab}=await import(url);Object.assign(lab.offers.find(o=>o.id.endsWith('000005')),{publication_mode:'scheduled',starts_on:null});window.dispatchEvent(new Event('focus'));});
 await page.waitForFunction(()=>!document.querySelector('main')?.textContent.includes('Atualizando dados'));await button('Editar oferta: Oferta sintética draft 1').click();await page.getByRole('form').waitFor();
 await date('Início').fill('15/');assert.equal(await iso('startsOn'),'');await button('Cancelar').click();await page.getByRole('dialog',{name:'Descartar alterações?',exact:true}).waitFor();await page.keyboard.press('Escape');assert.equal(await button('Cancelar').evaluate(e=>e===document.activeElement),true);
 // Regression originally reproduced before the authorized boundary-focus correction.
 await go();await page.getByText('Agendar publicação',{exact:true}).click();await button('Escolher início').click();await button('Próximo mês').click();await button('Mês anterior').click();await stable();
 assert.equal(await page.locator('.spectra-date-picker__popover:popover-open').count(),1,'D1: minimum-month chevron must not dismiss popup');
 assert.equal(await button('Mês anterior').isDisabled(),true);assert.match(await page.evaluate(()=>document.activeElement.className),/spectra-date-picker__day/);
 await page.keyboard.press('Escape');await date('Início').fill('15/01/2027');await page.getByText('Data de expiração',{exact:true}).click();await date('Expiração').fill('20/01/2027');await button('Escolher início').click();await button('Mês anterior').click();await button('Próximo mês').click();await stable();
 assert.equal(await popup().count(),1,'D1: maximum-month chevron must not dismiss popup');assert.equal(await button('Próximo mês').isDisabled(),true);assert.match(await page.evaluate(()=>document.activeElement.className),/spectra-date-picker__day/);assert.equal(await iso('startsOn'),'2027-01-15');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log(`${combinations} integrated combinations executed; historical published/draft values and discard checked; pageerrors=0, external requests=0.`);
 console.log('D1 min/max focused-chevron regression PASS after authorized Spectra correction.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
