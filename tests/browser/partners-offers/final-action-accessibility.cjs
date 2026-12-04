const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require(process.env.CMS_PLAYWRIGHT_PATH||'playwright');
const origin='http://127.0.0.1:4181';
const scenarios=[
 {name:'disable-partner',section:'partners',edit:'Editar parceiro: Parceiro Aurora Sintético',action:'Desabilitar parceiro',dialog:'Desabilitar parceiro?',next:'Reativar parceiro',unavailable:'Excluir parceiro',key:'Enter'},
 {name:'reactivate-partner',section:'partners',edit:'Editar parceiro: Parceiro Livre Sintético',action:'Reativar parceiro',dialog:'Reativar parceiro?',next:'Desabilitar parceiro',key:'Space'},
 {name:'disable-offer',section:'offers',edit:'Editar oferta: Oferta sintética active 2',action:'Desabilitar',next:'Habilitar',unavailable:'Excluir oferta',key:'Space'},
 {name:'reactivate-offer',section:'offers',edit:'Editar oferta: Oferta sintética inactive 5',action:'Habilitar',next:'Desabilitar',key:'Enter'},
 {name:'delete-partner',section:'partners',edit:'Editar parceiro: Parceiro Livre Sintético',action:'Excluir parceiro',dialog:'Excluir parceiro?',role:'alertdialog',deletion:true,key:'Space'},
 {name:'delete-offer',section:'offers',edit:'Editar oferta: Oferta sintética inactive 5',action:'Excluir oferta',dialog:'Excluir oferta?',role:'alertdialog',deletion:true,key:'Enter'},
];
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});const reports=[],errors=[],external=[];
 try{
  for(const width of [1400,375])for(const scenario of scenarios){
   const context=await browser.newContext({viewport:{width,height:909}});const page=await context.newPage();page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin===origin||['data:','blob:'].includes(u.protocol))return r.continue();external.push(u.href);return r.abort();});
   const trace=[];const button=name=>page.getByRole('button',{name,exact:true});
   const readFocus=()=>page.evaluate(()=>{const el=document.activeElement;return el?.getAttribute('aria-label')||el?.getAttribute('name')||el?.textContent?.trim().slice(0,85)||el?.tagName;});
   async function reach(target,key='Tab'){
    await target.waitFor();await page.waitForFunction(el=>!el.matches(':disabled'),await target.elementHandle());
    for(let i=0;i<120;i++){
     if(await target.evaluate(el=>el===document.activeElement))return;
     await page.keyboard.press(key);trace.push({key,focus:await readFocus()});
    }
    throw Error('Not reached naturally: '+await target.textContent());
   }
   const audit=target=>target.evaluate(el=>({tag:el.tagName,type:el.getAttribute('type'),role:el.getAttribute('role'),disabledProperty:el.disabled,effectiveDisabled:el.matches(':disabled'),ariaDisabled:el.getAttribute('aria-disabled'),tabindexAttribute:el.getAttribute('tabindex'),tabIndexProperty:el.tabIndex,inertAncestor:!!el.closest('[inert]'),hiddenAncestor:!!el.closest('[hidden]'),fieldsetDisabled:el.closest('fieldset')?.disabled??null,classes:el.className}));
   const response=await page.goto(origin+'/'+scenario.section);assert.equal(response.status(),200);await page.getByRole('table').waitFor();
   const edit=button(scenario.edit);await reach(edit);const editDom=await audit(edit);await page.keyboard.press('Enter');await page.getByRole('form').waitFor();
   const action=button(scenario.action);await reach(action);const actionDom=await audit(action);
   for(const dom of [editDom,actionDom]){assert.equal(dom.tag,'BUTTON');assert.equal(dom.type,'button');assert.equal(dom.effectiveDisabled,false);assert.equal(dom.inertAncestor,false);assert.equal(dom.hiddenAncestor,false);assert.equal(dom.tabIndexProperty,0);assert.equal(dom.tabindexAttribute,null);assert.equal(dom.ariaDisabled,null);}
   const focused=await action.evaluate(el=>({visible:el.matches(':focus-visible'),shadow:getComputedStyle(el).boxShadow,rect:el.getBoundingClientRect().toJSON()}));assert.equal(focused.visible,true);assert.notEqual(focused.shadow,'none');assert.ok(focused.rect.y>=0&&focused.rect.bottom<=909);
   await page.keyboard.press('Shift+Tab');trace.push({key:'Shift+Tab',focus:await readFocus()});await reach(action);
   let unavailable;
   if(scenario.unavailable){const denied=button(scenario.unavailable);unavailable=await audit(denied);assert.equal(unavailable.effectiveDisabled,true);for(let i=0;i<9;i++){await page.keyboard.press('Tab');assert.equal(await denied.evaluate(el=>el===document.activeElement),false);}await reach(action);}
   if(scenario.dialog){
    await page.keyboard.press(scenario.key);const dialog=page.getByRole(scenario.role||'dialog',{name:scenario.dialog,exact:true});await dialog.waitFor();assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));
    for(let i=0;i<8;i++){await page.keyboard.press(i<4?'Tab':'Shift+Tab');assert.ok(await dialog.evaluate(el=>el.contains(document.activeElement)));}
    await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});assert.ok(await action.evaluate(el=>el===document.activeElement));
    await page.keyboard.press(scenario.key);await dialog.waitFor();const confirm=dialog.getByRole('button',{name:scenario.deletion?'Confirmar exclusão':'Confirmar',exact:true});await reach(confirm);await page.keyboard.press(scenario.key);
    if(scenario.deletion){await page.getByRole('table').waitFor();assert.equal(await button(scenario.edit).count(),0);}else{await button(scenario.next).waitFor();await reach(button(scenario.next));assert.ok(await button(scenario.next).isEnabled());}
   }else{
    await page.keyboard.press(scenario.key);await page.getByRole('table').waitFor();await reach(button(scenario.edit));await page.keyboard.press('Enter');await page.getByRole('form').waitFor();await reach(button(scenario.next));assert.ok(await button(scenario.next).isEnabled());
   }
   reports.push({width,scenario:scenario.name,editDom,actionDom,unavailable,focused,trace});console.log(width,scenario.name,'list → keyboard edit → eligible action → keyboard operation PASS');
   await context.close();
  }
  // Local dirty guard is intentional: distinguish it from a missing tab stop.
  const page=await browser.newPage();await page.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());await page.goto(origin+'/partners');await page.getByRole('table').waitFor();const edit=page.getByRole('button',{name:'Editar parceiro: Parceiro Aurora Sintético',exact:true});
  for(let i=0;i<120&&!await edit.evaluate(el=>el===document.activeElement);i++)await page.keyboard.press('Tab');assert.ok(await edit.evaluate(el=>el===document.activeElement));await page.keyboard.press('Enter');await page.getByRole('form').waitFor();const name=page.getByRole('textbox',{name:'Nome',exact:true});for(let i=0;i<120&&!await name.evaluate(el=>el===document.activeElement);i++)await page.keyboard.press('Tab');await page.keyboard.type(' alterado');const action=page.getByRole('button',{name:'Desabilitar parceiro',exact:true});assert.ok(await action.isDisabled());await page.getByText('Salve ou descarte as alterações antes de mudar a disponibilidade.').waitFor();console.log('Intentional dirty Partner guard preserved PASS');await page.close();
  assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
  fs.writeFileSync('/tmp/cms-final-action-accessibility.json',JSON.stringify({browser:browser.version(),platform:process.platform,reports,errors,external},null,2));console.log('12/12 targeted paths; pageerrors=0; external requests=0; traces: /tmp/cms-final-action-accessibility.json');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
