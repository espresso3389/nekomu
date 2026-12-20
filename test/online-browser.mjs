import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { chromium } from 'playwright-core';
import worker from '../server/worker.js';
import { database } from './d1.mjs';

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

async function setup(t, occupied = false, {env} = database(t)) {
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
    if (url.pathname === '/') return send(html('cloud/index.html'));
    if (url.pathname.startsWith('/notes')) return send('<p>notes</p>');
    if (!url.pathname.startsWith('/api/')) return route.abort();
    const response = await worker.fetch(new Request(url,{
      method:req.method(),headers:await req.allHeaders(),body:req.postData() ?? undefined,
    }),env);
    return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  });
  return {page, errors, actions, context};
}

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
  await page.click('#editCats');
  assert.equal(await page.locator('#petList button.stray').count(),5);
  const id = Number(await page.locator('#petList [aria-pressed=true]').getAttribute('data-cat'));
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
  await page.click('#editCats');
  await page.locator('[data-cat="'+id+'"]').click();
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
  await page.click('#takeWalk');
  await page.waitForFunction(()=>document.getElementById('tripNote').textContent.includes('もうすぐ'));
  db.sql.exec('UPDATE trips SET home_at=started+1');
  await pulse(page);
  await page.waitForFunction(()=>document.getElementById('tripNote').textContent.includes('今日は'));
  assert.ok(await page.isHidden('#takeWalk'));
  assert.equal((await pulse(host)).guests.length,0);
  assert.deepEqual([...a.errors,...b.errors],[]);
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
  await page.evaluate(()=>document.getElementById('editCats').click());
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
    await page.evaluate(()=>document.getElementById('editCats').click());
    assert.equal(await page.locator('#manageHomes').count(),0);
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
  assert.equal((await phone.credentials()).length,0);
  for (const [width,height] of [[1280,800],[960,800],[780,800],[390,844],[360,640],[667,375]]) {
    await a.page.setViewportSize({width,height});
    assert.ok(await a.page.evaluate(()=>['household','homePanel'].every(id=>{
      const el = document.getElementById(id);
      return el.scrollWidth <= el.clientWidth+1 && el.getBoundingClientRect().width <= innerWidth;
    })),String(width));
  }
  await a.page.locator('#registerCats').click();
  await a.page.getByText(/この家は登録済み/).waitFor({timeout:10000});
  const original = await metadata(a.page);
  assert.equal(original.role,'playing');
  const [credential] = await phone.credentials();
  assert.equal(credential.rpId,'nekomu.pet');
  await b.page.goto(primary+'/',{waitUntil:'domcontentloaded'});
  await menu(b.page);
  await b.page.locator('#registerCats').click();
  await b.page.getByText(/この家は登録済み/).waitFor({timeout:10000});
  const second = await metadata(b.page);
  assert.notEqual(second.owner,original.owner);
  assert.equal(shared.sql.prepare('SELECT count(*) AS n FROM passkeys').get().n,2);
  // Select the phone credential on this simulated second device.
  await laptop.clear();
  await laptop.add(credential);
  await b.page.locator('#recallCats').click();
  await b.page.locator('#openIncoming').waitFor({timeout:10000});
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
  await page.click('#editCats');
  assert.equal(await page.innerText('#petCount'),'0匹');
  assert.equal(await page.locator('#petList .stray').count(),5);
  assert.deepEqual(errors,[]);
});
