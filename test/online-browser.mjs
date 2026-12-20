import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { chromium } from 'playwright-core';
import worker from '../server/worker.js';
import { database } from './d1.mjs';

const primary = 'https://nekomu.pet';
const old = 'https://espresso3389.github.io/nekomu/';
const html = file => readFileSync(new URL('../dist/' + file, import.meta.url), 'utf8');
const bridge = html('redirect/index.html');
const live = process.env.NEKOMU_MIGRATION_TEST;
const order = Array.from({length:100},(_,i) => 99-i);
const home = {
  count: 23, order, bonds:[[99,98,0.2],[98,71,-0.3]],
  cats:order.map(id => ({id, coat:id, name:'Test'+id, temper:'lively', build:'regular', face:'classic'})),
};
Object.assign(home.cats[0],{name:'テスト移行',collar:'red',bell:true,
  favorite:{itemId:'toy-test', kind:'bunny', side:1, outfit:7}});

async function setup(t, occupied = false) {
  const {env} = database(t);
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || 'chrome',args:['--enable-unsafe-swiftshader']});
  t.after(() => browser.close());
  const context = await browser.newContext({locale:'ja-JP', viewport:{width:390,height:844}});
  await context.addInitScript(({old,home,occupied,primary}) => {
    if (location.href.startsWith(old) && !localStorage.getItem('nekomu.household.v2')) {
      localStorage.setItem('nekomu.household.v2', JSON.stringify(home));
      localStorage.setItem('nekomu.journal.v1',JSON.stringify({99:{places:{window:4},friends:{},recent:[]}}));
    }
    if (occupied && location.origin === primary)
      localStorage.setItem('nekomu.household.v2',JSON.stringify({...home,count:1}));
  },{old,home,occupied,primary});
  const page = await context.newPage();
  page.setDefaultTimeout(45000);
  const errors = [], actions = [];
  page.on('pageerror',error => errors.push(error.message));
  page.on('response',async res => {
    const url = new URL(res.url());
    if (!url.pathname.startsWith('/api/')) return;
    actions.push([url.pathname.split('/').pop(),res.status()]);
    if (live) {
      console.log(url.pathname,res.status());
      if (res.status() === 201) console.log('Test home', (await res.json()).owner);
    }
  });
  page.on('request', req => {
    if (/ticket=|Bearer%20|token=/i.test(req.url().split('#')[0])) errors.push('credential in network URL');
  });
  await page.route('**/*',async route => {
    const req = route.request(), url = new URL(req.url());
    const send = body => route.fulfill({contentType:'text/html',body});
    if (req.url().startsWith(old)) return live === 'both' ? route.continue() : send(bridge);
    if (url.origin !== primary) return route.abort();
    if (live) return route.continue();
    if (url.pathname === '/move/') return send(bridge);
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

test('move through both origins, then edit a cat and back it up with the new cookie', async t => {
  const {page,errors,actions,context} = await setup(t);
  await page.goto(old+'notes/#film-turn',{waitUntil:'commit'});
  await page.waitForURL(primary+'/notes/#film-turn',{waitUntil:'domcontentloaded'});
  const moved = await page.evaluate(() => ({
    house: JSON.parse(localStorage.getItem('nekomu.household.v2')),
    book: JSON.parse(localStorage.getItem('nekomu.journal.v1')),
    device:JSON.parse(localStorage.getItem('nekomu.device.v1')),
    cookie:document.cookie.includes('__Host-nekomu'),
    pending:sessionStorage.getItem('nekomu.move.v1'),
  }));
  assert.equal(moved.device.token,undefined);
  assert.equal(moved.cookie,false);
  assert.equal(moved.pending,null);
  assert.equal(moved.house.count,23);
  assert.equal(moved.book[99].places.window,4);
  assert.deepEqual(moved.house.cats,home.cats.slice(0,20));
  assert.deepEqual(moved.house.order.slice(0,20),home.order.slice(0,20));
  assert.equal(new Set(moved.house.order).size,100);
  assert.ok((await context.cookies(primary)).some(c=>c.name==='__Host-nekomu' && c.httpOnly && c.secure));
  assert.ok(actions.some(([name,status]) => name === 'claim' && status === 200));
  await page.goto(primary+'/?lang=ja',{waitUntil:'domcontentloaded'});
  await page.evaluate(() => {
    document.getElementById('editCats').click();
    document.querySelector('#petList button').click();
  });
  await page.locator('#petName').fill('テスト再保存');
  const uploaded = page.waitForResponse(r => r.url() === primary+'/api/v1/home' && r.status() === 200);
  await page.evaluate(() => document.getElementById('savePets').click());
  const {owner,revision} = await (await uploaded).json();
  assert.equal(owner,moved.device.owner);
  assert.ok(revision>moved.device.revision);
  const firstName = await page.evaluate(async () => {
    const response = await fetch('/api/v1/read',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});
    return (await response.json()).data.household.cats.find(c=>c.id===99).name;
  });
  assert.equal(firstName,'テスト再保存');
  await page.evaluate(() => {
    document.getElementById('decorate').click();
    document.querySelector('[data-room-size="wide"]').click();
    document.getElementById('saveRoom').click();
  });
  await page.waitForResponse(r => r.url() === primary+'/api/v1/home' && r.status() === 200 &&
    r.request().postDataJSON().data.layout?.active === 'wide');
  assert.deepEqual(errors,[]);
  await page.goto(old+'notes/#film-rest',{waitUntil:'commit'});
  await page.waitForURL(primary+'/notes/#film-rest',{waitUntil:'domcontentloaded'});
  assert.equal(actions.filter(([name])=>name==='claim').length,1);
});

test('a failed upload never redirects and reuses the original device on retry', {skip:!!live}, async t => {
  const {page,actions} = await setup(t);
  await page.route(primary+'/api/v1/home',route => route.abort(),{times:1});
  await page.goto(old+'notes/',{waitUntil:'commit'});
  await page.locator('#retry').waitFor();
  assert.equal(page.url(),old+'notes/');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('nekomu.household.v2')).cats.length),100);
  assert.ok(!actions.some(([name])=>name==='handoff'));
  await page.locator('#retry').click();
  await page.waitForURL(primary+'/notes/',{waitUntil:'domcontentloaded'});
  assert.equal(actions.filter(([name])=>name==='session').length,2);
});

test('an occupied destination blocks the move before claiming', {skip:!!live}, async t => {
  const {page, actions} = await setup(t,true);
  await page.goto(old,{waitUntil:'commit'});
  await page.waitForURL(primary+'/move/',{waitUntil:'domcontentloaded'});
  await page.getByText(/別のお部屋/).waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('nekomu.household.v2')).count),1);
  assert.ok(!actions.some(([name])=>name==='claim'));
});

test('a browser hiding the referrer must return through the actual old site', {skip:!!live}, async t => {
  const {page,actions} = await setup(t);
  await page.addInitScript(() => Object.defineProperty(document,'referrer',{value:''}));
  await page.goto(old+'notes/#film-rest',{waitUntil:'commit'});
  await page.waitForURL(primary+'/notes/#film-rest',{waitUntil:'domcontentloaded'});
  assert.equal(actions.filter(([name])=>name==='handoff').length,2);
  assert.equal(actions.filter(([name])=>name==='claim').length,1);
});

test('an interrupted claim can be recovered after losing its response', {skip:!!live}, async t => {
  const {page} = await setup(t);
  await page.addInitScript(() => {
    const send = window.fetch;
    window.fetch = async (...args) => {
      const res = await send(...args);
      if (String(args[0]).endsWith('/claim')) throw new Error('lost');
      return res;
    };
  });
  await page.goto(old+'notes/',{waitUntil:'commit'});
  await page.waitForURL(primary+'/move/',{waitUntil:'domcontentloaded'});
  await page.locator('#retry').click();
  await page.waitForURL(primary+'/notes/',{waitUntil:'domcontentloaded'});
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('nekomu.household.v2')).count),23);
});
