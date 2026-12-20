import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bundle } from '../scripts/bundle.mjs';

export async function checkFurnitureTaps(browser) {
  const page = await browser.newPage({ offline: true, locale: 'ja-JP', hasTouch: true, viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  try {
    await page.goto(new URL('../src/index.html', import.meta.url).href);
    const css = await readFile(new URL('../src/style.css', import.meta.url), 'utf8');
    await page.addStyleTag({ content: css.replace(/^@import.*$/m, '') });
    await page.evaluate(() => localStorage.setItem('nekomu.household.v3', JSON.stringify({
      order: Array.from({ length: 100 }, (_, i) => i), count: 1, cats: [], bonds: [],
    })));
    await page.addScriptTag({ content: await bundle(`(${setup.toString()})();`) });
    async function tap(name, mouse = false) {
      const [x, y] = await page.evaluate((name) => window.target(name), name);
      if (mouse) await page.mouse.click(x, y);
      else await page.touchscreen.tap(x, y);
    }
    async function reach(name, mouse = false) {
      await tap(name, mouse);
      return page.evaluate((name) => window.reach(name), name);
    }

    await reach('left', true);
    await reach('right');
    await reach('tower2');
    assert.deepEqual(await reach('tower4'), ['tower3', 'tower4']);
    assert.deepEqual(await reach('tower1'), ['tower3', 'tower2', 'tower1']);
    await reach('wall3');
    await reach('wall4');
    await reach('wall2');
    await reach('floor');

    // Work around the bed, cross the room, then leave both narrow corridors.
    await page.evaluate(() => window.lookDown());
    // The hidden corners of a square cushion must not steal a floor tap
    // beside the round bed. Check the same point with the cushion in place.
    await tap('corner');
    assert.equal(await page.evaluate(() => window.catMode()), 'walk');
    await page.evaluate(() => window.showFinish('tatami'));
    await tap('corner');
    assert.equal(await page.evaluate(() => window.catMode()), 'bedwalk');
    for (const item of ['picnic', 'blanket', 'laptop']) {
      await page.evaluate((item) => window.showFinish(item === 'laptop' ? 'wood' : 'garden', item), item);
      await tap('mat');
      await page.evaluate(() => window.sitOnMat());
      await tap('middle');
      await page.evaluate(() => window.walkTo('middle'));
    }
    for (const name of ['flap', 'behindBed', 'bySofa', 'byPot', 'byWall', 'glass', 'middle']) {
      await tap(name);
      await page.evaluate((name) => window.walkTo(name), name);
    }
    await page.evaluate(() => window.placeTunnel());
    await tap('port');
    await page.evaluate(() => window.checkTunnelPort());
    await tap('tunnel');
    await page.evaluate(() => window.checkTunnelTop());
    await page.evaluate(() => window.resetRoomView());

    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => window.resizeView());
    await reach('right');
    await tap('tower4');
    await page.evaluate(() => window.waitForJump());
    await reach('tower2');
    await page.evaluate(() => window.checkSeats());
    assert.deepEqual(errors, []);
    console.log('checkFurnitureTaps passed.');
  } finally {
    await page.close();
  }
}

function setup() {
  paused = true;
  climate.off = true;
  seed = 44;
  // Deliver actual pointer events, but advance the simulation clock explicitly.
  canvas.addEventListener('pointerup', () => { paused = true; });
  const cat = selected;
  const targets = { left: spots[0], right: spots[1], floor: { top: V(-1.02, 0, -.15) } };
  for (const step of platforms) targets['tower' + (step.level + 1)] = step;
  for (const step of wallSteps) targets['wall' + (step.level + 1)] = step;
  window.resizeView = () => {
    resize();
    view(1);
    scene.updateMatrixWorld(true);
  };
  window.resizeView();
  window.target = (name) => {
    const p = targets[name].top.clone().project(camera);
    return [(p.x + 1) * innerWidth / 2, (1 - p.y) * innerHeight / 2];
  };
  function until(done) {
    for (let i = 0; i < 1800 && !done(); i++) {
      update(1 / 60);
      pose(cat, 1 / 60);
    }
    if (!done()) throw Error('missed destination in ' + cat.mode);
    view(1);
    scene.updateMatrixWorld(true);
  }
  window.waitForJump = () => until(() => cat.mode === 'air' && cat.reserved === platforms[0]);
  const pace = cat.nature;
  window.catMode = () => cat.mode;
  window.showFinish = (finish, item) => {
    if (item) roomLook[matKey(finish)] = item;
    applyFinish(finish);
    window.resizeView();
  };
  window.sitOnMat = () => {
    if (cat.mode !== 'interferewalk' || workArea.owner !== cat) throw Error('missed mat');
    until(() => cat.mode === 'interfere' && t - cat.since >= 0.6);
    if (range(cat.p, workArea.sitPoint) > 0.02 || Math.abs(cat.p.y - workArea.sitY) > 0.001)
      throw Error('cat did not settle on mat');
  };
  window.lookDown = () => {
    wideAngle = 0;
    wideElev = 1.48;
    wideZoom = 1.29;
    resetView = true;
    cat.nature = 0.8;
    targets.corner = { top: bed.localToWorld(V(0.36, 0.14, 0.28)) };
    targets.mat = { top: workArea.sitPoint };
    for (const [name, x, z] of [
      ['flap', -2.91, -2.38], ['behindBed', -1.74, 2.39], ['bySofa', 2.89, -1.30],
      ['byPot', 2.39, 2.39], ['byWall', 2.89, 1.44], ['glass', -0.95, -2.35], ['middle', 0, 0],
    ]) targets[name] = { top: V(x, 0, z) };
    window.resizeView();
  };
  window.placeTunnel = () => {
    const data = addTunnel(homeLayout, roomSize, true);
    installLayout(data, inspectLayout(data));
    targets.port = { top: playTunnel.g.position.clone().setY(0.53) };
    targets.tunnel = { top: tunnelPoint(data.tunnel, tunnelPerch).setY(0.53) };
    window.resizeView();
  };
  window.checkTunnelPort = () => {
    if (cat.tube?.kind !== 'pop') throw Error('missed tap through the tunnel roof');
    until(() => cat.tube?.state === 'pop' && t - cat.tube.since > 1);
    until(() => !cat.tube);
    window.resetRoomView();
    window.lookDown();
  };
  window.checkTunnelTop = () => {
    if (cat.reserved !== playTunnel.spot) throw Error('missed tap on the tunnel roof');
    until(() => cat.mode === 'perch' && cat.place === playTunnel.spot && playTunnel.dent > 0.9);
    installLayout(initialLayout, inspectLayout(initialLayout));
  };
  window.resetRoomView = () => {
    cat.nature = pace;
    focusMode(false);
    resetView = true;
  };
  window.walkTo = (name) => {
    const goal = targets[name].top;
    if (cat.mode !== 'walk' || !mark.visible || range(mark.position, goal) > 0.025)
      throw Error('wrong floor marker at ' + name);
    let aroundBed = false;
    until(() => {
      if (!valid(cat.p) || cat.flight || cat.place) throw Error('left the floor on the way to ' + name);
      if (cat.p.x < -2.89 && abs(cat.p.z - bed.position.z) < 0.1) aroundBed = true;
      if (range(cat.p, goal) < 0.06) return true;
      if (cat.mode !== 'walk' || range(cat.goal, goal) > 0.025) throw Error('lost destination ' + name);
      return false;
    });
    if ((name === 'behindBed' || name === 'bySofa') && !aroundBed) throw Error('cut across the bed');
  };
  window.reach = (name) => {
    const goal = targets[name];
    const path = [];
    let last = cat.place;
    if (name !== 'floor' && (!mark.visible || mark.position.distanceTo(goal.top) > .01))
      throw Error('wrong tap marker for ' + name);
    until(() => {
      if (cat.place && cat.place !== last) {
        last = cat.place;
        path.push(Object.keys(targets).find((key) => targets[key] === last));
      }
      if (name === 'floor') return cat.mode === 'walk' && !cat.place && range(cat.goal, goal.top) < .04;
      const top = goal.route && goal === goal.route.at(-1);
      return cat.place === goal && !cat.flight && cat.mode === (top ? 'highNap' : 'perch');
    });
    if (cat !== selected || !overview || cat.stepGoal || cat.reserved) throw Error('stale tap or changed selection');
    return path;
  };
  window.checkSeats = () => {
    count(3);
    const a = addCat(false), b = addCat(false);
    a.reserved = spots[0];
    b.place = spots[1];
    const mode = cat.mode;
    doAction('sofa', spots[0]);
    if (cat.mode !== mode || cat.flight || cat.queue || !$('toast').textContent.includes('満席'))
      throw Error('full sofa interrupted a perch');
    b.place = null;
    doAction('sofa', spots[0]);
    if (mark.position.distanceTo(spots[1].top) > .01) throw Error('missed alternate seat');
  };
}
