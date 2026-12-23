import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

// The settings page of the desktop app with a made-up native side.
// SETTINGS_SHOTS names a folder for screenshots.
const shots = process.env.SETTINGS_SHOTS;
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome', headless: true });
const state = {
  type: 'state', scale: 1, capture: true, startup: 'off', connected: false, code: '', cats: [],
  version: '1.2.3', arch: 'x64', form: 'MSIX パッケージ', windows: 'Windows 11（10.0.26100.1）',
  status: 'お使いのバージョンは最新です。', latest: '', auto: true, busy: false, staged: false, store: false, installed: true,
};
const joined = {
  connected: true,
  cats: [{ name: 'すず', note: '', here: false }, { name: 'こむぎ', note: '14:05ごろまで', here: true }, { name: '<b>とら</b>', note: '23:30ごろ来ます', here: false }],
};
try {
  for (const [scheme, width, height] of [['light', 800, 548], ['dark', 800, 548], ['light', 424, 345]]) {
    const page = await browser.newPage({ viewport: { width, height }, colorScheme: scheme, offline: true });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.stack));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    const mac = scheme === 'dark';
    await page.addInitScript(mac => {
      window.sent = [];
      if (mac) {
        window.webkit = {messageHandlers: {nekomu: {postMessage: (m) => sent.push(m)}}};
        window.tell = (data) => window.__nekomuMessage(data);
        return;
      }
      const listeners = [];
      window.chrome ??= {};
      window.chrome.webview = { postMessage: (m) => sent.push(m), addEventListener: (_, f) => listeners.push(f) };
      window.tell = (data) => listeners.forEach((f) => f({ data }));
    }, mac);
    await page.goto(new URL('../dist/desktop/settings.html', import.meta.url).href);
    const tell = (more) => page.evaluate((s) => tell(s), { ...state, ...(mac ? {osName:'macOS',os:'macOS 15',form:'macOS アプリ'} : {}), ...more });
    const sent = () => page.evaluate(() => sent.splice(0));
    const shoot = async (name) => {
      assert.ok(await page.evaluate(() => document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth), 'too wide: ' + name);
      for (const button of await page.locator('button:visible').all())
        assert.ok(await button.evaluate((b) => b.scrollWidth <= b.clientWidth + 1), 'clipped label: ' + await button.textContent());
      if (shots) await page.screenshot({ path: `${shots}/${name}-${scheme}-${width}.png` });
    };
    assert.deepEqual(await sent(), ['ready']);
    assert.ok(await page.isDisabled('#startup'));
    assert.equal(await page.isChecked('#startup'), false);
    await tell();
    assert.ok(await page.isEnabled('#startup'));
    assert.equal(await page.isChecked('#startup'), false);
    assert.deepEqual(await sent(), []);
    await page.click('label[for=startup]');
    assert.ok(await page.isDisabled('#startup'));
    assert.deepEqual(await sent(), ['startup:1']);
    await tell({startup:'on'});
    assert.ok(await page.isChecked('#startup'));
    await page.click('#startup');
    assert.deepEqual(await sent(), ['startup:0']);
    await tell({startup:'system'});
    assert.ok(await page.isDisabled('#startup') && !await page.isChecked('#startup'));
    assert.match(await page.innerText('#startupNote'),mac ? /ログイン項目/ : /スタートアップ/);
    await shoot('startup-permission');
    await page.click('#startupSettings');
    assert.deepEqual(await sent(), ['startupSettings']);
    for (const startup of ['busy','unavailable','policyOff','policyOn']) {
      await tell({startup});
      assert.ok(await page.isDisabled('#startup') && (mac ? await page.isVisible('#startupSettings') : await page.isHidden('#startupSettings')));
      assert.equal(await page.isChecked('#startup'),startup === 'policyOn');
    }
    assert.equal(await page.isVisible('#screenPermissionCard'), mac);
    if (mac) {
      await tell({startup:'missing'});
      assert.ok(await page.isEnabled('#startup'));
      assert.equal(await page.isChecked('#startup'), false);
      await page.click('#startup');
      assert.deepEqual(await sent(), ['startup:1']);
      await tell({startup:'on'});
      assert.ok(await page.isChecked('#startup'));
      await tell({screenPermission:false});
      await page.click('#screenPermission');
      assert.deepEqual(await sent(), ['screenPermission']);
      await page.click('#screenSettings');
      assert.deepEqual(await sent(), ['screenSettings']);
      await tell({screenPermission:true});
      assert.ok(await page.isHidden('#screenPermission'));
      await tell({startupError:'registration failed'});
      assert.equal(await page.innerText('#startupNote'), 'registration failed');
    }
    await tell({startup:'unavailable'});
    await page.click('#tab-about');
    await page.click('#tab-general');
    assert.deepEqual(await sent(), ['startupQuery']);
    await tell({startupBusy:true});
    assert.ok(await page.isDisabled('#startup'));
    await tell();
    assert.equal(await page.isChecked('#startup'), false);
    assert.ok(await page.isChecked('#auto'));
    assert.deepEqual(await sent(), []);
    assert.equal(await page.isChecked('#capture'), true);
    assert.equal(await page.textContent('#scaleValue'), '1×');
    assert.equal(await page.locator('#through').count(), 0);
    await page.locator('#scale').evaluate((el) => {
      el.value = '1';
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    assert.equal(await page.textContent('#scaleValue'), '2×');
    await page.click('text=画面共有や録画に映さない');
    assert.deepEqual(await sent(), ['scale:2', 'scaleSave:2', 'capture:0']);
    await tell({ scale: 0.25 });
    assert.equal(await page.textContent('#scaleValue'), '0.25×');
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
    assert.deepEqual(await page.locator('#cats [role=listitem]').allInnerTexts().then((all) => all.map((s) => s.replace(/\s+/g, ' '))),
      ['すず お部屋にいます', 'こむぎ デスクトップにいます（14:05ごろまで）', '<b>とら</b> お部屋にいます（23:30ごろ来ます）']);
    assert.equal(await page.locator('#cats b').count(), 0);
    await shoot('joined');
    // Nothing happens before the confirmation, and Enter alone cancels it.
    await page.click('#leave');
    await shoot('confirm');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('#confirm').isVisible(), false);
    await page.click('#leave');
    await page.click('#really');
    assert.deepEqual(await sent(), ['leave']);

    await page.evaluate(() => tell({ type: 'show', page: 'about' }));
    assert.equal(await page.locator('#install').isVisible(), false);
    assert.ok(await page.isVisible('#auto') && await page.isChecked('#auto'));
    await page.click('#auto');
    await tell({auto: false});
    assert.ok(!await page.isChecked('#auto') && await page.isEnabled('#check'));
    await page.click('#auto');
    assert.deepEqual(await sent(), ['auto:0', 'auto:1']);
    await page.click('#check');
    await tell({ latest: '1.3.0', status: 'バージョン 1.3.0 に更新できます。' });
    await shoot('about');
    await page.click('#install');
    await tell({ latest: '1.3.0', busy: true, status: 'バージョン 1.3.0 をダウンロードしています…' });
    assert.equal(await page.isDisabled('#install'), true);
    // Already downloaded by the automatic update, it can still be applied at once.
    await tell({ latest: '1.3.0', staged: true });
    assert.equal(await page.textContent('#install'), '更新を適用');
    assert.ok(await page.isEnabled('#install') && await page.isVisible('#restart') && await page.isDisabled('#check'));
    await tell({ installed: false, latest: '1.3.0' });
    assert.ok(await page.isHidden('#auto') && await page.isHidden('#restart'));
    assert.equal(await page.textContent('#install'), '配布ページを開く');
    await tell({ store: true, installed: false });
    assert.equal(await page.locator('#check, #auto, #install').filter({ visible: true }).count(), 0);
    assert.deepEqual(await sent(), ['check', 'install']);

    await tell();
    await page.evaluate(() => document.addEventListener('copy', (e) => { window.copied = e.clipboardData.getData('text/plain'); }));
    await page.click('#copy');
    assert.match(await page.evaluate(() => copied), /^nekomu\nバージョン: 1\.2\.3\n/);
    await page.click('#site');
    await page.click('#privacy');
    await page.click('#github');
    assert.deepEqual(await sent(), ['site', 'privacy', 'github']);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log('Settings page passed');
} finally {
  await browser.close();
}
