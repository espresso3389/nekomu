import assert from 'node:assert/strict';
import { database } from './d1.mjs';
import test from 'node:test';
import { snapshot, restore, validate } from '../online/snapshot.js';
import worker from '../server/worker.js';

function storage(entries = {}) {
  const map = new Map(Object.entries(entries).map(([key, v]) => [key, JSON.stringify(v)]));
  return {
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v),
    removeItem: k => map.delete(k),
  };
}
const order = Array.from({length:100}, (_,i) => 99-i);
const home = {
  count: 23, order, bonds: [[99,98,0.7],[97,76,-0.3]],
  cats: order.map(id => ({ id, name: '猫' + id, coat: id, temper: 'sleepy', face:'classic', build:'round' })),
};
home.cats[0].favorite = { itemId:'f1', kind:'bear', side:1, outfit:12 };
home.cats[0].marking = { version:1, seed:99, base:9999, dark:31, pattern:1, values:Array(12).fill(0.33) };
const entries = {
  'nekomu.household.v2': home,
  'nekomu.journal.v1': {99:{places:{rug:3},friends:{98:{groom:1,snuggle:2},77:{groom:2,snuggle:0}},
    recent:[{scene:'groom',buddy:77,at:1234},{scene:'hug',toy:{kind:'fish',outfit:0,side:0},at:2345}]}},
  'nekomu.device.v1': { token:'never-back-this-up' },
};
const data = snapshot(storage(entries));

test('notebook chapters can request video byte ranges',async () => {
  const env = {ASSETS:{fetch:()=>new Response('0123456789',{headers:{'Content-Type':'video/mp4'}})}};
  const get = range => worker.fetch(new Request('https://nekomu.pet/notes/media/rest.mp4',{headers:{Range:range}}),env);
  const part = await get('bytes=3-5');
  assert.equal(part.status,206);
  assert.equal(part.headers.get('Content-Range'),'bytes 3-5/10');
  assert.equal(await part.text(),'345');
  assert.equal(await (await get('bytes=-2')).text(),'89');
  assert.equal((await get('bytes=10-')).status,416);
});

test('keep only residents in display order, including their toys, markings and mutual memories', () => {
  assert.deepEqual(data.household.order, order.slice(0,20));
  assert.deepEqual(data.household.cats, home.cats.slice(0,20));
  assert.deepEqual(data.household.bonds, [[99,98,0.7]]);
  assert.deepEqual(Object.keys(data.journals[99].friends), ['98']);
  assert.equal(data.journals[99].recent.length, 1);
  assert.ok(!JSON.stringify(data).includes('never-back-this-up'));
  const store = storage();
  restore(store, data);
  const restored = JSON.parse(store.getItem('nekomu.household.v2'));
  assert.equal(restored.count, 23);
  assert.equal(new Set(restored.order).size,100);
  assert.deepEqual(snapshot(store), data);
  assert.throws(() => restore(store, data));
  assert.equal(snapshot(storage()), null);
  const old = snapshot(storage({'nekomu.household.v1': {...home,count:2,cats:home.cats.slice(0,1)}}));
  assert.equal(old.household.order.length, 2);
  assert.throws(() => validate({...data, journals:{71:{}}}));
  assert.throws(() => snapshot(storage({'nekomu.household.v2': {...home,cats:[{id:'1'}]}})));
  assert.throws(() => snapshot(storage({'nekomu.household.v2': {...home,order:Array(100).fill(0)}})));
});

test('a partial restore is rolled back when storage fills up', () => {
  const store = storage(), write = store.setItem;
  store.setItem = (k, v) => {
    if (k.includes('journal')) throw new Error('quota');
    write(k, v);
  };
  assert.throws(() => restore(store,data), /quota/);
  assert.equal(snapshot(store), null);
});

// Execute the production SQL and migration in SQLite, with D1-style batches.
const primary = 'https://nekomu.pet', legacy = 'https://espresso3389.github.io';
function harness(t) {
  const {sql,env} = database(t);
  async function call(path, origin, credentials = {}, body = {}, status = 200, method) {
    const res = await worker.fetch(new Request(primary+'/api/v1/'+path,{
      method:method ?? (path === 'home' ? 'PUT' : 'POST'),
      headers:{Origin:origin, 'Content-Type':'application/json', ...credentials},
      body: JSON.stringify(body),
    }),env);
    assert.equal(res.status, status, path);
    if (origin === legacy) assert.equal(res.headers.get('Access-Control-Allow-Origin'), legacy);
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
    const value = status === 204 ? {} : await res.json();
    if (status === 201 && origin === primary) {
      const cookie = res.headers.get('Set-Cookie');
      assert.match(cookie, /^__Host-nekomu=[a-f0-9]{64}; Path=\/; .*Secure; HttpOnly; SameSite=Lax/);
      assert.equal(value.token, undefined);
      value.credentials = {Cookie:cookie.split(';')[0]};
    }
    return value;
  }
  return {call,sql,env};
}

test('origin, credential type, size, ownership, revision and history are enforced',async t => {
  const {call,sql,env} = harness(t);
  await call('session', 'https://example.com', {}, {}, 403);
  await call('home',legacy,{}, {},204,'OPTIONS');
  await call('home',legacy,{}, {},401);
  const {owner,token} = await call('session',legacy,{}, {},201);
  const auth = {Authorization:'Bearer '+token};
  assert.notEqual(sql.prepare('SELECT token_hash FROM devices').get().token_hash,token);
  await call('read',primary,{Cookie:'__Host-nekomu='+token},{},401);
  await call('read',legacy,{Authorization:'Bearer '+owner},{},401);
  await call('handoff',legacy,auth,{revision:0},409);
  await call('home',legacy,auth,{revision:0,data:'x'.repeat(98304)},413);
  for (const change of [{cats:home.cats}, {order}, {bonds:[[99,0,0.8]]}, {extra:true}])
    await call('home',legacy,auth,{revision:0,data:{...data,household:{...data.household,...change}}},422);
  const next = revision => ({revision,data:{...data,household:{...data.household,count:23+revision}}});
  for(let i=0;i<7;i++) {
    assert.equal((await call('home',legacy,auth,next(i))).revision,i+1);
    assert.equal((await call('home',legacy,auth,next(i))).revision,i+1);
  }
  await call('home',legacy,auth,next(0),409);
  assert.deepEqual(sql.prepare('SELECT revision FROM previous_saves ORDER BY revision').all().map(s=>s.revision),[3,4,5,6]);
  env.REGISTRATIONS.limit = () => ({success:false});
  await call('session',primary,{}, {},429);
});

test('a ticket binds the exact saved version once, revokes the old token and never replaces an occupied home',async t => {
  const {call,sql} = harness(t);
  const {owner,token} = await call('session',legacy,{}, {},201);
  const auth = {Authorization:'Bearer '+token};
  const {credentials:dest} = await call('session',primary,{}, {},201);
  const {credentials:other} = await call('session',primary,{}, {},201);
  const give = async revision => ({owner,...await call('handoff',legacy,auth,{revision})});
  await call('home',legacy,auth,{revision:0,data});
  const stale = await give(1);
  const updated = {...data, journals:{}};
  await call('home',legacy,auth,{revision:1,data:updated});
  await call('claim',primary,dest,stale,409);
  const expired = await give(2);
  sql.exec('UPDATE devices SET ticket_until=0');
  await call('claim',primary,dest,expired,409);
  const transfer = await give(2);
  await call('claim',primary,{},transfer,401);
  await call('claim',primary,dest,{...transfer,owner:'wrong'},409);
  await call('home',primary,other,{revision:0,data});
  await call('claim',primary,other,transfer,409);
  assert.deepEqual(await call('claim',primary,dest,transfer),{owner,revision:2,data:updated});
  await call('read',legacy,auth,{},410);
  await call('home',legacy,auth,{revision:2,data},410);
  const {credentials:another} = await call('session',primary,{}, {},201);
  await call('claim',primary,another,transfer,409);
  assert.deepEqual((await call('read',primary,other)).data,data);
  assert.deepEqual((await call('read',primary,dest)).data,updated);
  assert.equal((await call('home',primary,dest,{revision:2,data})).revision,3);
});
