import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

// The settings page of the desktop app with a made-up native side.
// SETTINGS_SHOTS names a folder for screenshots.
const shots = process.env.SETTINGS_SHOTS;
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
const state = {
  type: 'state', through: false, capture: true, connected: false, code: '', plan: '', cats: [], chosen: -1,
  version: '1.2.3', arch: 'x64', form: 'MSIX パッケージ', windows: 'Windows 11（10.0.26100.1）',
  status: 'お使いのバージョンは最新です。', latest: '', auto: true, busy: false, staged: false, store: false, installed: true,
};
const joined = {
  connected: true, plan: 'こむぎはデスクトップにいます（14:05ごろまで）', chosen: 12,
  cats: [{ id: 7, name: 'すず' }, { id: 12, name: 'こむぎ' }, { id: 13, name: '<b>とら</b>' }],
};
try {
  for (const [scheme, width, height] of [['light', 800, 548], ['dark', 800, 548], ['light', 424, 345]]) {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme: scheme, offline: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.stack));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.addInitScript(() => {
      window.sent = [];
      const listeners = [];
      window.chrome ??= {};
      window.chrome.webview = { postMessage: (m) => sent.push(m), addEventListener: (_, f) => listeners.push(f) };
      window.tell = (data) => listeners.forEach((f) => f({ data }));
    });
    await page.goto(new URL('../dist/desktop/settings.html', import.meta.url).href);
    const tell = (more) => page.evaluate((s) => tell(s), { ...state, ...more });
    const sent = () => page.evaluate(() => sent.splice(0));
    const shoot = async (name) => {
      assert.ok(await page.evaluate(() => document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth), 'too wide: ' + name);
      for (const button of await page.locator('button:visible').all())
        assert.ok(await button.evaluate((b) => b.scrollWidth <= b.clientWidth + 1), 'clipped label: ' + await button.textContent());
      if (shots) await page.screenshot({ path: `${shots}/${name}-${scheme}-${width}.png` });
    };
    assert.deepEqual(await sent(), ['ready']);
    await tell();
    assert.equal(await page.isChecked('#capture'), true);
    await page.click('text=クリックを透過する');
    assert.deepEqual(await sent(), ['through:1']);
    await shoot('general');

    await page.keyboard.press('Escape');
    await page.focus('#tab-general');
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.locator('[role=tabpanel]:visible').getAttribute('id'), 'cat');
    await page.click('#connect');
    await shoot('apart');
    await tell({ code: '012 345' });
    assert.equal(await page.textContent('#code'), '012 345');
    await shoot('waiting');
    await page.click('#reopen');
    await page.click('#cancel');
    assert.deepEqual(await sent(), ['connect', 'reopen', 'cancel']);
    await tell(joined);
    assert.equal(await page.isChecked('input[value="12"]'), true);
    await page.click('text=すず');
    await tell({ ...joined, chosen: 7 });
    assert.ok(await page.locator('input[value="7"]').evaluate((i) => i.checked && i === document.activeElement), 'lost the focus');
    assert.equal(await page.locator('#cats b').count(), 0);
    await shoot('joined');
    // Nothing happens before the confirmation, and Enter alone cancels it.
    await page.click('#leave');
    await shoot('confirm');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#confirm').isVisible(), false);
    await page.click('#leave');
    await page.click('#really');
    assert.deepEqual(await sent(), ['cat:7', 'leave']);

    await page.evaluate(() => tell({ type: 'show', page: 'update' }));
    assert.equal(await page.locator('#install').isVisible(), false);
    await page.click('#check');
    await tell({ latest: '1.3.0', status: 'バージョン 1.3.0 に更新できます。' });
    await shoot('update');
    await page.click('#install');
    await tell({ latest: '1.3.0', busy: true, status: 'バージョン 1.3.0 をダウンロードしています…' });
    assert.equal(await page.isDisabled('#install'), true);
    // Already downloaded by the automatic update, it can still be applied at once.
    await tell({ latest: '1.3.0', staged: true });
    assert.equal(await page.textContent('#install'), '更新を適用');
    assert.ok(await page.isEnabled('#install') && await page.isVisible('#restart') && await page.isDisabled('#check'));
    await tell({ installed: false, latest: '1.3.0' });
    assert.equal(await page.textContent('#install'), '配布ページを開く');
    await tell({ store: true, installed: false });
    assert.equal(await page.locator('#check, #auto, #install').filter({ visible: true }).count(), 0);
    assert.deepEqual(await sent(), ['check', 'install']);

    await tell();
    await page.evaluate(() => tell({ type: 'show', page: 'about' }));
    await page.evaluate(() => document.addEventListener('copy', (e) => { window.copied = e.clipboardData.getData('text/plain'); }));
    await page.click('#copy');
    assert.match(await page.evaluate(() => copied), /^nekomu\nバージョン: 1\.2\.3\n/);
    await shoot('about');
    await page.click('#privacy');
    assert.deepEqual(await sent(), ['privacy']);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Settings page passed');
} finally {
  await browser.close();
}
