import assert from 'node:assert/strict';
import { bundle } from '../scripts/bundle.mjs';

// A real file origin so reload also exercises the browser's storage layer.
// Test hooks exist only in this injected copy of the simulator.
export async function checkHousehold(browser) {
  const page = await browser.newPage({ offline: true, locale: 'ja-JP', viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  const source = await bundle(`
    paused = true;
    climate.off = true;
    window.prepare = ${prepare.toString()};
    window.verify = ${verify.toString()};
    window.snapshot = ${snapshot.toString()};
  `);
  try {
    await page.goto(new URL('../src/index.html', import.meta.url).href);
    const legacy = JSON.stringify({
      order: Array.from({ length: 100 }, (_, i) => i), count: 5, bonds: [],
      cats: [{ id: 3, name: 'しろゆき', coat: 3, temper: 'sleepy',
        favorite: { itemId: 'original', kind: 'fish', side: 0 } }],
    });
    await page.evaluate((data) => localStorage.setItem('nekomu.household.v3', data), legacy);
    await page.addScriptTag({ content: source });
    const before = await page.evaluate(() => window.prepare());
    await page.reload();
    await page.addScriptTag({ content: source });
    assert.deepEqual(await page.evaluate(() => window.snapshot()), before);
    await page.evaluate(() => window.verify());
    assert.deepEqual(errors, []);
    console.log('checkHousehold passed.');
  } finally {
    await page.close();
  }
}

function snapshot() {
  const c = pool[1];
  const p = c.favoritePlush;
  paintPortrait ??= createPortrait();
  paintPortrait(pets[c.id], 1);
  const portrait = $('coatPreview').toDataURL();
  if (!c.marking || JSON.stringify(c.marking) !== JSON.stringify(drawMarking(c.coat, c.marking.seed)))
    throw Error('unexpected V1 recipe');
  if (pool[3].name !== 'しろゆき' || pool[3].marking || pool[3].collar || pool[3].bell ||
      pool[3].favoritePlush.outfit !== 0)
    throw Error('old cat or toy was restyled');
  return {
    portrait, marking: c.marking, collar: c.collar, bell: c.bell,
    order: cats.map((o) => o.id),
    profile: [c.name, c.sex, c.size, c.nature, c.offset, c.pawBias, c.coat, c.face, c.build, c.plump, c.catInterest, habitKey(c)],
    coat: [c.coatUniforms.baseCoat.value.getHex(), c.coatUniforms.catNo.value, c.coatUniforms.pattern.value],
    bond: catAffinity(c, pool[0]),
    favorite: [p.itemId, p.kind, p.side, p.outfit, p.model.getObjectByName('stuffing').visible],
  };
}

function prepare() {
  const [a, b] = cats;
  const half = plushModel('bunny', 9).children[1];
  exposeStuffing(half, 1);
  b.plush = plushPiece('bunny', half, 1);
  keepPlush(b);
  releasePlush(b);
  // A saved family keeps its exact body and coat when accessories change.
  editPet({...pets[1],name:'あまぐり', face:'classic',build:'round',coat:15,
    marking:drawMarking(15,0),temper:'cuddly'});
  $('editCats').click();
  document.querySelector('[data-cat="1"]').click();
  if (!$('petName').readOnly || document.querySelector('[data-face],[data-coat],[data-temper],[data-build]'))
    throw Error('identity can be edited after adoption');
  const saved = $('coatPreview').toDataURL();
  document.querySelector('[data-collar="red"]').click();
  const strap = $('coatPreview').toDataURL();
  $('petBell').click();
  if (strap === saved || $('coatPreview').toDataURL() === strap || b.collar) throw Error('collar preview');
  document.querySelector('[data-collar=""]').click();
  if ($('coatPreview').toDataURL() !== saved || !$('petBell').disabled) throw Error('collar changed fur');
  document.querySelector('[data-collar="green"]').click();
  $('petBell').click();
  $('moveEarlier').click();
  $('savePets').click();
  if (cats[0] !== b || b.name !== 'あまぐり' || b.coatUniforms.pattern.value !== 2 ||
      habitKey(b) !== 'cuddly' || b.face !== 'classic' || b.build !== 'round' || b.plump !== 1 ||
      a.coat !== 0 || a.plump) throw Error('profile change leaked or missed');
  setAffinity(a, b, 0.45);
  nudgeAffinity(b, a, 0.125);
  return window.snapshot();
}

function verify() {
  seed = 799;
  const [b, a, third] = cats;
  const toy = b.favoritePlush;
  const check = (ok, msg) => { if (!ok) throw Error(msg + ' at ' + t); };
  function until(done) {
    for (let i = 0; i < 3000 && !done(); i++) {
      update(1 / 60);
      for (const cat of cats) pose(cat, 1 / 60);
      check(new Set(cats).size === cats.length, 'duplicated cat');
      if (passenger === b) check(b.strap.material.clippingPlanes === doorwayClip &&
        b.charm.material.clippingPlanes === doorwayClip, 'accessories visible past the door');
      check(cats.includes(selected) && isResident(selected), 'lost selection');
    }
    check(done(), 'door stalled');
  }
  check(b.collar === 'green' && b.bell && b.strap.visible && b.charm.visible &&
    b.strap.skeleton === b.model.skeleton && b.charm.skeleton === b.model.skeleton, 'lost collar');
  check(b.marking?.seed === 0 && toy.outfit === 9 && toy.model.userData.outfit === 9, 'lost seed or clothing');
  const clock = t, random = seed, active = selected;
  beginReview('wash');
  const picker = $('reviewCat');
  check(+picker.value === active.id && picker.options[0].text === b.name, 'wrong initial review cat or order');
  seekReview(65);
  review.angle = 1.45;
  review.zoom = 0.8;
  const rig = actors[0].root;
  for (const cat of [b, a, b]) {
    picker.value = cat.id;
    picker.dispatchEvent(new Event('change'));
    const actor = actors[0];
    check(actor.root === rig && actor.root !== cat.root && actor.size === cat.size, 'wrong review rig');
    check(actor.marking === cat.marking && actor.coat === cat.coat && actor.face === cat.face && actor.plump === cat.plump &&
      actor.strap.visible === !!cat.collar && actor.charm.visible === cat.bell, 'wrong review appearance');
    check(review.angle === 1.45 && review.zoom === 0.8 && !review.running && review.at === 65, 'reset review');
  }
  for (const frame of [65, 0, 165]) {
    seekReview(frame);
    showReview(0);
    const actor = actors[0];
    check(actor.coatUniforms.seatPressure.value === (frame ? 1 : 0) &&
      (actor.shadow.position.z < -0.1) === !!frame, 'stale seat or shadow after seeking');
  }
  endReview();
  check(selected === active && clock === t && random === seed && cats[0] === b, 'review changed room state');
  const before = window.snapshot();
  check(b.id === 1 && toy.root.visible && toy.itemId && toy.side === 1, 'lost torn toy');
  check(catAffinity(a, b) === 0.575, 'lost last nudge');
  check(!a.favoritePlush && !third.favoritePlush, 'favorite transferred');
  check(seekFavorite(b, true), 'restored toy is unreachable');
  disconnect(b);
  for (const c of [a, b, third]) act(c, 'wait', 90);
  a.partner = b;
  b.partner = a;
  b.reserved = wallSteps[0];
  third.flock = { kind: 'snuggle', leader: b };
  $('editCats').click();
  for (let i=0;i<4;i++) $('moveLater').click();
  $('savePets').click();
  count(4);
  update(1 / 60);
  check(!a.partner && !b.partner && !b.reserved && !third.flock, 'stale links on exit');
  until(() => cats.length === 4);
  check(!b.root.visible && cats[0] === a && cats[1] === third, 'wrong cat left');
  check(!a.favoritePlush && catAffinity(a, third) === -0.8, 'identity followed array index');
  count(5);
  $('editCats').click();
  document.querySelector('[data-cat="1"]').click();
  $('moveEarlier').click();
  $('savePets').click();
  until(() => residents() === 5);
  check(!b.strap.material.clippingPlanes && !b.charm.material.clippingPlanes, 'clipping after re-entry');
  check(cats[3] === b && b.favoritePlush === toy && !toy.claimedBy, 'lost individual on return');
  check(catAffinity(a, b) === 0.575 && habitKey(b) === 'cuddly', 'changed personality on return');
  check(window.snapshot().portrait === before.portrait && b.marking.seed === 0, 'new markings on return');

  // Replace everyone, then change the desired order during a crossing.
  homeOrder.unshift(...homeOrder.splice(98, 2));
  count(2);
  until(() => passenger?.mode === 'enter');
  [homeOrder[0], homeOrder[1]] = [homeOrder[1], homeOrder[0]];
  count(2);
  until(() => cats.length === 2 && residents() === 2);
  check(cats[0].id === 99 && cats[1].id === 98, 'lost requested order');
  status();
  const previous = selected;
  $('next').click();
  check(selected !== previous && isResident(selected), 'high ID skipped by selection');
  check(!cats.some((c) => c.favoritePlush || c.collar || c.bell), 'newcomer inherited toy or collar');

  const newer = JSON.parse(localStorage.getItem(householdKey));
  newer.cats[1].collar = 'blue';
  localStorage.setItem(householdKey, JSON.stringify(newer));
  saveHousehold();
  check(storageWarning.includes('別のタブ') && localStorage.getItem(householdKey) === JSON.stringify(newer),
    'stale tab overwrote newer appearance');
}

export async function checkRosterUI(browser) {
  const page = await browser.newPage({ offline: true, locale: 'ja-JP', viewport: { width: 360, height: 640 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  try {
    await page.goto(new URL('../dist/nekomu.html', import.meta.url).href);
    assert.equal(await page.title(),'nekomu');
    await page.evaluate(()=>{
      localStorage.setItem('nekomu.household.v2',JSON.stringify({count:100,order:Array.from({length:100},(_,i)=>i),cats:[],bonds:[]}));
      localStorage.setItem('nekomu.journal.v1','{');
    });
    await page.reload();
    assert.equal(await page.innerText('#number'),'5匹');
    await page.click('#pause');
    await page.click('#editCats');
    const portrait = () => page.locator('#coatPreview').evaluate(c=>c.toDataURL());
    const original = await portrait();
    assert.equal(await page.innerText('#petCount'),'0匹');
    assert.equal(await page.locator('#petList .stray').count(),5);
    assert.ok(await page.isHidden('#petAccessories'));
    assert.equal(await page.locator('[data-face],[data-build],[data-coat],[data-temper]').count(),0);
    const id = Number(await page.locator('#petList [aria-pressed=true]').getAttribute('data-cat'));
    await page.click('#welcomePet');
    assert.equal(await portrait(),original);
    assert.equal(await page.getAttribute('[data-collar=""]','aria-pressed'),'true');
    assert.equal(await page.isDisabled('#petBell'),true);
    await page.fill('#petName','キャンセル');
    await page.keyboard.press('Escape');
    await page.click('#editCats');
    assert.equal(await page.innerText('#petCount'),'0匹');
    await page.click('#welcomePet');
    await page.fill('#petName','だいず');
    await page.click('[data-collar="pink"]');
    await page.click('#petBell');
    const chosen = await portrait();
    assert.notEqual(chosen,original);
    await page.click('#turnPet');
    assert.notEqual(chosen,await portrait());
    await page.click('#savePets');
    await page.reload();
    assert.equal(await page.innerText('#number'),'5匹');
    assert.equal(await page.innerText('#name'),'だいず');
    await page.click('#editCats');
    assert.equal(await page.innerText('#petCount'),'1匹');
    assert.equal(await page.locator('#petName').evaluate(el=>el.readOnly),true);
    assert.equal(chosen,await portrait());
    for (const selector of ['[data-collar="pink"]','[data-cat="'+id+'"]','#petBell'])
      assert.equal(await page.getAttribute(selector,'aria-pressed'),'true');
    await page.click('[data-collar="blue"]');
    await page.click('#savePets');
    const valid = await page.evaluate(() => localStorage.getItem('nekomu.household.v3'));
    assert.equal(JSON.parse(valid).cats[id].collar,'blue');
    await page.click('#toggleUI');
    await page.click('#help');
    await page.click('#demo');
    assert.deepEqual(await page.locator('#reviewCat optgroup').evaluateAll(groups =>
      groups.map(g=>[g.label,g.children.length])),[['うちの猫',1],['野良猫',4],['観察用の猫',95]]);
    assert.equal(await page.locator('#reviewCat option:checked').textContent(),'だいず');
    await page.click('#leaveReview');
    const unknown = JSON.parse(valid);
    unknown.cats[id].face = 'future';
    unknown.cats[id].build = 'constructor';
    await page.evaluate(json => localStorage.setItem('nekomu.household.v3', json), JSON.stringify(unknown));
    await page.reload();
    await page.click('#editCats');
    assert.match(await page.innerText('#saveNote'), /上書きしません/);
    await page.click('#savePets');
    assert.equal(await page.evaluate(() => localStorage.getItem('nekomu.household.v3')), JSON.stringify(unknown));
    await page.evaluate(json => localStorage.setItem('nekomu.household.v3', json), valid);
    const future = await page.evaluate(id => {
      const data = JSON.parse(localStorage.getItem('nekomu.household.v3'));
      data.cats[id].marking.version = 99;
      const json = JSON.stringify(data);
      localStorage.setItem('nekomu.household.v3', json);
      return json;
    },id);
    await page.reload();
    await page.click('#editCats');
    assert.match(await page.innerText('#saveNote'), /上書きしません/);
    await page.click('#savePets');
    assert.equal(await page.evaluate(() => localStorage.getItem('nekomu.household.v3')), future);
    await page.evaluate(() => localStorage.setItem('nekomu.household.v3', '{'));
    await page.reload();
    assert.equal(await page.innerText('#number'), '5匹');
    await page.click('#editCats');
    await page.click('#savePets');
    assert.equal(await page.evaluate(() => localStorage.getItem('nekomu.household.v3')), '{');
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', {
      get() { throw new Error('Storage disabled'); },
    }));
    await page.reload();
    await page.click('#editCats');
    await page.click('#welcomePet');
    await page.fill('#petName', 'こまち');
    await page.click('#savePets');
    assert.equal(await page.innerText('#name'), 'こまち');
    assert.match(await page.innerText('#toast'), /保存できない/);
    assert.deepEqual(errors, []);
    console.log('checkRosterUI passed.');
  } finally {
    await page.close();
  }
}
