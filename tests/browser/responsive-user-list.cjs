/* Existing bundled Playwright; no dependency installation. Loopback only. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.CMS_PLAYWRIGHT_PATH || 'playwright');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === 'http://127.0.0.1:4180' ? route.continue() : route.abort());
  try {
    await page.goto('http://127.0.0.1:4180/tests/browser/user-list-fixture.html');
    await page.getByRole('table').waitFor();
    for (const theme of ['light', 'dark']) {
      if (theme === 'dark') await page.getByRole('button', { name: 'Tema escuro', exact: true }).click();
      for (const width of [375, 600, 601, 768, 1063, 1064, 1400]) {
        await page.setViewportSize({ width, height: 909 });
        const m = await page.evaluate(() => {
          const table = document.querySelector('table');
          const visible = el => getComputedStyle(el).display !== 'none';
          return { scroll: document.documentElement.scrollWidth, tableScroll: table.parentElement.scrollWidth, tableWidth: table.parentElement.clientWidth,
            columns: [...table.querySelectorAll('th')].filter(visible).map(el => el.innerText),
            margin: parseFloat(getComputedStyle(document.querySelector('main')).paddingLeft),
            actions: [...table.querySelectorAll('tbody button')].map(el => { const r = el.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }) };
        });
        assert.equal(m.scroll, width);
        assert.ok(m.tableScroll <= m.tableWidth + 1);
        assert.equal(m.margin, width <= 600 ? 16 : width <= 1063 ? 24 : 48);
        assert.deepEqual(m.columns, width <= 600 ? ['Usuário','Status','Ações'] : width <= 1063 ? ['Usuário','Status','Função','Ações'] : ['E-mail','Nome','Sobrenome','Status','Função','Ações']);
        assert.ok(m.actions.every(Boolean));
        console.log(`${theme} ${width}: PASS`);
      }
    }
    await page.setViewportSize({ width: 375, height: 909 });
    const email = page.locator('.user-email').first();
    await email.focus();
    assert.equal(await email.evaluate(el => getComputedStyle(el).whiteSpace), 'normal');
    await page.keyboard.press('Tab');
    assert.match(await page.locator(':focus').getAttribute('aria-label'), /Editar usuário/);
    await page.keyboard.press('Enter');
    await page.getByText(/Intenção sintética: editar synthetic-user-1/).waitFor();
    await page.getByRole('button', { name: 'Adicionar usuário', exact: true }).click();
    await page.getByText(/Intenção sintética: adicionar usuário/).waitFor();
    await page.getByRole('button', { name: /Inativos/ }).click();
    await page.getByText('Mostrando 1-5 de 11 usuários').waitFor();
    assert.equal(await page.locator('tbody').getByText('Inativo', { exact: true }).count(), 5);
    assert.deepEqual(errors, []);
    console.log('Keyboard, callbacks, projected filter: PASS');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
