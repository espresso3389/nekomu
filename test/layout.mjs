import { fixedFamily } from './family.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bundle } from '../scripts/bundle.mjs';

export async function checkLayout(browser) {
  const page = await browser.newPage({ offline: true, locale: 'ja-JP', hasTouch: true, viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  const css = (await readFile(new URL('../src/style.css', import.meta.url), 'utf8')).replace(/^@import.*$/m, '');
  const script = await bundle('(' + setup.toString() + ')()');
  async function openRoom() {
    await page.addInitScript(fixedFamily);    await page.goto(new URL('../src/index.html', import.meta.url).href);
    await page.addStyleTag({ content: css });
    await page.addScriptTag({ content: script });
  }
  async function at(x, z, wide = false) {
    const b = await page.locator('#planInput').boundingBox();
    return [b.x + b.width * (x + 3.3) / (wide ? 9.6 : 6.6), b.y + b.height * (z + 2.8) / (wide ? 8 : 5.6)];
  }
  async function save() {
    assert.equal(await page.isDisabled('#saveRoom'), false, await page.innerText('#layoutMessage'));
    await page.click('#saveRoom');
    await page.waitForSelector('body > #world');
  }
  try {
    await openRoom();
    await page.click('#toggleUI');
    await page.locator('aside').getByRole('button', { name: '模様替え' }).click();
    await page.mouse.move(...await at(-2.28, 1.62));
    await page.mouse.down();
    await page.mouse.move(...await at(-0.4, 0.6), { steps: 5 });
    await page.mouse.up();
    await page.click('#turnPiece');
    await save();
    const result = await page.evaluate(() => window.layoutState());
    assert.ok(Math.abs(result.bed[0] + 0.4) < 0.025 && Math.abs(result.bed[1] - 0.6) < 0.025);
    assert.equal(result.bed[2], 1);
    assert.ok(result.attached && result.clear);
    // Simulate a returning user whose browser only has the original layout.
    await page.evaluate(() => {
      const saved = JSON.parse(localStorage.getItem('nekomu.layout.v2'));
      localStorage.setItem('nekomu.layout.v1', JSON.stringify(saved.rooms.standard));
      localStorage.removeItem('nekomu.layout.v2');
    });
    await openRoom();
    assert.deepEqual(await page.evaluate(() => window.layoutState()), result);
    const wide = '[data-room-size="wide"]', standard = '[data-room-size="standard"]';
    await page.click('#decorate');
    await page.click(wide);
    assert.equal(await page.getAttribute(wide, 'aria-pressed'), 'true');
    assert.ok(await page.isDisabled('#resetRoom'));
    await page.mouse.click(...await at(5.62, 3.2, true));
    await page.click(standard);
    assert.ok(await page.isDisabled('#undoMove'));
    await page.click(wide);
    assert.ok(await page.isEnabled('#undoMove'));
    await save();
    const large = await page.evaluate(() => window.layoutState());
    assert.ok(large.attached && large.clear && large.size === 'wide');
    await page.evaluate(() => window.checkOverview());
    assert.ok(Math.abs(large.bed[0] - 5.62) < 0.025 && Math.abs(large.bed[1] - 3.2) < 0.025);
    // R24 saves have two furniture plans but no finish.
    const savedRooms = await page.evaluate(() => {
      const data = JSON.parse(localStorage.getItem('nekomu.layout.v2'));
      delete data.finish;
      delete data.look;
      localStorage.setItem('nekomu.layout.v2', JSON.stringify(data));
      return data.rooms;
    });
    await openRoom();
    assert.deepEqual(await page.evaluate(() => window.layoutState()), large);
    assert.equal(large.finish, 'wood');
    await page.click('#decorate');
    await page.click('[data-finish=tatami]');
    assert.equal(await page.innerText('#pieceTitle'), '座布団');
    assert.equal(await page.evaluate(() => window.layoutState().finish), 'wood');
    await save();
    await openRoom();
    assert.deepEqual(await page.evaluate(() => window.layoutState()), { ...large, finish: 'tatami' });
    await page.click('#decorate');
    await page.click(standard);
    assert.equal(await page.getAttribute('[data-finish=tatami]', 'aria-pressed'), 'true');
    await page.click('[data-finish=garden]');
    await page.click('#styleMode');
    assert.equal(await page.inputValue('#shelfType'), 'herbs');
    assert.equal(await page.inputValue('#matType'), 'picnic');
    await page.fill('#sofaColor', '#864182');
    await page.selectOption('#shelfMaterial', 'teak');
    assert.equal(await page.evaluate(() => window.lookState().sofa), '66857b');
    await page.click('#cancelRoom');
    await page.waitForSelector('body > #world');
    assert.deepEqual(await page.evaluate(() => window.layoutState()), { ...large, finish: 'tatami' });
    await page.click('#decorate');
    await page.click('#styleMode');
    assert.equal(await page.inputValue('#shelfMaterial'), 'oak');
    await page.click('[data-finish=wood]');
    await page.selectOption('#floorMaterial', 'maple');
    await page.selectOption('#shelfMaterial', 'walnut');
    await page.fill('#sofaColor', '#3263a2');
    await page.click('[data-finish=garden]');
    await page.selectOption('#matType', 'blanket');
    await save();
    await openRoom();
    assert.deepEqual(await page.evaluate(() => window.lookState()), {
      sofa: '3263a2', pad: '66857b', wood: 'maple', shelf: 'walnut', herbs: true,
      books: false, laptop: false, blanket: true, picnic: false,
    });
    assert.equal(await page.textContent('#shelf'), '園芸棚');
    await page.click('#decorate');
    await page.click(standard);
    await page.click('[data-finish=wood]');
    await page.click('#styleMode');
    assert.equal(await page.inputValue('#shelfType'), 'books');
    assert.equal(await page.inputValue('#matType'), 'laptop');
    assert.equal(await page.inputValue('#floorMaterial'), 'maple');
    await page.click('#resetLook');
    await save();
    assert.equal(await page.evaluate(() => window.lookState().sofa), '66857b');
    assert.deepEqual(await page.evaluate(() => JSON.parse(localStorage.getItem('nekomu.layout.v2')).rooms), savedRooms);
    assert.deepEqual(await page.evaluate(() => window.layoutState()), result);
    await openRoom();
    await page.click('#decorate');
    await page.click(wide);
    await save();
    assert.deepEqual(await page.evaluate(() => window.layoutState()), large);
    await page.click('#decorate');
    await page.click(standard);
    await save();
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.isVisible('#decorate'));
    assert.ok(await page.isHidden('#extras'));
    // Taps can arrive before the previous transition has captured its first frame.
    await page.evaluate(() => {
      for (const id of ['toggleUI', 'more', 'toggleUI']) document.getElementById(id).click();
    });
    await page.waitForSelector('#extras');
    await page.waitForSelector('body:not([data-changing])', { state: 'attached' });
    assert.ok(await page.isVisible('#decorate'));
    assert.ok(await page.isVisible('#settings'));
    await page.tap('#toggleUI');
    await page.waitForSelector('#decorate', { state: 'hidden' });
    assert.ok(await page.isHidden('#settings'));
    assert.ok(await page.isVisible('#extras'));
    assert.ok(await page.isVisible('#more'));
    await openRoom();
    assert.ok(await page.isHidden('#decorate'));
    assert.ok(await page.isVisible('#extras'));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.tap('#more');
    assert.ok(await page.isHidden('#extras'));
    assert.equal(await page.getAttribute('body', 'data-changing'), null);
    assert.ok(await page.isHidden('#decorate'));
    await page.tap('#toggleUI');
    await page.tap('#decorate');
    await page.tap('[data-finish=carpet]');
    await save();
    assert.deepEqual(await page.evaluate(() => window.layoutState()), { ...result, finish: 'carpet' });
    await page.tap('#decorate');
    await page.tap('[data-finish=wood]');
    await save();
    await page.tap('#decorate');
    await page.tap(wide);
    await page.tap('#resetRoom');
    await page.touchscreen.tap(...await at(-2.51, -1.92, true));
    assert.ok(await page.isDisabled('#saveRoom'));
    await page.tap(standard);
    assert.ok(await page.isDisabled('#saveRoom'));
    await page.tap(wide);
    await page.tap('#undoMove');
    await page.tap('#cancelRoom');
    await page.waitForSelector('body > #world');
    assert.deepEqual(await page.evaluate(() => window.layoutState()), result);
    await page.tap('#decorate');
    await page.selectOption('#pieceSelect', 'bed');
    await page.touchscreen.tap(...await at(-2.51, -1.92));
    assert.ok(await page.isDisabled('#saveRoom'));
    assert.match(await page.innerText('#layoutMessage'), /猫ドア/);
    await page.tap('#undoMove');
    assert.ok(await page.isEnabled('#saveRoom'));
    await page.touchscreen.tap(...await at(0.33, -0.5));
    await page.tap('#cancelRoom');
    await page.waitForSelector('body > #world');
    assert.deepEqual(await page.evaluate(() => window.layoutState()), result);
    await page.tap('#decorate');
    await page.tap('#resetRoom');
    await page.selectOption('#pieceSelect', 'tower');
    await page.touchscreen.tap(...await at(0.2, 0.6));
    await page.tap('#turnPiece');
    await save();
    const moved = await page.evaluate(() => window.layoutState());
    assert.ok(moved.attached && moved.clear);
    assert.equal(moved.tower[2], 1);
    await page.tap('#decorate');
    await page.tap('#resetRoom');
    await save();
    assert.deepEqual((await page.evaluate(() => window.layoutState())).bed, [-2.28, 1.62, 0]);
    // Optional furniture is absent from old saves. Add, rotate, move and
    // reopen the plan to make sure the two gates follow the saved tube.
    await page.tap('#decorate');
    assert.ok(await page.isHidden('#removeTunnel'));
    await page.selectOption('#pieceSelect', 'tunnel');
    assert.equal(await page.locator('#planFeet i').count(), 2);
    await page.tap('#turnPiece');
    await page.focus('#planInput');
    await page.keyboard.press('ArrowRight');
    await save();
    const tube = () => page.evaluate(() => JSON.parse(localStorage.getItem('nekomu.layout.v2')).rooms.standard.tunnel);
    const item = await tube();
    assert.deepEqual(item, [0.05, 0, 2]);
    await openRoom();
    await page.tap('#decorate');
    await page.selectOption('#pieceSelect', 'tunnel');
    await page.tap('#removeTunnel');
    await page.tap('#undoMove');
    assert.ok(await page.isVisible('#removeTunnel'));
    await page.tap('#removeTunnel');
    await save();
    assert.equal(await tube(), undefined);
    await page.evaluate(() => window.checkRoutes());
    assert.deepEqual(errors, []);
    console.log('checkLayout passed.');
  } finally {
    await page.close();
  }
}

function setup() {
  paused = true;
  climate.off = true;
  window.lookState = () => ({
    sofa: upholstery.color.getHexString(), pad: jade.color.getHexString(),
    wood: roomLook.wood, shelf: roomLook.shelf,
    ...Object.fromEntries([...Object.keys(shelfTypes), ...Object.keys(matTypes)]
      .map(id => [id, room.getObjectByName(id).visible])),
  });
  window.layoutState = () => ({
    size: roomSize.id, finish: roomFinish, bed: homeLayout.bed, tower: homeLayout.tower,
    attached: cats[4].place === lookout && range(cats[4].p, lookout.top) < 0.001,
    clear: cats.every((c) => c.place || valid(c.p)),
  });
  window.checkOverview = () => {
    focusMode(false);
    for (const angle of [wideAngle, 0, PI / 4, PI / 2]) {
      wideAngle = angle;
      resetView = true;
      view(0);
      for (const x of [roomSize.left, roomSize.right]) for (const z of [roomSize.back, roomSize.front]) {
        const corner = V(x, 0, z).project(camera);
        if (!(abs(corner.x) <= 1 && abs(corner.y) <= 1 && abs(corner.z) <= 1))
          throw Error('wide room corner out of view at ' + angle);
      }
    }
    focusMode(false);
  };
  window.checkRoutes = () => {
    const c = selected;
    cats = [c];
    requested = 1;
    function move(id, item) {
      disconnect(c);
      c.place = c.flight = null;
      c.p.copy(landing);
      c.speed = c.actual = 0;
      c.ground = null;
      act(c, 'wait', 1);
      const data = { ...initialLayout, [id]: item };
      const plan = inspectLayout(data);
      if (plan.error) throw Error(plan.error);
      installLayout(data, plan);
      if (bendDistances.some((row) => row.includes(Infinity))) throw Error('disconnected bends for ' + id);
    }
    function until(done, name) {
      paused = true;
      for (let frame = 0; frame < 1800 && !done(); frame++) {
        update(1 / 60);
        pose(c, 1 / 60);
        if (!c.m.every((m) => m.elements.every(Number.isFinite))) throw Error('invalid rig at ' + name);
      }
      if (!done()) throw Error('missed ' + name + ' in ' + c.mode);
    }
    function back() {
      doAction('walk', landing.clone());
      until(() => !c.place && !c.flight && range(c.p, landing) < 0.08, 'door');
    }
    move('bed', [-0.4, 0.6, 1]);
    doAction('bed');
    until(() => c.mode === 'bedrest' && range(c.p, bed.position) < 0.01, 'bed');
    back();
    move('tower', [0.2, 0.6, 1]);
    doAction('tower', lookout);
    until(() => c.mode === 'highNap' && c.place === lookout, 'top');
    back();
    doAction('claw', 'post');
    until(() => c.mode === 'claw', 'post');
    move('sofa', [0.8, -0.2, 1]);
    doAction('sofa', spots[1]);
    until(() => c.mode === 'perch' && c.place === spots[1], 'sofa');
    until(() => c.loaf + c.sideSit > 0.98, 'relax on the sofa');
    const seated = c.mode;
    installLayout(initialLayout, inspectLayout(initialLayout));
    if (c.mode !== seated || c.place !== spots[1] || !c.p.equals(spots[1].top)) throw Error('lost resting cat during layout change');
    back();
    move('shelf', [1, 1.4, 1]);
    doAction('knock', shelfProps[0]);
    until(() => shelfProps[0].state !== 'ready', 'pot');
    until(() => !c.place && !c.flight, 'leave the shelf after knocking down the pot');
    move('box0', [0, -1.8, 1]);
    doAction('box', dens[0]);
    until(() => c.mode === 'boxsleep', 'carton');
    back();
    move('tray', [-0.4, -0.2, 1]);
    c.litterCooldown = 0;
    seekLitter(c);
    until(() => c.mode === 'litter', 'tray');
    until(() => !c.litter, 'leave tray');
    for (const layout of [defaultLayouts.wide, homeLayouts.wide]) {
      disconnect(c);
      c.p.copy(landing);
      c.speed = c.actual = 0;
      act(c, 'wait', 1);
      const plan = inspectLayout(layout, roomSizes.wide);
      if (plan.error) throw Error(plan.error);
      installLayout(layout, plan);
      window.checkOverview();
      if (bendDistances.some((row) => row.includes(Infinity))) throw Error('lost a path in the wide room');
      if (!straightWalk(V(1, 0, -2.1), V(4.3, 0, -2.1)) ||
          !straightWalk(V(-2.8, 0, 1.8), V(5.6, 0, 1.8))) throw Error('blocked wide room lanes');
      doAction('bed');
      until(() => c.mode === 'bedrest' && range(c.p, bed.position) < 0.01, 'wide room bed');
      back();
    }
    seed = 24;
    const points = Array.from({ length: 500 }, randomPoint);
    if (points.filter(p => p.x > 3.3 || p.z > 2.8).length < 180 ||
        !points.every(p => valid(p))) throw Error('wide room destinations');
    doAction('walk', V(0, 0, 1.8));
    until(() => range(c.p, V(0, 0, 1.8)) < 0.08, 'start of run');
    c.dir = c.heading = PI / 2;
    seed = 682; // first turn is almost straight ahead along the open lane
    doAction('sprint');
    until(() => c.p.x > 5, 'long sprint');
    doAction('claw', 'wall');
    until(() => c.mode === 'claw' && c.p.x > 5.9, 'wide room wall');
    back();
    doAction('walk', V(5.2, 0, 4.5));
    until(() => c.p.x > 4.9 && c.p.z > 4.2, 'wide corner');
    installLayout(initialLayout, inspectLayout(initialLayout, roomSizes.standard));
    if (!valid(c.p) || c.p.x > 3.3 || c.p.z > 2.8) throw Error('cat left outside after shrinking');
  };
}
