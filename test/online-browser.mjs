import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import test from 'node:test';
import { chromium } from 'playwright-core';
import worker from '../server/worker.js';
import { database } from './d1.mjs';
import { bundle } from '../scripts/bundle.mjs';

const primary = 'https://nekomu.pet';
const old = 'https://espresso3389.github.io/nekomu/';
const html = file => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8');
const order = Array.from({length:100},(_,i) => 99-i);
const home = {
  count: 23, order, bonds:[[99,98,0.2],[98,71,-0.3]],
  cats:order.map(id => ({id, coat:id, name:'Test'+id, temper:'lively', build:'regular', face:'classic'})),
};
Object.assign(home.cats[0],{name:'テスト移行',collar:'red',bell:true,
  favorite:{itemId:'toy-test', kind:'bunny', side:1, outfit:7}});

async function setup(t, occupied = false, {env,room} = database(t)) {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',args:['--enable-unsafe-swiftshader']});
  t.after(() => browser.close());
  const context = await browser.newContext({locale:'ja-JP', viewport:{width:390,height:844}});
  await context.addInitScript(({home,occupied,primary}) => {
    if (occupied && location.origin === primary && !localStorage.getItem('nekomu.household.v3'))
      localStorage.setItem('nekomu.household.v3',JSON.stringify({...home,count:1,owned:1}));
  },{home,occupied,primary});
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  const errors = [], actions = [];
  page.on('pageerror',error => errors.push(error.message));
  page.on('response',async res => {
    const url = new URL(res.url());
    if (!url.pathname.startsWith('/api/')) return;
    actions.push([url.pathname.split('/').pop(),res.status()]);
  });
  page.on('request', req => {
    if (/ticket=|Bearer%20|token=/i.test(req.url().split('#')[0])) errors.push('credential in network URL');
  });
  await page.route('**/*',async route => {
    const req = route.request(), url = new URL(req.url());
    const send = body => route.fulfill({contentType:'text/html',body});
    if (req.url().startsWith(old)) return send(html('redirect/'+(url.pathname.endsWith('/notes/') ? 'notes/' : '')+'index.html'));
    if (url.origin !== primary) return route.abort();
    if (url.pathname === '/') return send(room ?? html('cloud/index.html'));
    if (url.pathname === '/stats/') return send(html('cloud/stats/index.html'));
    if (['/privacy/','/desktop/'].includes(url.pathname)) return send(html('cloud'+url.pathname+'index.html'));
    if (['/desktop/preview.mp4','/desktop/preview.jpg'].includes(url.pathname))
      return route.fulfill({path:'dist/cloud'+url.pathname});
    if (['/stats/stats.css','/stats/stats.js','/notes/notes.css'].includes(url.pathname))
      return route.fulfill({contentType:url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript',
        body:html('cloud'+url.pathname)});
    if (url.pathname.startsWith('/notes')) return send('<p>notes</p>');
    if (!url.pathname.startsWith('/api/')) return route.abort();
    const response = await worker.fetch(new Request(url,{
      method:req.method(),headers:await req.allHeaders(),body:req.postData() ?? undefined,
    }),env);
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  });
  return {page, errors, actions, context};
}

test('the stats page lists only opted-in homes and clears private details even offline', async t => {
  const db = database(t);
  db.env.ADMIN_TOKEN = 'local-stats-test';
  const {page,errors} = await setup(t,true,db);
  await page.goto(primary);
  await menu(page);
  assert.equal(await page.isChecked('#publicHome'),false);
  const href = await page.getAttribute('.homeStatsLink','href');
  assert.equal(href,'/stats/');
  const response = page.waitForResponse(r=>r.url().endsWith('/homes/public'));
  await page.check('#publicHome');
  assert.ok((await response).ok());
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('nekomu.device.v1'))?.revision > 0);
  db.sql.prepare('INSERT INTO owners (id,created,snapshot) VALUES (?,?,?)')
    .run('private-home',1,JSON.stringify({household:{order:[0],cats:[{id:0,name:'PrivateKitty'}]}}));
  const now = Math.floor(Date.now()/1000);
  db.sql.prepare("INSERT INTO play_sessions VALUES ('private-home',?,?,?)")
    .run(now-1200,now-300,7200);
  db.sql.prepare("INSERT INTO play_sessions VALUES ('private-home',?,?,?)")
    .run(now-100,now-75,8100);
  await page.goto(primary+href);
  await page.locator('#publicHomesGrid .cat-chip').first().waitFor({timeout:5000});
  assert.deepEqual(await page.locator('#publicHomesGrid .cat-chip').allTextContents(),['テスト移行']);
  assert.ok(await page.isHidden('#adminSection'));
  assert.equal(await page.locator('.playtime').count(),0);
  assert.ok(!(await page.textContent('body')).includes('PrivateKitty'));
  for (const [width,height] of [[360,640],[390,844],[667,375],[780,800],[960,800],[1280,800]]) {
    await page.setViewportSize({width,height});
    for (const lang of ['ja','en']) {
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),lang+' '+width);
      await page.click('#langBtn');
    }
  }
  await page.click('#adminBtn');
  assert.ok(await page.isHidden('#adminClear'));
  await page.fill('#adminToken',db.env.ADMIN_TOKEN);
  await page.click('#adminForm button[type=submit]');
  await page.locator('#adminHomesBody').getByText('PrivateKitty').waitFor({timeout:5000});
  const row = page.locator('#adminHomesBody tr').filter({hasText:'PrivateKitty'});
  assert.deepEqual(await row.locator('dt').allTextContents(),['累計','前回','過去24時間']);
  assert.deepEqual(await row.locator('dd').allTextContents(),['2時間15分','25秒','15分']);
  for (const sort of ['total','last','past24h']) {
    await page.selectOption('#homeSort',sort);
    assert.match(await page.locator('#adminHomesBody tr').first().innerText(),/PrivateKitty/);
  }
  await page.click('#langBtn');
  assert.deepEqual(await row.locator('dd').allTextContents(),['2h 15m','25s','15m']);
  await page.setViewportSize({width:360,height:640});
  for (const lang of ['en','ja']) {
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),lang);
    await page.click('#langBtn');
  }
  await page.route('**/api/v1/stats',route=>route.abort());
  await page.click('#adminClear');
  await page.locator('#errorBanner').waitFor({timeout:5000});
  assert.ok(await page.isHidden('#adminSection'));
  assert.equal(await page.locator('.playtime').count(),0);
  assert.ok(!(await page.textContent('body')).includes('PrivateKitty'));
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('nekomu.stats.admin')),null);
  assert.deepEqual(errors,[]);
});

test('a stray can join the family, visit another open home and be called back', async t => {
  const db = database(t);
  const a = await setup(t,false,db);
  const b = await setup(t,false,db);
  const page = a.page, host = b.page;
  const pulse = async p => {
    const response = p.waitForResponse(r=>r.url().endsWith('/visits') && r.ok());
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    return (await response).json();
  };
  // Control only the local decision to walk. The separate rig scenario
  // exercises eligibility and weighting with the real cats and needs.
  await page.addInitScript(()=>{
    window.addEventListener('nekomu:connect',e=>{
      const connect = e.detail.connect;
      e.detail.connect = ui => connect({...ui,
        strollCandidate: (out,nearby)=>nearby && !out.length ? window.walker : undefined,
        readyForTrip: cat=>cat === window.walker,
      });
    },true);
  });
  await Promise.all([page.goto(primary),host.goto(primary)]);
  await page.click('#pause');
  await page.evaluate(()=>document.getElementById('plus').click());
  await page.click('#pickCat');
  assert.equal(await page.locator('#roomCats [data-profile]').count(),5);
  const id = Number(await page.locator('#roomCats [aria-pressed=true]').getAttribute('data-room-cat'));
  await page.click('[data-profile="'+id+'"]');
  const alias = await page.inputValue('#petName');
  await page.click('#welcomePet');
  await page.fill('#petName','おはぎ');
  await page.click('[data-collar="green"]');
  await page.click('#petBell');
  assert.ok(await page.isHidden('#takeWalk'));
  await page.click('#savePets');
  const local = await page.evaluate(()=>JSON.parse(localStorage.getItem('nekomu.household.v3')));
  assert.equal(local.count,6);
  assert.equal(local.owned,1);
  assert.equal(local.order[0],id);
  await page.reload();
  await host.waitForFunction(()=>localStorage.getItem('nekomu.device.v1'));
  await pulse(host);
  const go = page.waitForResponse(r=>r.url().endsWith('/visits/go'));
  await page.evaluate(id=>{
    window.walker = id;
    const now = performance.now.bind(performance);
    performance.now = () => now()+20000;
  },id);
  await pulse(page);
  assert.equal((await go).status(),200);
  await page.click('#pickCat');
  const away = page.locator('[data-room-cat="'+id+'"]');
  await away.filter({hasText:'お出かけ中'}).waitFor();
  assert.equal(await away.locator('[data-cat-kind]').innerText(),'うちの猫');
  assert.equal(await away.count(),1);
  assert.equal(await page.innerText('#listCount'),'6匹');
  await page.click('[data-profile="'+id+'"]');
  await page.locator('#takeWalk').waitFor();
  assert.ok(await page.isDisabled('#sendOut'));
  assert.equal(await page.innerText('#number'),'6匹');
  assert.ok(await page.locator('#outing').evaluate(el=>el.scrollWidth <= el.clientWidth+1));
  assert.ok(db.sql.prepare('SELECT host FROM trips').get().host);
  db.sql.exec('UPDATE trips SET arrive_at=started');
  const seen = await pulse(host);
  const profile = seen.guests[0].profile;
  assert.equal(profile.name,undefined);
  assert.deepEqual(profile.marking,local.cats[id].marking);
  assert.equal(profile.collar,'green');
  assert.ok(profile.bell);
  await host.waitForFunction(()=>document.getElementById('traffic').hidden === false);
  await host.waitForFunction(()=>document.getElementById('traffic').hidden);
  assert.equal(await host.innerText('#number'),'5匹');
  await host.click('#prev');
  assert.equal(await host.innerText('#name'),alias);
  await host.locator('#state').filter({hasText:'よその猫'}).waitFor({timeout:4000});
  await host.click('#pickCat');
  assert.equal(await host.innerText('#listCount'),'6匹');
  assert.equal(await host.innerText('#roomCats [aria-pressed=true] [data-cat-kind]'),'よその猫');
  assert.equal(await host.locator('#roomCats [data-cat-kind="stray"]').count(),5);
  await host.click('#roomCats [aria-pressed=true] + [data-profile]');
  assert.equal(await host.innerText('#journalName'),alias);
  assert.match(await host.innerText('#petInfo'),/よその猫/);
  for (const control of ['#welcomePet','#petAccessories','#sendOut','#journalToggle','#savePets'])
    assert.ok(await host.isHidden(control));
  await host.click('#cancelPets');
  await page.click('#takeWalk');
  await page.waitForFunction(()=>document.getElementById('tripNote').textContent.includes('もうすぐ'));
  db.sql.exec('UPDATE trips SET home_at=started+1');
  await pulse(page);
  await page.waitForFunction(()=>document.getElementById('tripNote').textContent.includes('今日は'));
  assert.ok(await page.isHidden('#takeWalk'));
  assert.equal((await pulse(host)).guests.length,0);
  assert.deepEqual([...a.errors,...b.errors],[]);
});

// Exercise the actual door, jaw and toy pool. Only the test build exposes
// the private simulation clock so a visit does not take a real hour.
function toyRig() {
  paused = true;
  climate.off = true;
  function step() {
    update(1/60);
    for (const c of cats) pose(c,1/60);
    posePlush();
  }
  function until(done) {
    for (let i=0;i<2400 && !done();i++) step();
    if (!done()) throw Error('door timeout '+cats.map(c=>c.mode));
  }
  window.toys = {
    empty() { until(()=>!cats.length); },
    pick() {
      until(()=>cats.length===2 && !passenger);
      const c = cats.find(cat=>guestOf(cat.id));
      const resident = cats.find(cat=>isOurs(cat.id));
      if (canTakeToy(c,resident.favoritePlush)) throw Error('favorite exposed');
      disconnect(c);
      c.p.set(0,0,0);
      c.dir = c.heading = 0;
      const p = dropPlushFromSky('fish');
      p.falling = p.skyDrop = false;
      p.root.position.set(0,p.height,plushReach*c.size);
      p.root.quaternion.copy(p.floorQ);
      if (!claimDroppedPlushFor(c)) throw Error('no pickup');
      until(()=>c.mode==='plushPick' && plushBiteAge(c)>1.52);
      // Pick the branch where the visitor decides to take this particular toy.
      t=p.biteAt+1.57;
      while (motionRandom(c)()>.4) seed=nextSeed(seed);
      plushTick(c,t-c.since);
      pose(c,1/60);
      posePlush();
      if (c.parcel!==p || p.root.position.distanceTo(plushGrip(c))>.001) throw Error('missed the toy');
      return {itemId:p.itemId,outfit:p.outfit};
    },
    leaving() { return !guestCats.size; },
    exit() {
      until(()=>cats.length===1);
      return plushPool.filter(p=>p.root.visible).map(p=>p.itemId);
    },
    received() {
      until(()=>passenger?.mode==='enter');
      const c = passenger, p = c.plush;
      if (!p || p.root.position.distanceTo(plushGrip(c))>.001) throw Error('empty mouth');
      until(()=>c.mode==='carry');
      if (c.favoritePlush===p) throw Error('overwrote favorite');
      return {itemId:p.itemId,outfit:p.outfit};
    },
    count() { return plushPool.filter(p=>p.root.visible).length; },
    outfits() { return plushPool.filter(p=>p.root.visible && p.kind==='fish').map(p=>p.outfit); },
  };
}

test('a visitor carries the same toy through both doors and it stays in the collection',async t=>{
  const db = database(t);
  const js = await bundle('('+toyRig.toString()+')()');
  db.room = html('cloud/index.html').replace(/<script>\/\*[\s\S]*?<\/script>/,
    ()=>'<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script>');
  let now = Date.now();
  t.mock.method(Date,'now',()=>now);
  const {page,errors} = await setup(t,true,db);
  const {page:host,errors:hostErrors} = await setup(t,true,db);
  const pulse = async p => {
    const response = p.waitForResponse(r=>r.url().endsWith('/visits') && r.ok());
    await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
    await response;
  };
  await Promise.all([page,host].map(async p=>{
    await p.goto(primary);
    await p.waitForFunction(()=>window.toys && JSON.parse(localStorage.getItem('nekomu.device.v1'))?.revision);
  }));
  await pulse(host);
  await page.evaluate(async()=>{
    const d = JSON.parse(localStorage.getItem('nekomu.device.v1'));
    const r = await fetch('/api/v1/visits/go',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({visible:true,cat:99,revision:d.revision})});
    if (!r.ok) throw Error('start failed');
  });
  now+=12000;
  await pulse(page);
  await page.waitForFunction(()=>document.getElementById('traffic').hidden===false);
  await page.evaluate(()=>toys.empty());
  await pulse(host);
  await host.waitForFunction(()=>document.getElementById('traffic').hidden===false);
  const toy = await host.evaluate(()=>toys.pick());
  await host.waitForFunction(()=>toys.leaving());
  assert.deepEqual(await host.evaluate(()=>toys.exit()),['toy-test']);
  now+=11000;
  await pulse(page);
  await page.waitForFunction(()=>document.getElementById('toast').textContent.includes('持ち帰りました'));
  assert.deepEqual(await page.evaluate(()=>toys.received()),toy);
  await pulse(page);
  await page.reload();
  await page.waitForFunction(()=>document.getElementById('showSouvenirs'));
  await page.evaluate(()=>document.getElementById('showSouvenirs').click());
  const row = page.locator('#souvenirs span');
  await row.waitFor();
  assert.match(await row.innerText(),/さかな/);
  for (const [width,height] of [[1280,800],[960,800],[780,800],[390,844],[360,640],[667,375]]) {
    await page.setViewportSize({width,height});
    assert.ok(await page.locator('#souvenirs').evaluate(d=>d.scrollWidth<=d.clientWidth+1));
  }
  await row.click();
  assert.equal(await page.evaluate(()=>toys.count()),2);
  await host.click('#more');
  await host.locator('details:has(#toyAmount) summary').click();
  await host.selectOption('#toyAmount','10');
  await host.click('#fish');
  const outfits = await host.evaluate(()=>toys.outfits());
  assert.equal(outfits.length,10);
  assert.equal(new Set(outfits).size,10);
  assert.deepEqual([...errors,...hostErrors],[]);
});

async function authenticator({page,context}) {
  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');
  const {authenticatorId} = await cdp.send('WebAuthn.addVirtualAuthenticator',{options:{
    protocol:'ctap2',transport:'internal',hasResidentKey:true,hasUserVerification:true,
    isUserVerified:true,automaticPresenceSimulation:true,
  }});
  return {
    async credentials() { return (await cdp.send('WebAuthn.getCredentials',{authenticatorId})).credentials; },
    async add(credential) { await cdp.send('WebAuthn.addCredential',{authenticatorId,credential}); },
    async clear() { await cdp.send('WebAuthn.clearCredentials',{authenticatorId}); },
  };
}

async function menu(page) {
  await page.click('#pickCat');
  await page.locator('#manageHomes').click();
  await page.locator('#recallCats').waitFor({timeout:10000});
}
const metadata = page => page.evaluate(() => JSON.parse(localStorage.getItem('nekomu.device.v1')));
async function switchPage(page,id) {
  await Promise.all([page.waitForEvent('domcontentloaded',{timeout:15000}),page.locator('#'+id).click()]);
}

test('the standalone file and self-hosted static site never contact a server for play', async t => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',args:['--enable-unsafe-swiftshader']});
  t.after(() => browser.close());
  for (const url of [new URL('../dist/nekomu.html',import.meta.url).href,'https://example.org/cats/']) {
    const page = await browser.newPage({locale:'ja-JP'});
    const requests = [];
    await page.route('https://**/*',route=>{
      const request = route.request();
      if (request.url()===url) return route.fulfill({contentType:'text/html',body:html('site/index.html')});
      if (new URL(request.url()).pathname.startsWith('/cats/favicon.')) return route.fulfill({status:204});
      requests.push(request.url());
      return route.abort();
    });
    await page.goto(url);
    await page.click('#pickCat');
    await page.locator('#roomCats [data-profile]').first().click();
    assert.equal(await page.locator('#manageHomes').count(),0);
    assert.equal(await page.locator('a[href^="/desktop/"]').count(),0);
    await page.click('#welcomePet');
    await page.locator('#petName').fill('ローカル');
    await page.locator('#savePets').click();
    await page.reload();
    assert.ok(await page.evaluate(()=>localStorage.getItem('nekomu.household.v3').includes('ローカル')));
    assert.equal(await metadata(page),null);
    assert.deepEqual(requests,[]);
    await page.close();
  }
});

test('passkeys let a second device view a home and explicitly take over writes', async t => {
  const shared = database(t);
  const a = await setup(t,true,shared), b = await setup(t,false,shared);
  const phone = await authenticator(a), laptop = await authenticator(b);
  await a.page.goto(primary+'/',{waitUntil:'domcontentloaded'});
  await menu(a.page);
  assert.equal(await a.page.innerText('#manageHomes'),'サインイン');
  assert.equal(await a.page.innerText('#homesTitle'),'サインイン');
  assert.match(await a.page.innerText('#homePanel'),/うちの猫とお部屋を呼び出せます/);
  assert.match(await a.page.innerText('#homePanel'),/サインインは任意です。氏名やメールアドレスは不要/);
  assert.equal(await a.page.innerText('#recallCats'),'パスキーでサインイン');
  assert.match(await a.page.innerText('#registerCats'),/パスキーを作成/);
  await a.page.click('#homePanel summary');
  const disclosure = await a.page.innerText('#homePanel details');
  assert.match(disclosure,/サインインしなくても.*部屋の設定.*お出かけ.*おみやげ/);
  assert.match(disclosure,/ブラウザー.*公開鍵/);
  assert.equal((await phone.credentials()).length,0);
  for (const [width,height] of [[1280,800],[960,800],[780,800],[390,844],[360,640],[667,375]]) {
    await a.page.setViewportSize({width,height});
    assert.ok(await a.page.evaluate(()=>['catPicker','homePanel'].every(id=>{
      const el = document.getElementById(id);
      return el.scrollWidth <= el.clientWidth+1 && el.getBoundingClientRect().width <= innerWidth;
    })),String(width));
  }
  await a.page.click('#homePanel summary');
  await a.page.locator('#registerCats').click();
  await a.page.getByRole('heading',{name:'サインイン中'}).waitFor({timeout:10000});
  assert.equal(await a.page.innerText('#manageHomes'),'サインイン中');
  assert.equal(await a.page.innerText('#recallCats'),'別のパスキーでサインイン');
  assert.ok(await a.page.isHidden('#registerCats'));
  const original = await metadata(a.page);
  assert.equal(original.role,'playing');
  const [credential] = await phone.credentials();
  assert.equal(credential.rpId,'nekomu.pet');
  await b.page.goto(primary+'/',{waitUntil:'domcontentloaded'});
  await menu(b.page);
  await b.page.locator('#registerCats').click();
  await b.page.getByRole('heading',{name:'サインイン中'}).waitFor({timeout:10000});
  const second = await metadata(b.page);
  assert.notEqual(second.owner,original.owner);
  assert.equal(shared.sql.prepare('SELECT count(*) AS n FROM passkeys').get().n,2);
  // Select the phone credential on this simulated second device.
  await laptop.clear();
  await laptop.add(credential);
  await b.page.locator('#recallCats').click();
  await b.page.locator('#openIncoming').waitFor({timeout:10000});
  assert.match(await b.page.innerText('#homePanel'),/どちらの家もこのブラウザーに残り/);
  await switchPage(b.page,'openIncoming');
  assert.equal((await metadata(b.page)).owner,original.owner);
  assert.equal((await metadata(b.page)).role,'watching');
  const before = await b.page.evaluate(()=>localStorage.getItem('nekomu.household.v3'));
  await b.page.evaluate(()=>document.getElementById('plus').click());
  assert.equal(await b.page.evaluate(()=>localStorage.getItem('nekomu.household.v3')),before);
  const tryWrite = page => page.evaluate(async () => {
    const {owner,revision} = JSON.parse(localStorage.getItem('nekomu.device.v1'));
    const headers={'Content-Type':'application/json','X-Nekomu-Home':owner};
    const {data} = await (await fetch('/api/v1/read',{method:'POST',headers,body:'{}'})).json();
    data.household.cats[0].name='別端末';
    return (await fetch('/api/v1/home',{method:'PUT',headers,body:JSON.stringify({revision,data})})).status;
  });
  assert.equal(await tryWrite(b.page),409);
  await menu(b.page);
  assert.equal(await b.page.innerText('#manageHomes'),'サインイン中');
  assert.match(await b.page.innerText('#homePanel'),/見守り中/);
  await switchPage(b.page,'resumeHere');
  assert.equal((await metadata(b.page)).role,'playing');
  assert.equal(await tryWrite(a.page),409);
  assert.equal(await tryWrite(b.page),200);
  await menu(b.page);
  await b.page.locator('#home-'+second.owner).click();
  await switchPage(b.page,'openIncoming');
  assert.equal((await metadata(b.page)).owner,second.owner);
  await b.page.waitForFunction(()=>document.getElementById('manageHomes'));
  assert.deepEqual([...a.errors,...b.errors],[]);
  await a.context.close();
  await b.context.close();
});

test('the owner compares a number before a desktop cat is let out',async t => {
  const db = database(t);
  const key = '00f4240a' + 'b'.repeat(56);
  const a = await setup(t,true,db);
  const page = a.page;
  await page.goto(primary+'/#desktop='+key);
  await page.locator('#allowDesktop').waitFor();
  assert.equal(await page.innerText('#desktopCode'),'000 010');
  assert.ok(!page.url().includes(key));
  for (const [width,height] of [[360,640],[667,375],[1280,800]]) {
    await page.setViewportSize({width,height});
    assert.ok(await page.evaluate(()=>{ const p=document.getElementById('homePanel'); return p.scrollWidth <= p.clientWidth; }),'overflow '+width);
  }
  await page.click('#refuseDesktop');
  await page.reload();
  await page.waitForFunction(()=>document.getElementById('manageHomes'));
  assert.ok(await page.isHidden('#homePanel'));
  assert.equal(db.sql.prepare('SELECT count(*) AS n FROM desktops').get().n,0);
  await page.goto('about:blank');
  await page.goto(primary+'/#desktop='+key);
  await page.click('#allowDesktop');
  await page.locator('#homePanel .homeActive').waitFor();
  assert.equal(db.sql.prepare('SELECT token_hash FROM desktops').get().token_hash,key);
  await page.click('.homeClose');
  await menu(page);
  await page.click('#stopDesktops');
  await page.waitForFunction(() => document.activeElement.id === 'keepDesktops');
  assert.match(await page.innerText('#homePanel'),/1台.*おうちや猫は残ります/);
  for (const [width,height] of [[360,640],[667,375],[1280,800]]) {
    await page.setViewportSize({width,height});
    assert.ok(await page.locator('#homePanel').evaluate(p => p.scrollWidth <= p.clientWidth),'overflow '+width);
  }
  await page.keyboard.press('Enter');
  await page.locator('#stopDesktops').waitFor();
  assert.equal(db.sql.prepare('SELECT token_hash FROM desktops').get().token_hash,key);
  await page.click('#stopDesktops');
  await page.click('#disconnectDesktops');
  await page.locator('#disconnectDesktops').waitFor({state:'detached'});
  assert.ok(await page.isHidden('#stopDesktops'));
  assert.equal(db.sql.prepare('SELECT count(*) AS n FROM desktops').get().n,0);
  // With no cat of one's own yet, the request waits for an adoption.
  const b = await setup(t,false,db);
  await b.page.goto(primary+'/#desktop='+key);
  await b.page.locator('#homePanel p').first().waitFor();
  assert.ok(await b.page.isHidden('#allowDesktop'));
  assert.ok(await b.page.isVisible('#recallCats'));
  assert.deepEqual([...a.errors,...b.errors],[]);
});

test('GitHub Pages forwards to the game and notes without moving storage or credentials',async t => {
  const {page,actions,errors} = await setup(t);
  for (const path of ['index.html','notes/index.html','notes/media/walk.html','404.html']) {
    assert.doesNotMatch(html('redirect/'+path), /localStorage|sessionStorage|fetch\(|cookie|\/api\//i);
  }
  await page.addInitScript(old=>{
    if (location.href.startsWith(old)) localStorage.setItem('nekomu.household.v2','old');
  },old);
  await page.goto(old+'notes/?lang=ja&private=ignored#J01');
  await page.waitForURL(primary+'/notes/?lang=ja#J01');
  assert.deepEqual(actions,[]);
  await page.goto(old+'?lang=ja&private=ignored');
  await page.waitForURL(primary+'/?lang=ja');
  assert.equal(await page.getAttribute('.guideLinks a[href^="/desktop/"]','href'),'/desktop/#ja');
  await page.click('#pickCat');
  assert.equal(await page.innerText('#listCount'),'5匹');
  await page.locator('#roomCats [data-profile]').first().click();
  assert.ok(await page.isVisible('#welcomePet'));
  assert.deepEqual(errors,[]);
});

test('the desktop shortcut can be dismissed without losing the link in the cat list',async t => {
  const {page,context,errors} = await setup(t);
  await page.emulateMedia({reducedMotion:'reduce'});
  const shortcut = page.locator('.desktopShortcut');
  const invite = page.locator('#catPicker .desktopInvite');
  await page.setViewportSize({width:1120,height:800});
  await page.goto(primary+'/?lang=ja');
  await shortcut.waitFor();
  assert.equal(await shortcut.locator('a').getAttribute('href'),'/desktop/#ja');
  assert.ok((await shortcut.boundingBox()).x > (await page.locator('nav').evaluate(n=>n.getBoundingClientRect().right)));
  await page.keyboard.press('h');
  await shortcut.waitFor({state:'hidden'});
  await page.keyboard.press('h');
  await shortcut.waitFor();
  await page.click('#more');
  assert.ok(await shortcut.isHidden());
  await page.click('#more');
  await page.click('#pickCat');
  assert.ok(await shortcut.isHidden());
  for (const [width,height] of [[1280,800],[960,800],[780,800],[390,844],[360,640],[667,375]]) {
    await page.setViewportSize({width,height});
    assert.ok(await invite.isVisible());
    assert.ok(await invite.evaluate(a=>a.scrollWidth <= a.clientWidth &&
      a.getBoundingClientRect().bottom < document.querySelector('nav').getBoundingClientRect().top), 'cat list '+width);
  }
  await page.click('#foldCats');
  assert.ok(await shortcut.isHidden());
  await page.setViewportSize({width:1280,height:800});
  await shortcut.locator('button').click();
  await page.goto(primary+'/?lang=en');
  await page.click('#pickCat');
  await invite.waitFor();
  assert.equal(await shortcut.count(),0);
  assert.match(await invite.innerText(),/Windows · macOS/);
  assert.equal(await invite.getAttribute('href'),'/desktop/#en');
  await context.route('**/*',route=>{
    const url = route.request().url();
    if (url===primary+'/desktop/') return route.fulfill({contentType:'text/html',body:html('cloud/desktop/index.html')});
    if (url===primary+'/notes/notes.css') return route.fulfill({contentType:'text/css',body:html('cloud/notes/notes.css')});
    return route.abort();
  });
  const [tab] = await Promise.all([page.waitForEvent('popup'),invite.click()]);
  await tab.waitForURL(primary+'/desktop/#en');
  assert.ok(await tab.locator('#en .downloadItem[data-platform="windows"] .download').isVisible());
  assert.ok(await tab.locator('#en .downloadItem[data-platform="macos"] .download').isVisible());
  assert.equal(await tab.evaluate(()=>window.opener),null);
  assert.deepEqual(errors,[]);
});

test('a cat leaves for the desktop and comes home on time without a connection',async t => {
  const db = database(t);
  const {page,errors} = await setup(t,true,db);
  await page.goto(primary);
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('nekomu.device.v1'))?.revision > 0);
  const {owner} = await metadata(page);
  const row = page.locator('[data-room-cat="99"]');
  await page.click('#pickCat');
  await row.waitFor();
  assert.doesNotMatch(await row.innerText(),/お出かけ中/);
  const now = Math.floor(Date.now()/1000);
  db.sql.prepare('INSERT INTO desktops(token_hash,home,created,seen,cat,plan,plan_until) VALUES (?,?,?,?,?,?,?)')
    .run('a'.repeat(64),owner,now,now,99,JSON.stringify([[now+28,now+50]]),now+50);
  await page.waitForResponse(async r=>r.url().endsWith('/visits') && (await r.json()).desktop?.length);
  await page.context().setOffline(true);
  await page.route('**/api/**',route => route.abort());
  assert.doesNotMatch(await row.innerText(),/お出かけ中/);
  await row.filter({hasText:'お出かけ中'}).waitFor();
  await page.click('[data-profile="99"]');
  assert.ok(Date.now()/1000 >= now+27);
  await page.locator('#tripNote').filter({hasText:'デスクトップにおでかけ中'}).waitFor();
  assert.ok(await page.isHidden('#takeWalk'));
  assert.ok(await page.locator('#outing').evaluate(el=>el.scrollWidth <= el.clientWidth+1));
  await page.locator('#tripNote').filter({hasText:'もうすぐ帰ります'}).waitFor();
  await page.locator('#tripNote').filter({hasText:'気が向くと'}).waitFor();
  assert.ok(Date.now()/1000 >= now+49);
  assert.deepEqual(errors,[]);
});

test('an owner deletes a home and a stale copy elsewhere goes too',async t => {
  const db = database(t);
  const {page,errors} = await setup(t,false,db);
  await page.goto(primary);
  await page.waitForFunction(()=>localStorage.getItem('nekomu.device.v1'));
  await page.evaluate(home=>localStorage.setItem('nekomu.household.v3',JSON.stringify({...home,count:1,owned:1})),home);
  await page.reload();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('nekomu.device.v1'))?.revision > 0);
  const {owner} = await metadata(page);
  const stale = await page.evaluate(()=>({...localStorage}));
  await menu(page);
  await page.click('#homePanel summary');
  assert.equal(await page.getAttribute('#homePanel details a','href'),'/privacy/');
  await page.click('#deleteHome');
  assert.ok(await page.isDisabled('#deleteNow'));
  for (const [width,height] of [[360,640],[667,375],[1280,800]]) {
    await page.setViewportSize({width,height});
    assert.ok(await page.evaluate(()=>{ const p=document.getElementById('homePanel'); return p.scrollWidth <= p.clientWidth; }),'overflow '+width);
  }
  if (process.env.SHOT) await page.locator('#homePanel').screenshot({path:process.env.SHOT});
  await page.click('#keepHome');
  await page.locator('#deleteHome').click();
  await page.check('#deleteSure');
  await switchPage(page,'deleteNow');
  await page.waitForFunction(old=>{ const d=JSON.parse(localStorage.getItem('nekomu.device.v1')); return d && d.owner !== old; },owner);
  assert.equal(db.sql.prepare('SELECT count(*) n FROM owners WHERE id=?').get(owner).n,0);
  assert.ok(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes('テスト移行'));
  // Put back what another browser would still have.
  await page.evaluate(values=>{ localStorage.clear(); Object.assign(localStorage,values); },stale);
  await page.reload();
  await page.waitForFunction(old=>{ const d=JSON.parse(localStorage.getItem('nekomu.device.v1')); return d && d.owner !== old; },owner);
  assert.ok(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes('テスト移行'));
  assert.ok(!JSON.stringify(db.sql.prepare('SELECT snapshot FROM owners').all()).includes('テスト移行'));
  assert.deepEqual(errors,[]);
});

test('ordinary reload bypasses desktop versions previously cached for four hours', async t => {
  // Playwright routing disables the HTTP cache, so serve the page over loopback.
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome'});
  t.after(() => browser.close());
  const page = await browser.newPage();
  let old = true;
  const server = createServer((req, res) => {
    if (req.url === '/desktop/') {
      res.writeHead(200, {'Content-Type':'text/html', 'Cache-Control':'no-store'});
      return res.end(old ? '<!doctype html>' : html('cloud/desktop/index.html'));
    }
    if (['/desktop/update.json','/desktop/update-arm64.json','/desktop/update-macos.json'].includes(req.url)) {
      res.writeHead(200, {'Content-Type':'application/json', 'Cache-Control':old ? 'public, max-age=14400' : 'no-store'});
      return res.end(JSON.stringify({version:old ? '1.0.0' : '1.0.1', size:1234}));
    }
    res.writeHead(204).end();
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  await page.goto('http://127.0.0.1:'+server.address().port+'/desktop/');
  const versions = () => page.evaluate(() => Promise.all(['update.json','update-arm64.json','update-macos.json'].map(async path =>
    (await (await fetch(path, {credentials:'omit'})).json()).version)));
  assert.deepEqual(await versions(), ['1.0.0','1.0.0','1.0.0']);
  old = false;
  assert.deepEqual(await versions(), ['1.0.0','1.0.0','1.0.0']);
  await page.reload();
  await page.waitForFunction(() => document.querySelectorAll('#ja .download[href*="?v="]').length === 3);
  for (const file of ['nekomu.msix','nekomu-arm64.msix','nekomu.dmg'])
    assert.equal(await page.locator('#ja .download[href^="'+file+'"]').getAttribute('href'), file+'?v=1.0.1');
});

for (const path of ['/privacy/','/desktop/']) test(path+' shows one language at a time and keeps its links',async t => {
  const {page,errors} = await setup(t,false,database(t));
  if (path === '/desktop/') {
    await page.route('**/desktop/update.json',route=>
      route.fulfill({json:{version:'1.2.3',size:1234000,sha256:'a'.repeat(64)}}));
    await page.route('**/desktop/update-arm64.json',route=>
      route.fulfill({json:{version:'1.2.4',size:2345000,sha256:'c'.repeat(64)}}));
    await page.route('**/desktop/update-macos.json',route=>
      route.fulfill({json:{version:'0.4.5',size:3456000,sha256:'b'.repeat(64)}}));
  }
  const shown = async () => [await page.isVisible('#ja'),await page.isVisible('#en')];
  await page.goto(primary + path + '#ja');
  assert.deepEqual(await shown(),[true,false]);
  if (path === '/desktop/') {
    await page.waitForSelector('#ja .downloadItem[data-platform="windows"] .download[href="nekomu.msix?v=1.2.3"]');
    await page.waitForSelector('#ja .downloadItem[data-platform="windows-arm64"] .download[href="nekomu-arm64.msix?v=1.2.4"]');
    await page.waitForSelector('#ja .downloadItem[data-platform="macos"] .download[href="nekomu.dmg?v=0.4.5"]');
    assert.equal(await page.innerText('#ja .downloadItem[data-platform="windows"] .release'),'v1.2.3 · MSIX · 1.23 MB');
    assert.equal(await page.innerText('#ja .downloadItem[data-platform="windows-arm64"] .release'),'v1.2.4 · MSIX · 2.35 MB');
    assert.equal(await page.innerText('#ja .downloadItem[data-platform="macos"] .release'),'v0.4.5 · DMG · 3.46 MB');
    await page.click('#ja .preview button');
    await page.waitForFunction(()=>document.querySelector('#ja video').currentTime > 0);
  }
  await page.click('header a[href="#en"]');
  assert.deepEqual(await shown(),[false,true]);
  await page.waitForFunction(()=>document.documentElement.lang === 'en');
  if (path === '/desktop/') {
    assert.equal(await page.getAttribute('#en .downloadItem[data-platform="windows"] .download','href'),'nekomu.msix?v=1.2.3');
    assert.equal(await page.getAttribute('#en .downloadItem[data-platform="windows-arm64"] .download','href'),'nekomu-arm64.msix?v=1.2.4');
    assert.equal(await page.getAttribute('#en .downloadItem[data-platform="macos"] .download','href'),'nekomu.dmg?v=0.4.5');
    assert.ok(await page.locator('#ja video').evaluate(video=>video.paused));
  }
  await page.click('#en .toc summary');
  await page.click('.toc a[href="#en-4"]');
  assert.deepEqual(await shown(),[false,true]);
  assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('a[href^="#"]')].filter(a=>!document.querySelector(a.hash)).map(a=>a.hash)),[]);
  for (const [width,height] of [[360,640],[390,844],[667,375],[780,800],[960,800],[1280,800]]) {
    await page.setViewportSize({width,height});
    for (const hash of ['#ja','#en']) {
      await page.goto(primary + path + hash);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth),'overflow '+width+hash);
      if (path === '/desktop/') {
        assert.ok(await page.locator(hash+' .downloadItem[data-platform="windows"] .download').isVisible());
        assert.ok(await page.locator(hash+' .downloadItem[data-platform="windows-arm64"] .download').isVisible());
        assert.ok(await page.locator(hash+' .downloadItem[data-platform="macos"] .download').isVisible());
      }
    }
  }
  if (path === '/desktop/') {
    await page.route('**/desktop/update.json',route=>route.abort());
    await page.route('**/desktop/update-arm64.json',route=>route.fulfill({status:204}));
    await page.route('**/desktop/update-macos.json',route=>route.abort());
    await page.reload();
    assert.equal(await page.getAttribute('#en .downloadItem[data-platform="windows"] .download','href'),'nekomu.msix');
    assert.ok(await page.locator('#en .downloadItem[data-platform="windows-arm64"]').isHidden());
    assert.equal(await page.getAttribute('#en .downloadItem[data-platform="macos"] .download','href'),'nekomu.dmg');
  }
  assert.deepEqual(errors,[]);
});
