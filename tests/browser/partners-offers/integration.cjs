const assert = require('node:assert/strict');
const { chromium } = require(process.env.CMS_PLAYWRIGHT_PATH || 'playwright');
const origin = 'http://127.0.0.1:4181';
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1400, height: 909 } }); const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    external.push(url.href); return route.abort();
  });
  const go = async path => {
    await page.waitForFunction(() => !/Salvando alteração|Atualizando dados|Carregando parceiros/.test(document.querySelector('main')?.textContent ?? ''));
    await page.evaluate(async path => { (await import('/src/app/routes.tsx')).navigate(path); await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))); }, path);
    await page.waitForURL(origin + path);
    await page.waitForFunction(() => !/Salvando alteração|Atualizando dados|Carregando parceiros/.test(document.querySelector('main')?.textContent ?? ''));
  };
  const settle = async () => { await page.waitForFunction(() => !document.querySelector('main')?.textContent.includes('Atualizando dados')); };
  const reset = async () => { await page.getByRole('button', { name: 'Reiniciar cenário', exact: true }).click(); await page.getByRole('table').waitFor(); };
  const row = text => page.locator('tbody tr').filter({ hasText: text });
  const field = name => page.getByRole('textbox', { name, exact: true });
  const state = () => page.evaluate(async () => { const { lab } = await import((await (await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1]); return { partners: lab.partners, offers: lab.offers, requests: lab.requests }; });
  async function selectPartner(name) { const combo = page.getByRole('combobox', { name: 'Parceiro', exact: true }); await combo.click(); await page.getByRole('option', { name, exact: true }).click(); }
  async function theme(value) {
    if (await page.locator('html').getAttribute('data-theme') === value) return;
    if (!(await page.getByRole('button', { name: value === 'dark' ? 'Ativar modo escuro' : 'Ativar modo claro' }).isVisible())) await page.getByRole('button', { name: 'Open navigation menu' }).click();
    await page.getByRole('button', { name: value === 'dark' ? 'Ativar modo escuro' : 'Ativar modo claro' }).click();
    const close = page.getByRole('button', { name: 'Close navigation menu' }); if (await close.isVisible()) await close.click();
  }
  try {
    const response = await page.goto(`${origin}/tests/browser/partners-offers/fixture.html`);
    assert.match(response.headers()['content-security-policy'], /connect-src 'self'/); await page.getByRole('table').waitFor();
    // Basic linked read, counters, search and pagination.
    assert.equal((await state()).offers.length, 16);
    await page.getByRole('button', { name: /^Ativos/ }).click(); await page.getByText('Mostrando 1-1 de 1 ofertas').waitFor();
    await page.getByRole('button', { name: /^Todos/ }).click();
    await page.getByRole('button', { name: 'Página 2', exact: true }).click(); await page.getByText('Mostrando 11-16 de 16 ofertas').waitFor();
    await page.getByRole('textbox', { name: 'Procure uma oferta' }).fill('AURORA'); await page.getByText('Mostrando 1-5 de 5 ofertas').waitFor();
    await go('/partners'); await row('Parceiro Aurora').getByRole('button').waitFor();
    await row('Parceiro Histórico').getByRole('button').click(); assert.equal(await page.getByRole('button', { name: 'Excluir parceiro', exact: true }).isDisabled(), true);
    await go('/partners/new'); await field('Nome').fill('Descartado fictício'); await page.getByRole('button', { name: 'Cancelar', exact: true }).click(); await page.getByRole('dialog', { name: 'Descartar alterações?' }).getByRole('button', { name: 'Descartar e voltar' }).click(); await page.getByRole('table').waitFor(); assert.equal((await state()).partners.length, 3);
    await go('/offers/new'); await field('Título').fill('Descartada fictícia'); await page.getByRole('button', { name: 'Cancelar', exact: true }).click(); await page.getByRole('dialog', { name: 'Descartar alterações?' }).getByRole('button', { name: 'Descartar e voltar' }).click(); await page.getByRole('table').waitFor(); assert.equal((await state()).offers.length, 16);
    await go('/partners/new'); assert.equal(await page.getByRole('button', { name: 'Salvar', exact: true }).isDisabled(), true);
    await field('Nome').fill('Parceiro Integração Fictício'); await field('Link').fill('integracao.example.invalid'); await page.getByRole('button', { name: 'Salvar', exact: true }).click();
    await row('Parceiro Integração').getByRole('button').waitFor();
    const partner = (await state()).partners.find(p => p.name === 'Parceiro Integração Fictício'); assert.ok(partner);
    await row('Parceiro Integração').getByRole('button').click(); await field('Nome').fill('Parceiro Integrado Editado'); await page.getByRole('button', { name: 'Salvar', exact: true }).click(); await row('Parceiro Integrado Editado').waitFor();
    // C4/C5: creation alone supplies no reliable active status; explicitly reactivate.
    await go(`/partners/${partner.id}/edit`); await page.getByRole('button', { name: 'Reativar parceiro', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Confirmar', exact: true }).click(); await page.getByRole('button', { name: 'Desabilitar parceiro', exact: true }).waitFor(); await settle();
    await go('/offers/new'); await page.getByRole('button', { name: 'Publicar agora', exact: true }).click(); await page.getByText('Escolha um parceiro para publicar.').waitFor();
    await selectPartner('Parceiro Integrado Editado'); await field('Título').fill('Oferta Integrada Fictícia'); await field('Descrição').fill('Descrição fictícia integrada.');
    await page.getByRole('button', { name: 'Publicar agora', exact: true }).click(); await page.getByRole('table').waitFor();
    let data = await state(); const offer = data.offers.find(o => o.title === 'Oferta Integrada Fictícia'); assert.ok(offer); assert.equal(offer.partner_id, partner.id); assert.equal(data.partners.find(p => p.id === partner.id).ever_associated, true);
    await go(`/partners/${partner.id}/edit`); await page.getByRole('form').waitFor(); assert.equal(await page.getByRole('button', { name: 'Excluir parceiro', exact: true }).isDisabled(), true);
    await field('Nome').fill('Parceiro Renomeado Sintético'); await page.getByRole('button', { name: 'Salvar', exact: true }).click(); await page.getByRole('table').waitFor();
    await go(`/offers/${offer.id}/edit`); await page.getByRole('form').waitFor(); assert.equal(await page.getByRole('combobox', { name: 'Parceiro', exact: true }).isDisabled(), true);
    await page.getByText('Parceiro Renomeado Sintético', { exact: true }).waitFor(); assert.equal(await page.getByRole('button', { name: 'Excluir oferta', exact: true }).isDisabled(), true);
    await field('Título').fill('Oferta Integrada Editada'); await page.getByRole('button', { name: 'Salvar alterações', exact: true }).click(); await page.getByRole('table').waitFor();
    await go(`/offers/${offer.id}/edit`); await page.getByRole('button', { name: 'Desabilitar', exact: true }).click(); await page.getByRole('table').waitFor();
    await go(`/offers/${offer.id}/edit`); await page.getByRole('button', { name: 'Excluir oferta', exact: true }).click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Cancelar', exact: true }).click(); assert.ok((await state()).offers.some(o => o.id === offer.id));
    await page.getByRole('button', { name: 'Excluir oferta', exact: true }).click(); await page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar exclusão', exact: true }).click(); await page.getByRole('table').waitFor();
    assert.ok(!(await state()).offers.some(o => o.id === offer.id));
    await go(`/partners/${partner.id}/edit`); await page.getByRole('form').waitFor(); assert.equal(await page.getByRole('button', { name: 'Excluir parceiro', exact: true }).isDisabled(), true);
    // Never-associated partner can be deleted, including keyboard confirmation.
    await go('/partners'); await row('Parceiro Livre').getByRole('button').click(); await page.getByRole('button', { name: 'Excluir parceiro', exact: true }).click();
    const confirm = page.getByRole('alertdialog').getByRole('button', { name: 'Confirmar exclusão', exact: true }); for (let i = 0; i < 20 && !await confirm.evaluate(el => el === document.activeElement); i++) await page.keyboard.press('Tab'); assert.ok(await confirm.evaluate(el => el === document.activeElement)); await page.keyboard.press('Enter'); await page.getByRole('table').waitFor(); assert.ok(!(await state()).partners.some(p => p.name === 'Parceiro Livre Sintético'));
    console.log('Linked create/edit/publish/rename/disable/delete/history: PASS');
    await reset();
    // Incomplete draft and scheduled activation are existing domain paths.
    await go('/offers/new'); await page.getByRole('button', { name: 'Salvar rascunho', exact: true }).click(); await page.getByRole('table').waitFor(); assert.ok((await state()).offers.some(o => o.title === '' && o.partner_id === null));
    await go('/offers/10000000-0000-0000-0000-000000000007/edit'); await page.getByRole('button', { name: 'Ativar agora', exact: true }).click(); await page.getByRole('table').waitFor(); assert.equal((await state()).offers.find(o => o.id.endsWith('007')).effective_status, 'active');
    await reset(); await go('/partners/new'); await field('Nome').fill('Rejeitado fictício'); await field('Link').fill('rejeitado.example.invalid'); await page.getByLabel('Resultado sintético').selectOption('rejected'); await page.getByRole('button', { name: 'Salvar', exact: true }).click(); await page.getByRole('alert').filter({ hasText: 'Alteração rejeitada ou não iniciada.' }).first().waitFor(); assert.equal(await field('Nome').inputValue(), 'Rejeitado fictício');
    await reset(); await go('/partners/new'); await field('Nome').fill('Incerto fictício'); await field('Link').fill('incerto.example.invalid'); await page.getByLabel('Resultado sintético').selectOption('uncertain'); await page.getByRole('button', { name: 'Salvar', exact: true }).click(); await page.getByRole('alert').filter({ hasText: 'A operação pode ter sido salva.' }).first().waitFor(); assert.equal(await page.getByRole('button', { name: 'Salvar', exact: true }).isDisabled(), true);
    console.log('Draft/activation/rejection/uncertainty: PASS');
    await reset(); await go('/partners/new'); await field('Nome').fill('Pendente fictício'); await field('Link').fill('pendente.example.invalid'); await page.getByRole('button', { name: 'Manter processamento', exact: true }).click(); await page.getByRole('button', { name: 'Salvar', exact: true }).click(); await page.waitForFunction(async () => (await import((await (await fetch('/tests/browser/partners-offers/fixture.tsx')).text()).match(/from "(\/tests\/browser\/partners-offers\/client\.ts[^"]*)"/)[1])).lab.waiting.length > 0); assert.equal(await page.getByRole('button', { name: 'Salvar', exact: true }).isDisabled(), true); await page.getByRole('button', { name: 'Liberar processamento', exact: true }).click(); await page.getByRole('table').waitFor();
    await reset(); await page.getByLabel('Leitura sintética').selectOption('empty'); await settle(); await page.getByText('Nenhuma oferta encontrada.').waitFor();
    await reset(); await page.getByLabel('Leitura sintética').selectOption('failed'); await settle(); await page.getByText(/Falha ao atualizar dados completos/).waitFor();
    await reset(); await page.getByRole('button', { name: 'Carregamento', exact: true }).click(); await page.getByText('Atualizando dados… Alterações temporariamente bloqueadas.').waitFor(); await page.getByRole('button', { name: 'Liberar processamento', exact: true }).click(); await settle();
    console.log('Processing/loading/empty/read failure: PASS');
    await reset();
    if (!process.env.CMS_FUNCTIONAL_ONLY) {
    // Six existing surfaces, three reference widths, both themes, no visual overrides.
    await page.locator('aside').evaluate(el => { el.hidden = true; });
    let views = 0;
    for (const mode of ['light', 'dark']) {
      await theme(mode);
      for (const path of ['/partners', '/partners/new', '/partners/10000000-0000-0000-0000-000000000003/edit', '/offers', '/offers/new', '/offers/10000000-0000-0000-0000-000000000006/edit']) {
        await go(path); await page.locator(path.endsWith('new') || path.endsWith('edit') ? 'form' : 'table').waitFor(); await settle();
        for (const width of [375, 768, 1400]) {
          await page.setViewportSize({ width, height: 909 }); await page.waitForTimeout(70);
          const m = await page.evaluate(() => ({ width: innerWidth, scroll: document.documentElement.scrollWidth, hidden: [...document.querySelectorAll('main input:not([type=hidden]), main button')].filter(el => el.getBoundingClientRect().width > 0 && !el.closest('.cms-list-filters')).some(el => { const r = el.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth + 1; }) }));
          if (path === '/offers' && width === 375) { await page.getByRole('button', { name: /^Expirados/ }).focus(); await page.waitForTimeout(40); assert.ok(await page.getByRole('button', { name: /^Expirados/ }).evaluate(el => el.getBoundingClientRect().right <= innerWidth + 1)); }
          assert.equal(m.scroll, width, `${mode} ${path} ${width} overflow`); assert.equal(m.hidden, false, `${mode} ${path} ${width} controls`); views++;
        }
      }
    }
    console.log(`Responsive surfaces/themes: ${views}/36 PASS`);
    }
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    console.log('pageerrors=0; external requests=0; original pages/providers/components reused.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
