const assert=require('node:assert/strict');
const {chromium}=require(process.env.CMS_PLAYWRIGHT_PATH||'playwright');
const origin='http://127.0.0.1:4181';
const phase=process.env.CMS_INTERACTION_PHASE;
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1400,height:700}});page.setDefaultTimeout(10000);
 const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin||['data:','blob:'].includes(u.protocol))return r.continue();external.push(u.href);return r.abort();});
 const button=name=>page.getByRole('button',{name,exact:true});const field=name=>page.getByRole('textbox',{name,exact:true});
 const go=async path=>{await page.goto(origin+path);try{await page.getByRole(path.endsWith('new')||path.endsWith('edit')?'form':'table').waitFor();}catch(error){console.log('Navigation diagnostic',path,page.url(),await page.locator('body').innerText(),errors,await page.evaluate(async()=>{const url=(await(await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1];const m=await import(url);return {read:m.lab.read,partners:m.lab.partners,requests:m.lab.requests};}));throw error;}};
 const reach=async(target,key='Tab')=>{await target.waitFor();await page.waitForFunction(el=>!el.disabled,await target.elementHandle());for(let i=0;i<120;i++){if(await target.evaluate(el=>el===document.activeElement))return;await page.keyboard.press(key);}throw Error('Control not reached with '+key);};
 const chooseSchedule=()=>page.getByText('Agendar publicação',{exact:true}).click();
 const day=key=>page.locator(`.spectra-date-picker__popover:popover-open [data-date="${key}"]`);
 const dateField=name=>page.getByRole('combobox',{name,exact:true});
 const openStart=()=>button('Escolher início').click();
 const openExpiration=()=>button('Escolher expiração').click();
 const closeCalendar=()=>page.keyboard.press('Escape');
 async function settleScroll(){let previous=-1,stable=0;for(let i=0;i<30&&stable<3;i++){const y=await page.evaluate(()=>scrollY);stable=y===previous?stable+1:0;previous=y;await page.waitForTimeout(80);}assert.ok(stable>=3,'wheel scrolling must settle before saving');}
 async function mouseClick(locator){const r=await locator.boundingBox();assert.ok(r);await page.mouse.move(r.x+r.width/2+2,r.y+r.height/2-4);await page.mouse.down();await new Promise(r=>setTimeout(r,100));await page.mouse.up();}
 try{
  console.log('Browser',browser.version(),'platform',process.platform,'fresh automation profile; default launch keyboard settings; no user settings changed');
  await page.clock.setFixedTime(new Date('2026-12-04T15:00:00Z'));
  if(!phase||phase==='dates'){
  for(const width of [375,768,1400]) {
   await page.setViewportSize({width,height:909});await go('/offers/new');await chooseSchedule();await openStart();
   const value=await page.locator('[name="startsOn"]').inputValue();
   for(const name of ['Próximo mês','Mês anterior']){await mouseClick(button(name));assert.ok(await page.getByRole('dialog',{name:'Início',exact:true}).isVisible());assert.equal(await page.locator('[name="startsOn"]').inputValue(),value);}
   assert.equal(await day('2026-12-03').getAttribute('aria-disabled'),'true');const deniedColor=await day('2026-12-03').evaluate(el=>getComputedStyle(el).color);assert.notEqual(deniedColor,await day('2026-12-04').evaluate(el=>getComputedStyle(el).color));await mouseClick(day('2026-12-03'));assert.equal(await page.locator('[name="startsOn"]').inputValue(),'');assert.ok(await page.getByRole('dialog',{name:'Início',exact:true}).isVisible());await mouseClick(day('2026-12-20'));
   await page.getByText('Data de expiração',{exact:true}).click();await openExpiration();assert.equal(await day('2026-12-19').getAttribute('aria-disabled'),'true');await mouseClick(day('2026-12-19'));assert.equal(await page.locator('[name="expiresOn"]').inputValue(),'');await mouseClick(day('2026-12-21'));
   await openStart();assert.equal(await day('2026-12-22').getAttribute('aria-disabled'),'true');await mouseClick(day('2026-12-22'));assert.equal(await page.locator('[name="startsOn"]').inputValue(),'2026-12-20');await closeCalendar();
   await button('Limpar expiração').click();await openStart();assert.equal(await day('2026-12-22').getAttribute('aria-disabled'),null);await closeCalendar();
  }
  console.log('D1 real pointer down/up on chevrons in integrated form: NOT REPRODUCED at three widths; opening/value preserved');
  console.log('D2 start/expiration bounds, visible disabled days, denied clicks and dependency clearing: PASS');
  await page.clock.setFixedTime(new Date('2026-12-31T15:00:00Z'));await go('/offers/new');await chooseSchedule();await openStart();await mouseClick(button('Próximo mês'));await mouseClick(day('2027-01-02'));await page.getByText('Data de expiração',{exact:true}).click();await openExpiration();assert.equal(await day('2027-01-01').getAttribute('aria-disabled'),'true');await mouseClick(day('2027-01-03'));await openStart();assert.equal(await day('2027-01-04').getAttribute('aria-disabled'),'true');await closeCalendar();
  await page.clock.setFixedTime(new Date('2026-12-04T15:00:00Z'));await go('/offers/10000000-0000-0000-0000-000000000008/edit');assert.ok(await dateField('Início').isDisabled());assert.equal(await page.locator('[name="startsOn"]').inputValue(),'2026-10-01');await openExpiration();assert.equal(await day('2026-10-01').getAttribute('aria-disabled'),null);assert.equal(await day('2026-09-30').getAttribute('aria-disabled'),'true');await closeCalendar();assert.equal(await page.locator('[name="expiresOn"]').inputValue(),'2026-10-13');
  await page.clock.install({time:new Date('2026-12-05T02:59:59Z')});await go('/offers/new');await chooseSchedule();await openStart();assert.equal(await day('2026-12-04').getAttribute('aria-disabled'),null);await page.clock.fastForward(1100);assert.equal(await day('2026-12-04').getAttribute('aria-disabled'),'true');assert.equal(await page.locator('[name="startsOn"]').inputValue(),'');await closeCalendar();
  await page.clock.setFixedTime(new Date('2026-12-04T15:00:00Z'));await go('/offers');
  await page.evaluate(async()=>{const url=(await(await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1];const m=await import(url);Object.assign(m.lab.offers.find(o=>o.id===m.id(5)),{has_expiration:true,expires_on:'2026-12-03',starts_on:'2026-12-01',publication_mode:'scheduled'});window.dispatchEvent(new Event('focus'));});
  await page.waitForFunction(()=>!document.querySelector('main')?.textContent.includes('Atualizando dados'));await button('Editar oferta: Oferta sintética draft 1').click();await page.getByRole('form').waitFor();assert.ok(await dateField('Início').isDisabled());assert.equal(await dateField('Expiração').inputValue(),'03/12/2026');assert.equal(await page.locator('[name="expiresOn"]').inputValue(),'');await button('Limpar expiração').click();assert.ok(await dateField('Início').isEnabled());assert.equal(await dateField('Início').inputValue(),'01/12/2026');assert.equal(await page.locator('[name="startsOn"]').inputValue(),'');
  console.log('D2 December/January, historical dates unchanged, São Paulo midnight refresh: PASS');
  }
  if(!phase||phase==='keyboard'){
  // Normal entry establishes the existing application focus on main; every move below is Tab/Shift+Tab.
  for(const [path,names] of [['/partners',['Editar parceiro: Parceiro Histórico Sintético','Editar parceiro: Parceiro Aurora Sintético','Editar parceiro: Parceiro Livre Sintético']],['/offers',['Editar oferta: Oferta sintética active 2']],['/partners/10000000-0000-0000-0000-000000000003/edit',['Desabilitar parceiro']],['/partners/10000000-0000-0000-0000-000000000004/edit',['Reativar parceiro','Excluir parceiro']],['/offers/10000000-0000-0000-0000-000000000006/edit',['Desabilitar']],['/offers/10000000-0000-0000-0000-000000000009/edit',['Habilitar','Excluir oferta']]]) {
   await go(path);const trace=[];for(const name of names){const target=button(name);await reach(target);trace.push(name);assert.notEqual(await target.evaluate(el=>getComputedStyle(el).boxShadow),'none');await page.keyboard.press('Shift+Tab');await reach(target);}
   console.log('D4 normal entry → Tab/Shift+Tab:',path,trace.join(' → '));if(!path.endsWith('edit')){await page.keyboard.press('Enter');await page.getByRole('form').waitFor();}
  }
  // Existing dialogs: safe cancel, natural Tab, Escape, return; do not apply business transitions.
  for(const [path,name,role] of [['/partners/10000000-0000-0000-0000-000000000003/edit','Desabilitar parceiro','dialog'],['/partners/10000000-0000-0000-0000-000000000004/edit','Reativar parceiro','dialog'],['/partners/10000000-0000-0000-0000-000000000004/edit','Excluir parceiro','alertdialog'],['/offers/10000000-0000-0000-0000-000000000009/edit','Excluir oferta','alertdialog']]) {
   await go(path);const trigger=button(name);await reach(trigger);await page.keyboard.press('Space');const dialog=page.getByRole(role,{name:name+'?',exact:true});await dialog.waitFor();for(let i=0;i<9;i++){await page.keyboard.press('Tab');assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));}await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.ok(await trigger.evaluate(el=>el===document.activeElement));
  }
  for(const [path,label] of [['/partners/new','Nome'],['/partners/10000000-0000-0000-0000-000000000003/edit','Nome'],['/offers/new','Título'],['/offers/10000000-0000-0000-0000-000000000006/edit','Título']]){
   await go(path);await reach(field(label));await page.keyboard.type(' Alteração sintética');const cancel=button('Cancelar');await reach(cancel);await page.keyboard.press('Enter');const dialog=page.getByRole('dialog',{name:'Descartar alterações?',exact:true});await dialog.waitFor();for(let i=0;i<8;i++){await page.keyboard.press('Tab');assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));}await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.ok(await cancel.evaluate(el=>el===document.activeElement));
  }
  console.log('D4 actions/dialog keyboard paths: NOT REPRODUCED; no positive tabindex or alternate shortcuts');
  }
  if(!phase||phase==='save'){
  // Four saves per width: real wheel scroll before pointer save; verify actual document owner and Toast.
  for(const [width,height] of [[375,909],[768,700],[1400,620]]) for(const [path,kind,save] of [['/partners/new','partner','Salvar'],['/partners/10000000-0000-0000-0000-000000000003/edit','partner','Salvar'],['/offers/new','offer','Salvar rascunho'],['/offers/10000000-0000-0000-0000-000000000006/edit','offer','Salvar alterações']]) {
   await page.setViewportSize({width,height});await go(path);
   if(kind==='partner'){await field('Nome').fill('Parceiro scroll fictício');await field('Link').fill('scroll.example.invalid');}else await field('Título').fill('Oferta scroll fictícia');
   const delta=await page.evaluate(()=>Math.min(450,(document.scrollingElement.scrollHeight-innerHeight)*0.65));assert.ok(delta>100,'form must be scrollable');await page.mouse.wheel(0,delta);await settleScroll();
   const before=await page.evaluate(()=>({y:scrollY,owner:document.scrollingElement.tagName}));assert.ok(before.y>100,JSON.stringify({path,width,before}));
   await button(save).click();await page.getByRole('table').waitFor();const toast=page.locator('.cms-mutation-toast');await toast.waitFor();const appearedAt=Date.now();await page.mouse.move(0,0);await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
   assert.equal(await toast.count(),1);assert.equal(await page.evaluate(()=>scrollY),0);const r=await toast.boundingBox();assert.ok(r.y>=0&&r.y+r.height<=height,JSON.stringify({path,width,r,height}));
   await page.waitForTimeout(100);assert.equal(await page.evaluate(()=>scrollY),0);
   if(width===1400&&path.endsWith('006/edit')){await toast.waitFor({state:'hidden',timeout:6500});const duration=Date.now()-appearedAt;assert.ok(duration>=4000&&duration<=6000);console.log('D5 Toast duration observed',duration,'ms; timer not restarted');}
   console.log('D5',width,path,'owner',before.owner,'before',before.y,'after 0; Toast single and visible PASS');
  }
  await go('/partners/new');await field('Nome').fill('Falha fictícia');await field('Link').fill('falha.example.invalid');await page.getByLabel('Resultado sintético').selectOption('rejected');await page.mouse.wheel(0,2200);await settleScroll();await button('Salvar').click();await page.getByRole('alert').filter({hasText:'Alteração rejeitada ou não iniciada'}).first().waitFor();assert.ok(page.url().endsWith('/partners/new'));assert.ok(await page.evaluate(()=>scrollY>0));assert.equal(await page.locator('.cms-mutation-toast').count(),0);
  console.log('D5 rejection preserves form/scroll with no success Toast: PASS');
  await go('/offers');await page.mouse.wheel(0,350);await settleScroll();await button('Página 2').click();await page.getByText('Mostrando 11-16 de 16 ofertas').waitFor();assert.ok(await page.evaluate(()=>scrollY>0));console.log('D5 pagination does not trigger a global scroll reset: PASS');
  }
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('pageerrors=0; external requests=0');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
