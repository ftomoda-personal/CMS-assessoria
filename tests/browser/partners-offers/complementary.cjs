const assert = require('node:assert/strict');
const { chromium } = require(process.env.CMS_PLAYWRIGHT_PATH || 'playwright');
const origin='http://127.0.0.1:4181';
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 const page=await browser.newPage({viewport:{width:1400,height:909}});page.setDefaultTimeout(8000);
 const errors=[],external=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin||['data:','blob:'].includes(u.protocol))return r.continue();external.push(u.href);return r.abort();});
 const button=name=>page.getByRole('button',{name,exact:true});
 const go=async path=>{await page.goto(origin+path);await page.getByRole('form').waitFor();};
 // Only keyboard events move focus; evaluation observes it without changing it.
 async function reach(target,key='Tab') {await target.waitFor();await page.waitForFunction(el=>!el.disabled,await target.elementHandle());for(let i=0;i<100;i++){if(await target.evaluate(el=>el===document.activeElement))return;await page.keyboard.press(key);}throw Error('Not naturally reachable: '+await target.textContent());}
 async function escapeDialog(trigger) {
  const dialog=page.locator('dialog[open]');await dialog.waitFor();assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));
  for(let i=0;i<12;i++){await page.keyboard.press('Tab');assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));}
  await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.ok(await trigger.evaluate(el=>el===document.activeElement));
 }
 try {
  await go('/offers/new');await page.clock.install({time:new Date('2026-12-04T15:00:00Z')});await page.clock.pauseAt(new Date('2026-12-04T15:00:01Z'));
  await page.evaluate(async()=>{
   const React=(await import('/node_modules/.vite/deps/react.js')).default;const {createRoot}=(await import('/node_modules/.vite/deps/react-dom_client.js')).default;
   const {SuccessToast}=await import('/src/features/partners/presentation/SuccessToast.tsx');
   const el=document.createElement('div');el.id='toast-probe';document.body.append(el);const root=createRoot(el);
   window.toastProbe={root,React,SuccessToast,render(n){root.render(React.createElement(SuccessToast,{notification:n,title:'Sucesso '+n,onDismiss:()=>root.render(null)}));}};
   window.toastProbe.render(1);
  });
  const toast=page.locator('#toast-probe .spectra-toast');await toast.waitFor();
  await page.clock.fastForward(4999);assert.ok(await toast.isVisible());await page.clock.fastForward(1);await toast.waitFor({state:'hidden'});
  const render=async n=>{await page.evaluate(n=>window.toastProbe.render(n),n);await toast.waitFor();};
  await render(2);await page.clock.fastForward(4000);await render(3);await page.clock.fastForward(1000);assert.ok(await toast.isVisible());
  await toast.hover();await page.clock.fastForward(6000);assert.ok(await toast.isVisible());await page.mouse.move(0,0);await page.clock.fastForward(3500);assert.ok(await toast.isVisible());await page.clock.fastForward(500);await toast.waitFor({state:'hidden'});
  await render(4);const close=toast.getByRole('button');await reach(close);await page.clock.fastForward(6000);assert.ok(await toast.isVisible());await page.keyboard.press('Tab');await page.clock.fastForward(5000);await toast.waitFor({state:'hidden'});
  await render(5);await reach(toast.getByRole('button'));await page.keyboard.press('Enter');await toast.waitFor({state:'hidden'});await render(6);await page.clock.fastForward(4000);assert.ok(await toast.isVisible());
  await page.evaluate(()=>window.toastProbe.root.unmount());await page.clock.fastForward(6000);assert.equal(await toast.count(),0);
  console.log('C1 auto/manual, replacement, hover/focus pause, unmount: PASS');await page.clock.resume();
  for(const width of [375,768,1400]) for(const theme of ['light','dark']) {
   await page.setViewportSize({width,height:909});await go('/partners/10000000-0000-0000-0000-000000000004/edit');
   if(theme==='dark') {const toggle=button('Ativar modo escuro');if(await toggle.count())await toggle.click();}
   const reactivate=button('Reativar parceiro');await reach(reactivate);const rect=await reactivate.boundingBox(),panel=await page.locator('.partner-form-panel').boundingBox();assert.ok(rect.width<panel.width-32);
   const outline=await reactivate.evaluate(el=>getComputedStyle(el).boxShadow);assert.notEqual(outline,'none');
   await page.keyboard.press('Space');await escapeDialog(reactivate);
   await reach(button('Excluir parceiro'));await page.keyboard.press('Enter');await escapeDialog(button('Excluir parceiro'));
   await reach(reactivate,'Shift+Tab');await page.keyboard.press('Enter');await reach(page.getByRole('dialog').getByRole('button',{name:'Confirmar',exact:true}));await page.keyboard.press('Enter');await button('Desabilitar parceiro').waitFor();
   await reach(button('Revisar parceiros'));await page.keyboard.press('Enter');await page.getByRole('table').waitFor();
   const row=page.getByRole('row').filter({hasText:'Parceiro Livre Sintético'});assert.equal(await row.getByText('Ativo',{exact:true}).count(),1);
   await reach(button('Editar parceiro: Parceiro Livre Sintético'));await page.keyboard.press('Enter');await page.getByRole('form').waitFor();
   assert.equal(await page.getByText('Ativo',{exact:true}).count(),1);
   await reach(button('Desabilitar parceiro'));await page.keyboard.press('Space');await escapeDialog(button('Desabilitar parceiro'));
   await go('/offers/10000000-0000-0000-0000-000000000006/edit');assert.ok(await button('Excluir oferta').isDisabled());await reach(button('Desabilitar'));await page.keyboard.press('Enter');await page.getByRole('table').waitFor();
   await page.getByRole('button',{name:'Editar oferta: Oferta sintética active 2',exact:true}).waitFor();
   const edit=button('Editar oferta: Oferta sintética active 2');await reach(edit);await page.keyboard.press('Enter');await page.getByRole('form').waitFor();
   await reach(button('Habilitar'));await reach(button('Excluir oferta'));await page.keyboard.press('Space');await escapeDialog(button('Excluir oferta'));
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }
  console.log('C3/C5/C6 lifecycle, delete, natural Tab/Shift+Tab, Enter/Space, focus, trap/Escape: six width/theme combinations PASS');
  for(const [path,label] of [['/partners/new','Nome'],['/partners/10000000-0000-0000-0000-000000000003/edit','Nome'],['/offers/new','Título'],['/offers/10000000-0000-0000-0000-000000000006/edit','Título']]) {
   await go(path);const field=page.getByRole('textbox',{name:label,exact:true});await reach(field);await page.keyboard.type(' Alteração fictícia');
   const cancel=button('Cancelar');await reach(cancel);await page.keyboard.press('Space');await escapeDialog(cancel);
   await reach(cancel);await page.keyboard.press('Enter');const discard=page.getByRole('dialog').getByRole('button',{name:'Descartar e voltar'});await reach(discard);await page.keyboard.press('Space');await page.getByRole('table').waitFor();
  }
  console.log('C6 four discard dialogs by natural keyboard: PASS');
  await go('/offers/new');const select=page.getByRole('combobox',{name:'Parceiro',exact:true});await reach(select);await page.keyboard.press('Enter');
  assert.equal(await page.getByRole('option',{name:/Livre|Histórico/}).count(),0);await page.getByRole('option',{name:'Parceiro Aurora Sintético',exact:true}).click();
  await page.getByRole('textbox',{name:'Título',exact:true}).fill('Tentativa com parceiro inativo');await page.getByRole('textbox',{name:'Descrição',exact:true}).fill('Dados fictícios');
  await page.evaluate(async()=>{const m=await import((await (await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1]);await m.setPartnerEnabled('10000000-0000-0000-0000-000000000003',false);});
  await page.getByRole('alert').filter({hasText:'Parceiro desabilitado'}).waitFor();assert.ok(await button('Publicar agora').isDisabled());assert.equal(await page.locator('.cms-mutation-toast').count(),0);
  await reach(button('Salvar rascunho'));await page.keyboard.press('Enter');
  await page.getByRole('alert').filter({hasText:'Escolha um parceiro ativo para associar'}).waitFor();assert.equal(await page.locator('.cms-mutation-toast').count(),0);
  console.log('C4 UI excludes inactive seed; stale selection rejected by UI/coordinator without success: PASS');
  for(const [path,action] of [['/partners/10000000-0000-0000-0000-000000000004/edit','Excluir parceiro'],['/offers/10000000-0000-0000-0000-000000000005/edit','Excluir oferta']]) {
   await go(path);await reach(button(action));await page.keyboard.press('Enter');await reach(page.getByRole('alertdialog').getByRole('button',{name:'Confirmar exclusão',exact:true}));await page.keyboard.press('Space');await page.getByRole('table').waitFor();
  }
  console.log('C6 confirmed Partner/Offer deletion with natural keyboard: PASS');
  await go('/offers/10000000-0000-0000-0000-000000000009/edit');await reach(button('Habilitar'));await page.keyboard.press('Space');await page.getByRole('table').waitFor();
  await reach(button('Editar oferta: Oferta sintética inactive 5'));await page.keyboard.press('Enter');await page.getByRole('form').waitFor();await reach(button('Desabilitar'));assert.ok(await button('Desabilitar').isEnabled());
  console.log('C6 Offer reactivation by Space: PASS');
  for(const outcome of ['rejected','uncertain']) {
   await go('/offers/10000000-0000-0000-0000-000000000006/edit');await page.getByLabel('Resultado sintético').selectOption(outcome);await page.getByRole('textbox',{name:'Título',exact:true}).fill('Feedback crítico sintético');await reach(button('Salvar alterações'));await page.keyboard.press('Enter');
   const alert=page.getByRole('alert').filter({hasText:outcome==='uncertain'?'A operação pode ter sido salva':'Alteração rejeitada ou não iniciada'}).first();await alert.waitFor();await page.clock.fastForward(6000);assert.ok(await alert.isVisible());assert.equal(await page.locator('.cms-mutation-toast').count(),0);
  }
  console.log('C1 rejected/uncertain feedback remains persistent beyond five seconds: PASS');
  // Installed shared component: verify chevrons rather than override its handlers.
  await page.clock.setFixedTime(new Date('2026-12-04T15:00:00Z'));
  for(const width of [375,768,1400]) for(const theme of ['light','dark']) {
   await page.setViewportSize({width,height:909});await go('/offers/new');
   const toggle=button(theme==='dark'?'Ativar modo escuro':'Ativar modo claro');if(await toggle.count())await toggle.click();
   const radio=page.getByRole('radio',{name:'Agendar publicação',exact:false});await reach(page.getByRole('radio',{name:'Publicar agora',exact:false}));await page.keyboard.press('ArrowDown');assert.ok(await radio.isChecked());
   const trigger=button('Início');await reach(trigger);await page.keyboard.press('Enter');const month=page.locator('.spectra-date-picker__month').first();
   assert.match(await month.textContent(),/dezembro de 2026/);
   await button('Próximo mês').click();assert.match(await month.textContent(),/janeiro de 2027/);
   await button('Mês anterior').click();assert.match(await month.textContent(),/dezembro de 2026/);
   await button('Mês anterior').click();assert.match(await month.textContent(),/novembro de 2026/);
   await page.keyboard.press('Escape');await reach(trigger);await page.keyboard.press('Enter');await page.keyboard.press('PageDown');assert.match(await month.textContent(),/janeiro de 2027/);await page.keyboard.press('Enter');
   await page.getByRole('dialog',{name:'Início',exact:true}).waitFor({state:'hidden'});assert.ok(await trigger.evaluate(el=>el===document.activeElement));assert.match(await trigger.textContent(),/04\/01\/2027/);
   await reach(button('Limpar início'));await page.keyboard.press('Space');assert.equal(await page.locator('input[name="startsOn"]').inputValue(),'');
   assert.equal(await page.getByRole('textbox',{name:'Início',exact:true}).count(),0);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  }
  console.log('C2 chevrons December/January, reverse, PageDown, selection/clear/BR format/focus: six combinations PASS; manual entry blocked by shared API');
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);console.log('pageerrors=0; external requests=0');
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
