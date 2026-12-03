/* Focused notification geometry only; uses the existing bundled Playwright. */
const assert = require('node:assert/strict');
const { chromium } = require(process.env.CMS_PLAYWRIGHT_PATH || 'playwright');
(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage(); const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    return u.origin === 'http://127.0.0.1:4180' || ['data:', 'blob:'].includes(u.protocol) ? route.continue() : route.abort();
  });
  async function geometry(kind, theme, width) {
    await page.setViewportSize({ width, height: 909 });
    const toast = page.locator('.edit-feedback'); await toast.waitFor();
    await page.evaluate(() => { window.scrollTo(0, 0); return document.fonts.ready; });
    await page.waitForFunction(width => getComputedStyle(document.querySelector('.edit-feedback')).position === 'absolute' &&
      (width > 600 || document.querySelector('.edit-feedback-surface').getBoundingClientRect().height > 0), width);
    const m = await toast.evaluate(el => {
      const r = el.getBoundingClientRect(), product = document.querySelector('.edit-return-surface').getBoundingClientRect();
      return { x: r.x, y: r.y - product.y, right: r.right, bottom: r.bottom, width: r.width, scroll: document.documentElement.scrollWidth, token: getComputedStyle(el).getPropertyValue('--spacing-6').trim() };
    });
    const gutter = width <= 600 ? 16 : width <= 1063 ? 24 : 48;
    assert.ok(Math.abs(m.right - (width - gutter)) < 1, JSON.stringify(m));
    assert.ok(m.x >= 0 && m.right <= width && m.bottom <= 909, 'toast fully within viewport');
    assert.equal(m.scroll, width);
    assert.ok(Math.abs(m.y - (width <= 600 ? 8 : 5)) < 1, `${kind}/${theme}/${width}: top ${m.y}`);
    if (width > 600) assert.equal(m.width, Math.min(484, width - 2 * gutter));
    if (width <= 600) assert.ok(Math.abs(m.x - 16) < 1);
    if (width > 600 && width < 1064) assert.equal(m.token, '24px');
    console.log(`${kind} ${theme} ${width}: PASS`);
  }
  try {
    await page.goto('http://127.0.0.1:4180/tests/browser/user-edit-fixture.html');
    await page.getByRole('form').waitFor();
    // Hide only demonstration controls, leaving the product surface at viewport origin.
    await page.locator('aside').evaluate(el => { el.hidden = true; });
    for (const theme of ['light', 'dark']) {
      if (theme === 'dark') await page.getByRole('button', { name: 'Tema escuro', exact: true, includeHidden: true }).evaluate(el => el.click());
      for (const kind of ['reactivate', 'save', 'delete']) {
        await page.getByLabel('Cenário', { exact: true }).evaluate((el, value) => { el.value = value; el.dispatchEvent(new Event('change', { bubbles: true })); }, kind === 'save' ? '0' : '1');
        await page.getByRole('form').waitFor();
        if (kind === 'save') { await page.getByRole('textbox', { name: 'Nome', exact: true }).fill('Ana sintética'); await page.getByRole('button', { name: 'Salvar', exact: true }).click(); await page.getByRole('table').waitFor(); }
        else {
          const action = kind === 'delete' ? 'Excluir usuário' : 'Reativar usuário';
          await page.getByRole('button', { name: action, exact: true }).click();
          await page.getByRole('dialog').getByRole('button', { name: kind === 'delete' ? action : 'Confirmar', exact: true }).click();
          if (kind === 'delete') await page.getByRole('table').waitFor(); else await page.getByText('Conta ativa.').waitFor();
        }
        for (const width of [375, 768, 1400]) await geometry(kind, theme, width);
        if (kind === 'reactivate') for (const width of [601, 1063]) await geometry(kind, theme, width);
      }
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
