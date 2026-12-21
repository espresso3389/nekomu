import { fixedFamily } from './family.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { checkLanguage } from './i18n.mjs';
import { checkRestRig } from './rest-rig.mjs';
import { checkJournal } from './journal.mjs';
import { checkFurnitureTaps } from './taps.mjs';
import { checkLayout } from './layout.mjs';
import { checkHousehold, checkRosterUI, checkPicker } from './household.mjs';

async function checkReplaySpacing(page, tab) {
  const gap = await page.locator('#' + tab).evaluate((menu) => {
    const panel = menu.getBoundingClientRect();
    const items = [...menu.children].filter((el) => el.getClientRects().length);
    const bounds = items.map((el) => el.getBoundingClientRect());
    if (menu.scrollWidth > menu.clientWidth + 1 || items.some((el) => el.scrollWidth > el.clientWidth + 1)) return -1;
    let min = Infinity;
    for (const [i, a] of bounds.entries()) {
      min = Math.min(min, a.left - panel.left, panel.right - a.right, a.top - panel.top, panel.bottom - a.bottom);
      for (const b of bounds.slice(0, i)) {
        min = Math.min(min, Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom));
      }
    }
    return min;
  });
  assert.ok(gap >= 6, tab + ' at ' + page.viewportSize().width + 'px has overflow or insufficient spacing: ' + gap);
}

const browser = await chromium.launch({
  channel: process.env.BROWSER_CHANNEL || 'chrome',
  headless: true,
  args: ['--enable-unsafe-swiftshader'],
});

try {
  await checkLanguage(browser);
  await checkHousehold(browser);
  await checkRosterUI(browser);
  await checkPicker(browser);
  await checkJournal(browser);
  await checkFurnitureTaps(browser);
  await checkLayout(browser);
  await checkRestRig(browser);
  const page = await browser.newPage({ offline: true, locale: 'ja-JP', viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.setDefaultTimeout(15000);
  await page.addInitScript(fixedFamily);  await page.goto(new URL('../dist/nekomu.html', import.meta.url).href);
  await page.locator('#loading').waitFor({ state: 'detached' });
  const visibleActions = () => page.locator('nav button:visible').evaluateAll((buttons) => buttons.map((b) => b.id));
  const essentials = ['call', 'pet', 'ball', 'feed', 'sleep', 'more'];
  assert.deepEqual(await visibleActions(), essentials);
  assert.ok(await page.isHidden('#extras'));
  assert.ok(await page.isHidden('#decorate'));
  assert.ok(await page.isHidden('#catCount'));
  await page.click('#pause');
  await page.locator('#toggleUI').click({ delay: 650 });
  const onlyRestore = async () => {
    assert.equal(await page.locator('button:visible, summary:visible, input:visible, select:visible, a:visible').count(), 1);
    assert.ok(await page.getByRole('button', { name: '操作を表示' }).isVisible());
    assert.ok(await page.isHidden('#pin'));
    assert.ok(await page.isHidden('#track'));
  };
  await onlyRestore();
  await page.keyboard.press('h');
  assert.deepEqual(await visibleActions(), essentials);
  assert.equal(await page.innerText('#state'), '一時停止中');
  await page.click('#more');
  await page.waitForSelector('#extras');
  assert.equal((await visibleActions()).length, 18);
  assert.equal(await page.locator('#rate').count(), 0);
  assert.ok(await page.isHidden('#catCount'));
  assert.ok(await page.isHidden('#help'));
  await page.click('#toggleUI');
  await page.waitForSelector('#catCount');
  assert.ok(await page.isVisible('#extras'));
  assert.ok(await page.isHidden('#demo'));
  assert.ok(await page.isHidden('.notesLink'));
  assert.equal(await page.innerText('#number'), '5匹');
  await page.click('#outside summary');
  await page.keyboard.press('h');
  await onlyRestore();
  await page.keyboard.press('Escape');
  assert.equal(await page.getAttribute('#outside', 'open'), null);
  assert.ok(await page.isVisible('#extras'));
  assert.equal(await page.getAttribute('#more', 'aria-expanded'), 'true');
  await page.click('#fighter');
  assert.ok(await page.isVisible('#fightBoard'));
  assert.ok(await page.isHidden('nav'));
  assert.equal(await page.innerText('#fightRound'), '第1戦');
  assert.ok((await page.locator('.fightStats strong').allTextContents()).includes('こむぎ'));
  await page.keyboard.press('Space');
  assert.equal(await page.getAttribute('#pause', 'title'), '再開');
  await page.click('#hideFighter');
  await onlyRestore();
  assert.ok(await page.isHidden('#fightBoard'));
  await page.click('#toggleUI');
  assert.ok(await page.isVisible('#fightBoard'));
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#fightBoard'));
  assert.ok(await page.isVisible('#extras'));
  assert.equal(await page.innerText('#state'), '一時停止中');
  assert.equal(await page.innerText('#sexMark'), '♂');
  await page.click('#next');
  assert.equal(await page.innerText('#name'), 'すず');
  assert.equal(await page.innerText('#sexMark'), '♀');
  assert.doesNotMatch(await page.innerText('header'), /利き|性格|おっとり|ごろごろ好き/);
  await page.click('#prev');
  await page.click('#help');
  assert.ok(await page.isVisible('#basicGuide'));
  assert.ok(await page.isVisible('#guide #demo'));
  assert.ok(await page.isVisible('#guide .notesLink'));
  assert.equal(await page.getAttribute('#guide .notesLink', 'href'), 'https://nekomu.pet/notes/');
  assert.match(await page.innerText('#buildInfo'), /nekomu v\d+\.\d+\.\d+/);
  assert.equal(await page.getAttribute('#guide a:text-is("GitHub")', 'href'), 'https://github.com/espresso3389/nekomu');
  await page.keyboard.press('ArrowRight');
  assert.ok(await page.isVisible('#playGuide'));
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#guide'));
  await page.click('#help');
  await page.click('#demo');
  assert.ok(await page.isHidden('#guide'));
  assert.ok(await page.locator('#leaveReview:focus').count());
  assert.equal(await page.innerText('#demoRate'), '0.25×');
  await page.click('#hideReview');
  await onlyRestore();
  await page.keyboard.press('Escape');
  assert.ok(await page.isVisible('#reviewBar'));
  assert.ok(await page.isVisible('#track'));

  async function seek(index, hz = 120) {
    await page.locator('#scrub').evaluate((el, frame) => {
      el.value = frame;
      el.dispatchEvent(new Event('input'));
    }, index);
    await page.waitForFunction(
      ([frame, hz]) => {
        const seconds = parseFloat(document.querySelector('#demoTime').textContent);
        return Math.abs(seconds - frame / hz) < 0.006;
      },
      [index, hz],
    );
  }

  // Replay samples from the same simulation at 120 Hz, including the
  // interval where the hind toes are planted after the forepaws lift.
  for (const [frame, phase] of [
    [30, '前足を浮かせる'],
    [45, '後ろ足で蹴る'],
    [72, '前足を伸ばす'],
    [108, '前足で着地'],
    [121, '後ろ足が着く'],
  ]) {
    await seek(frame);
    assert.equal(await page.innerText('#demoPhase'), phase);
  }
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector('#scrub').value === '122');
  for (const kind of ['down', 'hop']) {
    await page.click('[data-pass="' + kind + '"]');
    await seek(65);
    assert.equal(await page.innerText('#demoPhase'), '前足を伸ばす');
  }
  await page.click('#passTab');
  await page.click('[data-pass="cross"]');
  assert.equal(await page.innerText('#demoPhase'), 'すれ違い');
  await seek(65, 60);
  await page.selectOption('#reviewPartner', '3');
  await page.selectOption('#reviewCat', '3');
  assert.equal(await page.inputValue('#reviewPartner'), '0');
  assert.equal(await page.inputValue('#scrub'), '65');
  await page.click('#soloTab');
  assert.ok(await page.isHidden('#reviewPartner'));
  assert.equal(await page.inputValue('#reviewCat'), '3');
  await page.selectOption('#reviewCat', '0');
  for (const [kind, frame, text] of [
    ['turn', 50, '顔を向ける'],
    ['corner', 60, '前足を運ぶ'],
    ['gait', 24, '歩く'],
    ['gait', 143, '走る'],
    ['wash', 65, '手首をなめる'],
    ['wash', 164, '足先をなめる'],
    ['scratch', 89, '肩の後ろをかく'],
    ['scratch', 105, 'ひと休み'],
  ]) {
    await page.click('[data-pass="' + kind + '"]');
    await seek(frame, 60);
    assert.equal(await page.innerText('#demoPhase'), text);
  }
  await page.uncheck('#dots');
  await page.click('[data-pass="turn"]');
  const contacts = page.locator('#contacts span');
  const inAir = () =>
    contacts.evaluateAll((nodes) =>
      nodes.filter((node) => node.dataset.air === 'true').map((node) => node.textContent),
    );
  await seek(71, 60);
  assert.deepEqual(await inAir(), ['右前']);
  await seek(84, 60);
  assert.deepEqual(await inAir(), ['左前']);
  await page.uncheck('#showSteps');
  await page.locator('#contacts').waitFor({ state: 'hidden' });
  await page.check('#showSteps');
  await page.click('[data-pass="corner"]');
  // On this cat's turn the right forepaw lands first.
  await seek(73, 60);
  assert.deepEqual(await inAir(), ['右前', '右後']);
  await seek(77, 60);
  assert.deepEqual(await inAir(), ['右後']);
  await page.click('[data-pass="scratch"]');
  await seek(105, 60);
  assert.equal(await page.isVisible('#stepsOption'), false);
  assert.equal(await page.isVisible('#contacts'), false);
  await page.check('#hindBones');
  await page.waitForFunction(() => {
    const canvas = document.querySelector('#track');
    if (canvas.hidden) return false;
    const rgba = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    // Look for the yellow stifle and cyan hock drawn from the current rig.
    let stifle = false,
      hock = false;
    for (let i = 0; i < rgba.length; i += 4) {
      if (rgba[i] === 255 && rgba[i + 1] === 210 && rgba[i + 2] === 94) stifle = true;
      if (rgba[i] === 96 && rgba[i + 1] === 221 && rgba[i + 2] === 247) hock = true;
      if (stifle && hock) return true;
    }
    return false;
  });
  await page.locator('#hindReadout').waitFor({ state: 'visible' });
  async function readLeg(frame) {
    await seek(frame, 60);
    const angles = await page.locator('#hindReadout output').allTextContents();
    assert.equal(angles.length, 2);
    for (const angle of angles) assert.match(angle, /^\d+°$/);
    return angles.map(parseFloat);
  }
  // Shoulder contact and withdrawal within a single scratch. The foot
  // swings about the hock with much less excursion at the knee.
  const touch = await readLeg(54);
  const away = await readLeg(59);
  assert.ok(away[1] - touch[1] > 35);
  assert.ok(Math.abs(away[0] - touch[0]) < 20);
  await page.selectOption('#reviewCat', '3');
  assert.equal(await page.innerText('#demoPlay'), '再生');
  assert.equal(await page.innerText('#demoTime'), '0.98 秒');
  assert.equal(await page.inputValue('#scrub'), '59');
  assert.notDeepEqual(await readLeg(59), away);
  await page.selectOption('#reviewCat', '0');
  assert.deepEqual(await readLeg(59), away);
  await page.click('[data-pass="gait"]');
  const support = await readLeg(42);
  assert.equal(await page.innerText('#footState'), '接地中');
  const push = await readLeg(56);
  const swing = await readLeg(64);
  assert.equal(await page.innerText('#footState'), '空中');
  const contact = await readLeg(72);
  assert.equal(await page.innerText('#footState'), '接地中');
  for (const joint of [0, 1]) {
    assert.ok(push[joint] > support[joint] + 10);
    assert.ok(swing[joint] < 115 && swing[joint] > 80);
    assert.ok(contact[joint] > 118 && contact[joint] < 150);
  }
  await page.click('#passTab');
  await page.locator('#hindReadout').waitFor({ state: 'hidden' });
  await page.uncheck('#hindBones');
  await page.check('#dots');
  assert.equal(await page.innerText('#demoPhase'), 'すれ違い');
  await page.keyboard.press('Escape');
  assert.equal(await page.innerText('#state'), '一時停止中');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.hover('#minus');
  await page.mouse.down();
  await page.waitForSelector('#minus:disabled');
  await page.mouse.up();
  assert.equal(await page.innerText('#number'), '1匹');
  assert.ok(await page.isDisabled('#spar'));
  await page.click('#help');
  await page.click('#demo');
  await seek(72);
  for (const [tab, kind, frame, phase, hz = 60] of [
    ['passModes', 'leapOver', 198, '飛び越える', 120],
    ['passModes', 'nudgeAside', 320, '道を空ける'],
    ['restModes', 'sit', 240, '立ち上がる'],
    ['restModes', 'stretch', 225, 'あくびをする'],
    ['dailyModes', 'drink', 115, '舌ですくう'],
    ['dailyModes', 'box', 294, '向きを変える'],
    ['dailyModes', 'litter', 72, '縁をまたぐ'],
    ['playModes', 'punch', 91, '一歩引く'],
    ['playModes', 'shoji', 170, '障子が破れる', 120],
    ['reactionModes', 'rain', 230, '雨粒に触る'],
    ['reactionModes', 'bonk', 131, 'びくっとする'],
    ['pairModes', 'snuggle', 212, '寄り添って眠る'],
    ['pairModes', 'spat', 175, 'もう一度ちょっかい'],
    ['pairModes', 'burst', 60, '試しに一発'],
    ['pairModes', 'burst', 84, '反応をうかがう'],
    ['pairModes', 'burst', 120, '続けて二発'],
    ['pairModes', 'burst', 170, 'もう一度二発'],
    ['pairModes', 'tiptoe', 94, '前足だけ伸ばす'],
    ['pairModes', 'spar', 143, '横から払う', 120],
    ['pairModes', 'spar', 179, '上から叩く', 120],
    ['pairModes', 'wrestle', 216, '後ろ足で蹴り返す', 120],
  ]) {
    const group = page.locator('#reviewTop [aria-controls="' + tab + '"]');
    await group.click();
    const button = page.locator('[data-pass="' + kind + '"]');
    await button.click();
    await seek(frame, hz);
    assert.equal(await group.getAttribute('aria-pressed'), 'true');
    assert.equal(await button.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.innerText('#demoPhase'), phase);
    await checkReplaySpacing(page, tab);
    if (kind === 'punch' || kind === 'bonk') {
      const mobile = page.viewportSize();
      await page.setViewportSize({ width: 1280, height: 800 });
      await checkReplaySpacing(page, tab);
      await page.setViewportSize(mobile);
    }
    if (tab === 'passModes') {
      assert.ok(await page.isVisible('#reviewPartner'));
      await page.selectOption('#reviewPartner', kind === 'leapOver' ? '97' : '1');
      assert.equal(await page.inputValue('#scrub'), String(frame));
      assert.equal(await page.innerText('#demoPhase'), phase);
    }
    if (kind === 'shoji') {
      await page.selectOption('#reviewShoji', 'face');
      await seek(188, hz);
      assert.equal(await page.innerText('#demoPhase'), '向こうをのぞく');
    }
    if (kind === 'bonk') {
      for (const [id, at, reaction] of [
        ['ball', 71, 'びくっとする'], ['vase', 193, 'じっと見上げる'], ['pot', 193, '痛くて首を振る'],
        ['frame', 161, '背中を丸める'], ['chase', 284, '追いかける'],
      ]) {
        await page.selectOption('#reviewBonk', id);
        await seek(at, hz);
        await checkReplaySpacing(page, tab);
        assert.equal(await page.isVisible('#reviewPartner'), id !== 'ball');
        assert.equal(await page.innerText('#demoPhase'), reaction);
      }
    }
  }
  await page.selectOption('#reviewPartner', '97');
  assert.equal(await page.inputValue('#scrub'), '216');
  assert.equal(await page.innerText('#demoPhase'), '後ろ足で蹴り返す');
  await page.keyboard.press('ArrowLeft');
  await page.waitForFunction(() => document.querySelector('#scrub').value === '215');
  await page.click('[data-pass="treat"]');
  assert.ok(await page.isHidden('#reviewTarget'));
  assert.ok(await page.isHidden('#reviewFight'));
  assert.equal(await page.inputValue('#reviewMeal'), 'share');
  for (const [action, phase] of [
    ['share', '仲良く食べる'], ['trio', '3匹で食べる'],
    ['milk', '2匹でミルク'], ['milkTrio', '3匹でミルク'],
    ['hiss', '威嚇中…'], ['swat', '猫パンチ'], ['push', '肩で押しのける'],
  ]) {
    await page.selectOption('#reviewMeal', action);
    await seek(192);
    assert.equal(await page.innerText('#demoPhase'), phase);
    assert.equal(await page.inputValue('#reviewPartner'), '97');
    assert.ok(await page.locator('#pairModes').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  }
  await page.click('[data-pass="spar"]');
  assert.ok(await page.isHidden('#reviewMeal'));
  await page.selectOption('#reviewFight', 'fall');
  await seek(670);
  assert.equal(await page.innerText('#demoPhase'), '二匹で転落');
  assert.ok(await page.locator('#pairModes').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await page.selectOption('#reviewFight', 'spar');
  await page.click('[data-pass="tease"]');
  assert.ok(await page.isHidden('#reviewFight'));
  await seek(65, 60);
  await page.selectOption('#reviewTarget', 'face');
  assert.equal(await page.inputValue('#scrub'), '65');
  for (const kind of ['tease', 'spat', 'burst', 'tiptoe']) {
    await page.click('[data-pass="' + kind + '"]');
    assert.ok(await page.isVisible('#reviewTarget'));
    assert.equal(await page.inputValue('#reviewTarget'), 'face');
    assert.ok(await page.locator('#pairModes').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  }
  await page.click('[data-pass="groom"]');
  assert.ok(await page.isHidden('#reviewTarget'));
  await page.click('#leaveReview');
  assert.ok(await page.locator('#help:focus').count());
  assert.equal(await page.innerText('#number'), '1匹');
  await page.waitForFunction(() => document.querySelector('#state').textContent === '一時停止中');
  const waitForState = (text) =>
    page.waitForFunction((expected) => document.querySelector('#state').textContent === expected, text, {
      timeout: 30000,
    });
  // A room setting should leave playback paused. A direct sleep command
  // still starts the bedtime routine and can be interrupted by a new order.
  const restMenu = page.locator('#extras details:has(#listen) summary');
  await restMenu.click();
  await page.click('[data-activity="quiet"]');
  assert.equal(await page.getAttribute('[data-activity="quiet"]', 'aria-pressed'), 'true');
  assert.equal(await page.innerText('#state'), '一時停止中');
  await page.keyboard.press('Escape');
  await page.click('#sleep');
  await page.waitForFunction(() =>
    ['丸まってお昼寝', 'のびのびお昼寝', '仰向けでお昼寝'].includes(document.querySelector('#state').textContent),
    null, { timeout: 30000 });
  await restMenu.click();
  await page.click('[data-activity="normal"]');
  await page.keyboard.press('Escape');
  await page.keyboard.press('b');
  await waitForState('縁をまたいでいます');
  await waitForState('ベッドでひと休み');
  await page.keyboard.press('b');
  await waitForState('縁をまたいでいます');
  await page.click('#punch');
  await waitForState('ちょん…');
  await waitForState('様子を見ています');
  await waitForState('上からぽんぽん');
  await waitForState('横からちょいちょい');
  await page.keyboard.press('g');
  await waitForState('前足のお手入れ');
  await page.click('#scratch');
  await waitForState('背中をかいています');
  async function extra(id) {
    const menu = page.locator('#extras details').filter({ has: page.locator('#' + id) });
    await menu.locator('summary').click();
    await page.click('#' + id);
    assert.equal(await menu.getAttribute('open'), null);
  }
  await extra('shelf');
  await waitForState('本棚の上でひと休み');
  await page.keyboard.press('j');
  await waitForState('飛び降り！');
  await waitForState('着地');
  await extra('listen');
  await waitForState('寝転んで聞き耳');
  await extra('roll');
  await waitForState('寝転んでごろごろ');
  await extra('tail');
  await waitForState('しっぽをゆらゆら');
  await extra('pot');
  await waitForState('鉢植えをちょいちょい');
  await waitForState('鉢植えが壊れた！');
  await extra('vase');
  await waitForState('花瓶が倒れて水がこぼれた！');
  await extra('toy');
  await waitForState('転がるひよこをじーっ');
  await extra('frame');
  await waitForState('写真立てが壊れた！');
  await extra('tidy');
  assert.equal(await page.innerText('#toast'), '棚の小物を元に戻しました');
  await page.click('#milk');
  await waitForState('ミルクをぺろぺろ');
  await extra('bear');
  await waitForState('くまをくわえてお散歩');
  await page.click('#sleep');
  await waitForState('くまを抱いてすやすや');
  assert.equal(await page.locator('#findFavorite').evaluate(b=>b.hidden), false);
  await extra('wand');
  await waitForState('頬をすりすり');
  await extra('flick');
  await waitForState('羽根に猫パンチ！');
  await page.mouse.move(195, 445);
  await page.mouse.down();
  await page.mouse.move(179, 250, { steps: 4 });
  await page.mouse.up();
  await page.click('#pet');
  await waitForState('ごきげん');
  await extra('flick');
  await page.click('#plus');
  await page.click('#next');
  await page.click('#prev');
  await waitForState('きょろきょろ');
  // The window panel stays open while the time and weather change.
  await page.click('#outside summary');
  await page.locator('#hour').fill('18.5');
  assert.equal(await page.innerText('#clockText'), '18:30');
  assert.equal(await page.getAttribute('#clockNow', 'aria-pressed'), 'false');
  await page.click('[data-weather="storm"]');
  assert.equal(await page.innerText('#weatherText'), '雷雨');
  assert.equal(await page.getAttribute('[data-weather="storm"]', 'aria-pressed'), 'true');
  assert.notEqual(await page.getAttribute('#outside', 'open'), null);
  await page.click('#clockNow');
  assert.match(await page.innerText('#clockText'), /^\d+:\d\d（いま）$/);
  await page.click('#outside summary');
  await page.locator('#plus').evaluate((button) => {
    for (let i = 0; i < 100; i++) button.click();
  });
  assert.equal(await page.innerText('#number'), '40匹');
  assert.ok(await page.isDisabled('#plus'));

  const notebook = new URL('../dist/site/notes/index.html', import.meta.url);
  await page.goto(notebook.href + '#film-hind');
  assert.ok(await page.isVisible('#film-hind .cover'));
  assert.equal(await page.locator('.film:visible').count(), 1);
  await page.click('#G02 + .shortcuts a[href="#film-hind"]');
  await page.waitForFunction(() => {
    const video = document.querySelector('#film-hind video');
    return video.videoWidth > 0 && video.currentTime >= 7.2 && !video.paused;
  });
  await page.click('.choice[href="#film-turn"]');
  assert.ok(await page.locator('#film-hind video').evaluate(video => video.paused));
  await page.click('.choice[href="#film-rest"]');
  await page.click('#film-rest [data-start="5.5"]');
  await page.waitForFunction(() => {
    const video = document.querySelector('#film-rest video');
    return video.videoWidth > 0 && video.currentTime >= 5.5 && !video.paused;
  });
  await page.click('.choice[href="#film-turn"]');
  await page.click('#film-turn .details a[href="#T01"]');
  assert.ok(await page.locator('#T01').evaluate(el => el.getBoundingClientRect().top < 140));
  const viewport = page.viewportSize();
  for (const [width, height] of [[360, 640], [390, 844], [667, 375]]) {
    await page.setViewportSize({ width, height });
    assert.ok(await page.locator('header nav').evaluate(nav =>
      nav.scrollWidth <= nav.clientWidth + 1 && document.documentElement.scrollWidth <= innerWidth),
      'Research notes navigation at ' + width);
  }
  await page.setViewportSize(viewport);
  await page.goto(new URL('../dist/nekomu.html?replay=turn', import.meta.url).href);
  await page.waitForSelector('body.review #leaveReview');
  assert.deepEqual(errors, []);
  console.log('Offline browser checks passed.');
} finally {
  await browser.close();
}
