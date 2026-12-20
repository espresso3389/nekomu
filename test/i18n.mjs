import { fixedFamily } from './family.mjs';
import assert from 'node:assert/strict';

// Check the requested stack. The actual face depends on the installed fonts.
function expectedFamily(lang) {
  return { ja: 'Noto Sans JP', ko: 'Apple SD Gothic Neo', 'zh-CN': 'PingFang SC', 'zh-Hant': 'PingFang TC' }[lang] ?? 'system-ui';
}

async function checkLanguageButton(page, lang) {
  const families = await page.locator('body, #settings, #language, #language option[lang]').evaluateAll(elements =>
    elements.map(el => [el.lang, getComputedStyle(el).fontFamily.split(',')[0].replaceAll('"', '')]));
  for (const [code, family] of families) {
    assert.equal(family, expectedFamily(code || lang), (code || 'UI') + ' in ' + lang);
  }
  const nativeName = await page.textContent('#language option[value="' + lang + '"]');
  assert.equal(await page.textContent('#currentLanguage'), nativeName);
  const description = await page.getAttribute('#settings', 'aria-label');
  assert.ok(description.includes(await page.textContent('#language option:checked')));
  assert.equal(await page.getAttribute('#settings', 'title'), description);
}

async function checkSeatedPlay(page, button, phase) {
  await page.click('[aria-controls="pairModes"]');
  const play = page.locator('[data-pass="sitPlay"]');
  assert.equal(await play.innerText(), button);
  await play.click();
  await page.locator('#scrub').evaluate(el => {
    el.value = 135;
    el.dispatchEvent(new Event('input'));
  });
  await page.waitForFunction(expected => document.querySelector('#demoPhase').textContent === expected, phase);
  assert.ok(await page.locator('#pairModes').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
}

export async function checkLanguage(browser) {
  const page = await browser.newPage({ offline: true, locale: 'zh-CN', viewport: { width: 360, height: 640 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(15000);
  const ready = async (lang, mode = lang) => {
    await page.locator('html[lang="' + lang + '"]').waitFor({ state: 'attached' });
    await page.locator('#loading').waitFor({ state: 'detached' });
    assert.equal(await page.inputValue('#language'), mode);
    await checkLanguageButton(page, lang);
  };
  const switchLanguage = async (lang, expected = lang) => {
    await page.click('#settings');
    await Promise.all([page.waitForEvent('domcontentloaded'), page.selectOption('#language', lang)]);
    await ready(expected, lang);
  };
  try {
    await page.addInitScript(fixedFamily);    await page.goto(new URL('../dist/nekomu.html', import.meta.url).href);
    await ready('zh-CN', 'auto');
    await page.click('#toggleUI');
    await page.waitForSelector('#settings');
    assert.equal(await page.innerText('#settings'), '简体中文');
    assert.ok(await page.locator('#settings').evaluate(el =>
      el.getBoundingClientRect().left > document.querySelector('.bar').getBoundingClientRect().right));
    await page.click('#settings');
    assert.equal(await page.innerText('#settingsTitle'), '系统设置');
    assert.equal(await page.innerText('#language option:checked'), '跟随系统（简体中文）');
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#settingsDialog'));
    assert.equal(await page.innerText('#name'), '小麦');
    assert.equal(await page.innerText('#number'), '5只');
    await page.click('#pause');
    assert.equal(await page.innerText('#state'), '已暂停');
    await page.click('#pickCat');
    await page.locator('#roomCats [data-profile]').first().click();
    await page.click('#journalToggle');
    assert.equal(await page.innerText('#houseTitle'), '猫咪手账');
    await page.click('#journalToggle');
    // A name that also occurs in the translation table is still user data.
    await page.click('#cancelPets');
    await page.evaluate(() => {
      const key = 'nekomu.household.v3', home = JSON.parse(localStorage.getItem(key));
      home.cats = [{id:0,coat:0,temper:'ordinary',name:'おやつ'}];
      localStorage.setItem(key,JSON.stringify(home));
    });
    await page.reload();
    await switchLanguage('en');
    assert.equal(await page.innerText('#number'), '5 cats');
    assert.equal(await page.innerText('#name'), 'おやつ');
    await page.click('#next');
    assert.equal(await page.innerText('#name'), 'Suzu');
    await page.reload();
    await ready('en');
    for (const [lang, count, second] of [
      ['fr', '5 chats', 'Suzu'], ['es', '5 gatos', 'Suzu'], ['ru', '5 котов', 'Судзу'],
      ['de', '5 Katzen', 'Suzu'], ['ko', '5마리', '스즈'], ['zh-Hant', '5隻', '鈴鐺'],
    ]) {
      await switchLanguage(lang);
      assert.equal(await page.innerText('#name'), 'おやつ');
      assert.equal(await page.innerText('#number'), count);
      await page.click('#next');
      assert.equal(await page.innerText('#name'), second);
    }
    await switchLanguage('ja');
    assert.equal(await page.innerText('#name'), 'おやつ');
    assert.equal(await page.innerText('#number'), '5匹');
    await page.click('#next');
    assert.equal(await page.innerText('#name'), 'すず');
    await page.reload();
    await ready('ja');
    await switchLanguage('auto', 'zh-CN');
    assert.equal(await page.evaluate(() => localStorage.getItem('nekomu.language')), null);
    assert.equal(await page.innerText('#name'), 'おやつ');
    await page.click('#next');
    assert.equal(await page.innerText('#name'), '铃铛');
    // Changing the mode without changing the locale must keep the room intact.
    await page.click('#settings');
    await page.selectOption('#language', 'zh-CN');
    await page.click('#dismissSettings');
    await checkLanguageButton(page, 'zh-CN');
    assert.doesNotMatch(await page.getAttribute('#settings', 'title'), /跟随系统/);
    assert.equal(await page.innerText('#name'), '铃铛');
    await page.click('#decorate');
    assert.equal(await page.innerText('#layoutTitle'), '布置房间');
    await page.click('[data-finish="tatami"]');
    await page.click('#styleMode');
    assert.equal(await page.innerText('#floorMaterialTitle'), '榻榻米颜色');
    await page.selectOption('#shelfType', 'herbs');
    await page.click('#saveRoom');
    assert.equal(await page.textContent('#shelf'), '花架');
    assert.equal(await page.textContent('[data-shoji="climb"]'), '往上爬');
    await page.click('#help');
    await page.click('#demo');
    assert.equal(await page.innerText('#leaveReview'), '‹ 返回房间');
    assert.equal(await page.textContent('#reviewCat option:checked'), '铃铛');
    assert.equal(await page.textContent('#reviewPartner option:checked'), 'おやつ');
    assert.equal(await page.textContent('[data-pass="wrestle"]'), '扭打');
    assert.equal(await page.textContent('[data-pass="sitSnuggle"]'), '并排坐');
    await checkSeatedPlay(page, '并排玩', '并排坐着理毛');
    await page.click('[aria-controls="playModes"]');
    await page.click('[data-pass="shoji"]');
    assert.equal(await page.getAttribute('#reviewShoji', 'aria-label'), '撕破纸拉门的方式');
    await page.selectOption('#reviewShoji', 'face');
    await page.locator('#scrub').evaluate((el) => {
      el.value = 188;
      el.dispatchEvent(new Event('input'));
    });
    await page.waitForFunction(() => document.querySelector('#demoPhase').textContent === '探头往外看');
    assert.equal(await page.textContent('#legend'), '右前爪　左前爪');
    assert.deepEqual(errors, []);
    await checkRegionalLanguages(browser);
    await checkEnglishFallback(browser);
    console.log('checkLanguage passed.');
  } finally {
    await page.close();
  }
}

async function checkRegionalLanguages(browser) {
  for (const [locale, code, name, count, title, play, phase] of [
    ['zh-TW', 'zh-Hant', '小麥', '1隻', '系統設定', '並排玩', '並排坐著理毛'],
    ['fr-CA', 'fr', 'Komugi', '1 chat', 'Paramètres système', 'Jeu assis', 'Toilette côte à côte'],
    ['es-MX', 'es', 'Komugi', '1 gato', 'Ajustes del sistema', 'Juego sentado', 'Aseo lado a lado'],
    ['ru-RU', 'ru', 'Комуги', '1 кот', 'Настройки', 'Игра сидя', 'Вылизывают друг друга рядышком'],
    ['de-AT', 'de', 'Komugi', '1 Katze', 'Systemeinstellungen', 'Sitzspiel', 'Nebeneinander das Fell putzen'],
    ['ko-KR', 'ko', '코무기', '1마리', '시스템 설정', '앉아서 놀기', '나란히 앉아 털 핥아 주기'],
  ]) {
    const page = await browser.newPage({ offline: true, locale, viewport: { width: 360, height: 640 } });
    try {
      await page.addInitScript(fixedFamily);      await page.goto(new URL('../dist/nekomu.html', import.meta.url).href);
      await page.locator('#loading').waitFor({ state: 'detached' });
      assert.equal(await page.getAttribute('html', 'lang'), code);
      assert.equal(await page.inputValue('#language'), 'auto');
      await checkLanguageButton(page, code);
      assert.equal(await page.innerText('#name'), name);
      await page.click('#toggleUI');
      await page.click('#settings');
      assert.equal(await page.innerText('#settingsTitle'), title);
      await page.click('#dismissSettings');
      for (let i = 0; i < 4; i++) await page.click('#minus');
      assert.equal(await page.innerText('#number'), count);
      if (['ru', 'de', 'ko'].includes(code)) {
        // The widest cat count and the language button must share the row at 360px.
        const { counts, gap, short } = await page.evaluate(() => {
          const labels = [document.querySelector('#number').textContent];
          for (let i = 2; i <= 40; i++) {
            document.querySelector('#plus').click();
            labels.push(document.querySelector('#number').textContent);
          }
          const settings = document.querySelector('#settings');
          const gap = settings.getBoundingClientRect().left - document.querySelector('.bar').getBoundingClientRect().right;
          const short = getComputedStyle(settings, '::after').content;
          for (let i = 40; i > 1; i--) document.querySelector('#minus').click();
          return { counts: labels, gap, short };
        });
        assert.ok(gap > 0, code + ' language button overlaps the cat count');
        if (code === 'ru') {
          assert.match(short, /Рус\./);
          const rules = new Intl.PluralRules('ru');
          const forms = { one: 'кот', few: 'кота', many: 'котов' };
          counts.forEach((label, i) => assert.equal(label, (i + 1) + ' ' + forms[rules.select(i + 1)]));
        } else {
          assert.equal(counts.at(-1), code === 'de' ? '40 Katzen' : '40마리');
          if (code === 'de') assert.match(short, /DE/);
          await page.setViewportSize({ width: 667, height: 375 });
          await page.click('#pickCat');
          await page.locator('#roomCats [data-profile]').first().click();
          const headerFits = await page.locator('#household').evaluate(dialog => {
            const title = dialog.querySelector('#houseTitle');
            const button = dialog.querySelector('#journalToggle');
            return button.getBoundingClientRect().right <= dialog.getBoundingClientRect().right &&
              title.offsetHeight < 2 * parseFloat(getComputedStyle(title).lineHeight);
          });
          assert.ok(headerFits, code + ' household controls in landscape');
          await page.click('#cancelPets');
        }
      }
      await page.click('#decorate');
      await page.setViewportSize({ width: 667, height: 375 });
      await page.click('[data-finish="garden"]');
      await page.click('#styleMode');
      assert.ok(await page.locator('#layoutEditor').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
      await page.click('#saveRoom');
      await page.setViewportSize({ width: 360, height: 640 });
      await page.click('#help');
      await page.click('#demo');
      await checkSeatedPlay(page, play, phase);
      if (['ru', 'de', 'ko'].includes(code)) {
        await page.click('[aria-controls="restModes"]');
        const [caption, full] = {
          ru: ['В обнимку', 'Сон в обнимку'],
          de: ['Kuscheln', 'Kuschelschlaf'],
          ko: ['안고 자기', '꼭 안고 자기'],
        }[code];
        if (code === 'ru') assert.equal(await page.innerText('[data-pass="idle"]'), 'Дыхание');
        assert.equal(await page.innerText('[data-pass="hug"]'), caption);
        assert.equal(await page.getAttribute('[data-pass="hug"]', 'title'), full);
        for (const [width, height] of [[360, 640], [667, 375], [791, 800], [961, 800]]) {
          await page.setViewportSize({ width, height });
          const fits = await page.locator('#reviewTop').evaluate(bar => {
            const picker = bar.querySelector('#reviewCat');
            const rest = bar.querySelector('#restModes');
            return picker.offsetWidth >= 70 && rest.scrollWidth <= rest.clientWidth + 1 &&
              [...bar.querySelectorAll('button, select')].every(el => {
                const box = el.getBoundingClientRect();
                return box.left >= 0 && box.right <= innerWidth;
              });
          });
          assert.ok(fits, code + ' replay controls at ' + width);
        }
      }
    } finally {
      await page.close();
    }
  }
}

async function checkEnglishFallback(browser) {
  const page = await browser.newPage({ offline: true, locale: 'it-IT', viewport: { width: 390, height: 844 } });
  try {
    await page.addInitScript(fixedFamily);    await page.goto(new URL('../dist/nekomu.html', import.meta.url).href);
    await page.locator('#loading').waitFor({ state: 'detached' });
    assert.equal(await page.getAttribute('html', 'lang'), 'en');
    await checkLanguageButton(page, 'en');
    assert.equal(await page.innerText('#name'), 'Komugi');
    await page.click('#toggleUI');
    await page.waitForSelector('#settings');
    assert.equal(await page.innerText('#settings'), 'English');
    await page.click('#settings');
    assert.equal(await page.innerText('#settingsTitle'), 'System settings');
    assert.equal(await page.innerText('#language option:checked'), 'Auto (English)');
    await page.click('#dismissSettings');
    for (let i = 0; i < 4; i++) await page.click('#minus');
    assert.equal(await page.innerText('#number'), '1 cat');
    await page.click('#decorate');
    await page.click('[data-finish="garden"]');
    await page.click('#styleMode');
    assert.equal(await page.innerText('#floorMaterialTitle'), 'Grass color');
    await page.click('#cancelRoom');
    await page.click('#help');
    assert.equal(await page.innerText('#guideTitle'), 'How to play');
    await page.click('#demo');
    await checkSeatedPlay(page, 'Seated play', 'Grooming side by side');
    await page.click('[data-pass="spar"]');
    assert.equal(await page.getAttribute('#reviewFight', 'title'), 'Sparring scenario');
    await page.selectOption('#reviewFight', 'snatchCounter');
    assert.equal(await page.textContent('#reviewFight option:checked'), 'Swat back');
    await page.click('#leaveReview');
    await page.click('#pickCat');
    await page.locator('#roomCats [data-profile]').first().click();
    await page.click('#journalToggle');
    assert.equal(await page.innerText('#houseTitle'), 'Cat journal');
  } finally {
    await page.close();
  }
}
