/* Uses the already available runtime Playwright, never installs dependencies. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.CMS_PLAYWRIGHT_PATH || 'playwright');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage(); const errors = [], external = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === 'http://127.0.0.1:4180' || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
    external.push(url.href); return route.abort();
  });
  const selectScenario = async index => { await page.getByLabel('Cenário', { exact: true }).selectOption(String(index)); await page.getByRole('form', { name: 'Editar usuário — simulação' }).waitFor(); };
  const reset = async () => { await page.getByRole('button', { name: 'Reiniciar cenário', exact: true }).click(); };
  const confirm = async () => { await page.getByRole('dialog').getByRole('button', { name: 'Confirmar', exact: true }).click(); };
  const first = () => page.getByRole('textbox', { name: 'Nome', exact: true });
  const save = () => page.getByRole('button', { name: 'Salvar', exact: true });
  async function statusGeometry(width) {
    const m = await page.locator('.edit-status-heading').evaluate(el => {
      const line = el.querySelector('.edit-status-line').getBoundingClientRect(), action = el.querySelector('button').getBoundingClientRect();
      return { line: { x: line.x, y: line.y, bottom: line.bottom, right: line.right }, action: { x: action.x, y: action.y, bottom: action.bottom, height: action.height }, padding: getComputedStyle(el.querySelector('button')).paddingLeft };
    });
    const panels = await page.evaluate(() => {
      const status = document.querySelector('.edit-status'), role = document.querySelector('.edit-role'), label = document.querySelector('.edit-role-label');
      const field = document.querySelector('.edit-fields .spectra-input__field').getBoundingClientRect();
      const sr = status.getBoundingClientRect(), rr = role.getBoundingClientRect(), lr = label.getBoundingClientRect();
      return { statusTop: sr.top, inputTop: field.top, padding: getComputedStyle(status).paddingTop, token: getComputedStyle(status).getPropertyValue('--spacing-6').trim(), labelTop: lr.top, roleTop: rr.top, labelBottom: lr.bottom, roleBottom: rr.bottom, legend: role.querySelector('legend').textContent };
    });
    assert.equal(panels.padding, '24px'); assert.equal(panels.token, '24px');
    if (width > 600) assert.ok(Math.abs(panels.statusTop - panels.inputTop) < 1, 'status border aligns to input border');
    assert.ok(panels.labelTop >= panels.roleTop + 24 && panels.labelBottom < panels.roleBottom, 'role label inside border');
    assert.equal(panels.legend, 'Função');
    assert.equal(await page.getByRole('group', { name: 'Função', exact: true }).count(), 1);
    assert.equal(m.action.height, 32); assert.equal(m.padding, '0px');
    if (width <= 600) { assert.ok(m.action.x >= m.line.right); assert.ok(m.action.y < m.line.bottom && m.action.bottom > m.line.y); }
    else { assert.ok(Math.abs(m.action.x - m.line.x) < 1); assert.ok(Math.abs(m.action.y - m.line.bottom - 8) < 1); }
  }
  async function toastGeometry(width) {
    await page.setViewportSize({ width, height: 909 });
    await page.locator('.edit-feedback').waitFor();
    await page.waitForTimeout(60);
    const m = await page.locator('.edit-feedback').evaluate(el => {
      const r = el.getBoundingClientRect(), parent = el.closest('.edit-feedback-surface').getBoundingClientRect();
      const title = el.closest('.edit-feedback-surface').querySelector('h1').getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom, width: r.width, parentY: parent.y, titleY: title.y, titleRight: title.right, scroll: document.documentElement.scrollWidth };
    });
    assert.equal(m.scroll, width); assert.ok(m.x >= 0 && m.right <= width);
    if (width >= 1064) { assert.ok(Math.abs(m.right - (width - 48)) < 1); assert.equal(m.width, 484); }
    if (width <= 600) { assert.ok(Math.abs(m.x - 16) < 1); assert.ok(Math.abs(m.right - (width - 16)) < 1); assert.ok(m.titleY >= m.bottom, 'feedback reserves room above content'); }
  }
  try {
    await page.goto('http://127.0.0.1:4180/tests/browser/user-edit-fixture.html');
    await page.getByRole('form').waitFor();
    for (const theme of ['light', 'dark']) {
      if (theme === 'dark') await page.getByRole('button', { name: 'Tema escuro', exact: true }).click();
      for (const width of [375, 600, 601, 768, 1063, 1064, 1400]) {
        await page.setViewportSize({ width, height: 909 });
        await page.waitForFunction(width => document.querySelector(".edit-grid").firstElementChild.classList.contains(width <= 600 ? "edit-status" : "edit-name-label"), width);
        const m = await page.evaluate(() => {
          const fields = document.querySelector('.edit-fields').getBoundingClientRect(), status = document.querySelector('.edit-status').getBoundingClientRect(), role = document.querySelector('.edit-role').getBoundingClientRect(), actions = document.querySelector('.edit-actions').getBoundingClientRect();
          return { scroll: document.documentElement.scrollWidth, fields: { x: fields.x, y: fields.y, bottom: fields.bottom }, status: { x: status.x, y: status.y, bottom: status.bottom }, role: { y: role.y, bottom: role.bottom }, actions: { y: actions.y }, first: document.querySelector('.edit-grid').firstElementChild.className,
            controls: [...document.querySelectorAll('main input, main button')].map(el => { const r = el.getBoundingClientRect(); return r.width === 0 || (r.left >= 0 && r.right <= innerWidth + 1); }) };
        });
        assert.equal(m.scroll, width, `${theme}/${width} overflow`); assert.ok(m.controls.every(Boolean));
        if (width <= 600) { assert.match(m.first, /edit-status/); assert.ok(m.fields.y >= m.status.bottom); assert.ok(m.role.y >= m.fields.bottom); }
        else { assert.match(m.first, /edit-name-label/); assert.ok(m.status.x > m.fields.x); assert.ok(m.role.y >= m.status.bottom); }
        assert.ok(m.actions.y >= Math.max(m.fields.bottom, m.role.bottom));
        await statusGeometry(width);
        await selectScenario(1); await statusGeometry(width);
        await selectScenario(0);
        console.log(`${theme} ${width}: PASS`);
      }
    }
    await page.setViewportSize({ width: 375, height: 909 });
    const email = page.getByRole('textbox', { name: 'E-mail — somente leitura' });
    assert.equal(await email.getAttribute('readonly'), ''); await email.focus(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.type('changed@example.invalid'); assert.equal(await email.inputValue(), 'joao.pedro.sintetico@example.invalid');
    assert.equal(await save().isDisabled(), true);
    await first().fill('Ana'); assert.equal(await save().isEnabled(), true); assert.equal(await page.getByRole('button', { name: 'Desativar usuário', exact: true }).isDisabled(), true);
    await first().fill('João Pedro'); assert.equal(await save().isDisabled(), true);
    await first().fill('Ana'); await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
    let dialog = page.getByRole('dialog'); await dialog.waitFor();
    for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); assert.equal(await dialog.evaluate(el => el.contains(document.activeElement)), true, 'dialog traps focus'); }
    await page.keyboard.press('Escape'); assert.equal(await page.locator('dialog').isVisible(), false);
    assert.equal(await page.getByRole('button', { name: 'Cancelar', exact: true }).evaluate(el => el === document.activeElement), true, 'focus restored');
    await page.getByRole('radio', { name: 'Administrador', exact: true }).focus(); await page.keyboard.press('Space'); await save().click();
    await page.getByRole('dialog').getByText(/Função anterior: Aluno. Nova função: Administrador/).waitFor();
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar', exact: true }).click(); assert.equal(await first().inputValue(), 'Ana');
    await save().click(); await confirm(); await page.getByRole('table').waitFor(); await page.getByText('Ana da Conceição', { exact: true }).waitFor();
    for (const width of [375, 1400]) await toastGeometry(width);
    await page.setViewportSize({ width: 375, height: 909 });
    console.log('Role/save and dialogs: PASS');
    await selectScenario(0);
    await page.getByRole('button', { name: 'Desativar usuário', exact: true }).click(); await confirm(); await page.getByText('Conta desativada administrativamente.').waitFor();
    await page.getByRole('button', { name: 'Reativar usuário', exact: true }).click(); await confirm(); await page.getByText('Conta ativa.').waitFor();
    for (const width of [375, 1400]) await toastGeometry(width);
    await page.setViewportSize({ width: 375, height: 909 });
    await selectScenario(1);
    for (const width of [375, 768, 1400]) { await page.setViewportSize({ width, height: 909 }); await page.waitForTimeout(60); await statusGeometry(width); }
    await page.setViewportSize({ width: 375, height: 909 });
    await page.getByRole('button', { name: 'Excluir usuário', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Excluir usuário', exact: true }).click(); await page.getByRole('table').waitFor(); assert.equal(await page.locator('tbody button').count(), 0);
    for (const width of [375, 1400]) await toastGeometry(width);
    await page.setViewportSize({ width: 375, height: 909 });
    for (const index of [2, 4, 5, 7]) {
      await selectScenario(index); for (const label of ['Excluir usuário', index === 4 || index === 5 ? 'Desativar usuário' : 'Reativar usuário']) assert.equal(await page.getByRole('button', { name: label, exact: true }).isDisabled(), true);
      if (index === 4 || index === 5) assert.equal(await page.getByRole('radio', { name: 'Aluno', exact: true }).isDisabled(), true);
    }
    console.log('Lifecycle and protections: PASS');
    await selectScenario(0);
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a1XcAAAAASUVORK5CYII=', 'base64');
    const file = page.locator('.edit-photo input[type=file]');
    await file.setInputFiles({ name: 'fictional.png', mimeType: 'image/png', buffer: png }); await page.getByText('fictional.png', { exact: true }).waitFor();
    let photoSrc = await page.getByRole('img', { name: 'Foto sintética do usuário' }).getAttribute('src'); assert.match(photoSrc, /^blob:/);
    await file.setInputFiles({ name: 'invalid.png', mimeType: 'image/png', buffer: Buffer.from('invalid') }); await page.getByRole('alert').waitFor();
    assert.equal(await page.getByRole('img', { name: 'Foto sintética do usuário' }).getAttribute('src'), photoSrc);
    await file.setInputFiles({ name: 'corrupt.png', mimeType: 'image/png', buffer: Buffer.from([137,80,78,71,13,10,26,10,0,0,0,0]) }); await page.getByText(/Não foi possível decodificar/).waitFor();
    assert.equal(await page.getByRole('img', { name: 'Foto sintética do usuário' }).getAttribute('src'), photoSrc);
    await page.getByRole('button', { name: 'Remover foto', exact: true }).click(); await page.locator('.edit-photo').getByText('Sem foto', { exact: true }).waitFor();
    console.log('Photo replace/reject/remove: PASS');
    await reset();
    for (const outcome of ['failed', 'rejected', 'uncertain']) {
      await page.getByLabel('Resultado', { exact: true }).selectOption(outcome); await first().fill('Ana'); await save().click();
      if (outcome === 'uncertain') { await page.getByText(/Resultado incerto. Não repita/).waitFor(); assert.equal(await save().isDisabled(), true); assert.equal(await page.getByRole('button', { name: 'Cancelar', exact: true }).isDisabled(), true); }
      else { await page.getByText(outcome === 'failed' ? /Falha recuperável/ : /Simulação rejeitada/).waitFor(); assert.equal(await save().isEnabled(), true); assert.equal(await first().inputValue(), 'Ana'); }
      await reset();
    }
    await page.getByLabel('Resultado', { exact: true }).selectOption('confirmed'); await page.getByLabel('Manter processamento').check(); await first().fill('Ana'); await save().click(); await page.getByText(/Processando: Salvar alterações/).waitFor(); assert.equal(await save().isDisabled(), true);
    await page.getByRole('button', { name: 'Concluir processamento', exact: true }).click(); await page.getByRole('table').waitFor();
    await reset(); await first().fill('Descartar'); await page.getByRole('button', { name: 'Cancelar', exact: true }).click(); await page.getByRole('dialog').getByRole('button', { name: 'Descartar e voltar' }).click(); await page.getByRole('table').waitFor(); await page.getByText('João Pedro da Conceição', { exact: true }).waitFor();
    await reset(); await page.getByRole('button', { name: 'Cancelar', exact: true }).click(); await page.getByRole('table').waitFor();
    await reset();
    if (process.env.CMS_SCREENSHOT_DIR) {
      await page.locator('aside').evaluate(el => { el.hidden = true; });
      for (const width of [375, 768, 1400]) { await page.setViewportSize({ width, height: 909 }); await page.waitForFunction(width => document.querySelector('.edit-grid').firstElementChild.classList.contains(width <= 600 ? 'edit-status' : 'edit-name-label'), width); await page.evaluate(() => { window.scrollTo(0, 0); return document.fonts.ready; }); await page.waitForTimeout(150); await page.screenshot({ path: `${process.env.CMS_SCREENSHOT_DIR}/user-edit-${width}.png`, fullPage: true }); }
    }
    assert.deepEqual(errors, []); assert.deepEqual(external, []);
    console.log('Read-only email, dialogs/focus, role, lifecycle, protections, photo, outcomes, returns: PASS');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
