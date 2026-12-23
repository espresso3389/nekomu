import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { database } from './d1.mjs';
import test from 'node:test';
import { snapshot, restore, validate } from '../online/snapshot.js';
import worker from '../server/worker.js';
import { collectStats } from '../server/stats.js';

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
  'nekomu.household.v3': home,
  'nekomu.journal.v2': {99:{places:{rug:3},friends:{98:{groom:1,snuggle:2},77:{groom:2,snuggle:0}},
    recent:[{scene:'groom',buddy:77,at:1234},{scene:'hug',toy:{kind:'fish',outfit:0,side:0},at:2345}]}},
  'nekomu.device.v1': { token:'never-back-this-up' },
};
const data = snapshot(storage(entries));

test('family count is independent of visitors and the old limit migrates to 40', () => {
  for (const count of [1,40]) {
    const snap = snapshot(storage({'nekomu.household.v3':{...home,count,owned:5}}));
    assert.deepEqual(snap.household.order,order.slice(0,5));
    assert.equal(snap.household.cats.length,5);
    const target = storage();
    restore(target,snap);
    assert.deepEqual(snapshot(target),snap);
  }
  const old = snapshot(storage({'nekomu.household.v3':{...home,count:100}}));
  assert.equal(old.household.count,40);
  assert.equal(old.household.order.length,20);
  assert.throws(()=>snapshot(storage({'nekomu.household.v3':{...home,owned:21}})));
});

test('trips have per-cat Japan dates, minimal public profiles and server deadlines', async t => {
  const {call,sql} = harness(t);
  let now = Date.parse('2026-12-20T14:59:30Z');
  t.mock.method(Date,'now',()=>now);
  const a = await call('session',primary,{}, {},201);
  const b = await call('session',primary,{}, {},201);
  const visible = {visible:true};
  const go = {visible:true,cat:99,revision:1};
  await call('home',primary,a.credentials,{revision:0,data});
  await call('visits/go',primary,a.credentials,{...go,cat:1},409);
  await call('visits/go',primary,a.credentials,{...go,revision:0},409);
  await call('visits/go',primary,a.credentials,{...go,visible:false},409);
  await call('visits',primary,b.credentials,visible);
  const start = await call('visits/go',primary,a.credentials,go);
  assert.equal(start.out.length,1);
  assert.equal(start.out[0].visited,0);
  assert.ok(start.out[0].until-start.now <= 3600);
  const {id} = start.out[0];
  now += 12000;
  const seen = await call('visits',primary,b.credentials,visible);
  assert.equal(seen.guests.length,1);
  assert.deepEqual(Object.keys(seen.guests[0]).sort(),['arrival','id','profile','until']);
  assert.deepEqual(Object.keys(seen.guests[0].profile).sort(),['build','coat','face','id','marking','temper']);
  assert.deepEqual(seen.guests[0].profile.marking,home.cats[0].marking);
  assert.equal(JSON.stringify(seen).includes(a.owner),false);
  const removed = snapshot(storage({'nekomu.household.v3':{...home,order:[...order.slice(1),99]}}));
  await call('home',primary,a.credentials,{revision:1,data:removed},409);
  await call('visits/recall',primary,b.credentials,{trip:id,visible:true});
  const back = await call('visits/recall',primary,a.credentials,{trip:id,visible:true});
  assert.equal(back.out[0].visited,1);
  assert.equal(back.out[0].until,back.now+15);
  now += 16000;
  assert.equal((await call('visits',primary,b.credentials,visible)).guests.length,0);
  await call('visits/go',primary,a.credentials,go,409);
  now += 3000;
  const again = await call('visits/go',primary,a.credentials,go);
  assert.equal(again.day,start.day+1);
  now += 3601000;
  assert.equal((await call('visits',primary,b.credentials,visible)).guests.length,0);
  assert.ok((await call('visits',primary,a.credentials,visible)).out.every(v=>v.until<=now/1000));
  await call('home',primary,a.credentials,{revision:1,data:removed});
  sql.exec("INSERT INTO passkeys VALUES ('cred',(SELECT id FROM owners WHERE revision=2),NULL,'key',0)");
  await call('visits/go',primary,a.credentials,{...go,revision:2,cat:98},409);
  await call('visits/recall',primary,a.credentials,{trip:id,visible:true},409);
  assert.equal((await call('visits',primary,a.credentials,visible)).watching,true);
});

test('only a visiting cat can take a loose toy, once, with its outfit intact',async t => {
  const {call,sql} = harness(t);
  let clock = Date.parse('2026-12-20T14:59:40Z');
  t.mock.method(Date,'now',()=>clock);
  const a = await call('session',primary,{}, {},201);
  const b = await call('session',primary,{}, {},201);
  const host = structuredClone(data);
  const favorite = host.household.cats[0].favorite;
  favorite.itemId = crypto.randomUUID();
  await call('home',primary,a.credentials,{revision:0,data});
  await call('home',primary,b.credentials,{revision:0,data:host});
  const visible = {visible:true};
  await call('visits',primary,b.credentials,visible);
  const send = cat => call('visits/go',primary,a.credentials,{...visible,cat,revision:1});
  const first = (await send(99)).out[0].id;
  const second = (await send(98)).out.find(v=>v.cat===98).id;
  const toy = {kind:'bunny',side:0,outfit:18,itemId:crypto.randomUUID()};
  const take = (item=toy,trip=first,who=b,status=200) =>
    call('visits/take',primary,who.credentials,{trip,item},status).then(r=>r.taken);
  assert.equal(await take(),false,'not yet at host');
  clock+=12000;
  await take({...toy,outfit:999},first,b,400);
  await take({...toy,kind:'sofa'},first,b,400);
  assert.equal(await take(toy,first,a),false);
  assert.equal(await take(favorite),false);
  assert.equal(await take({...toy,itemId:favorite.itemId}),false);
  sql.prepare("INSERT INTO passkeys VALUES ('cred',?,NULL,'key',0)").run(b.owner);
  await take(toy,first,b,409);
  sql.exec('DELETE FROM passkeys');
  await call('visits/recall',primary,a.credentials,{...visible,trip:first});
  assert.deepEqual(await Promise.all([take(),take(toy,second)]).then(r=>r.sort()),[false,true]);
  const winner = sql.prepare('SELECT trip FROM souvenirs').get().trip;
  const other = winner===first ? second : first;
  assert.equal(await take(toy,winner),true,'lost reply');
  assert.equal(await take({...toy,itemId:crypto.randomUUID()},winner),false);
  const list = who => call('visits/items',primary,who.credentials);
  assert.deepEqual((await list(a)).items,[]);
  const guests = await call('visits',primary,b.credentials,visible);
  assert.deepEqual(guests.guests.map(g=>g.id),[other]);
  assert.equal(JSON.stringify(guests).includes(toy.itemId),false);
  clock+=11000;
  const returned = await call('visits',primary,a.credentials,visible);
  assert.equal(returned.items.length,1);
  const parcel = returned.items[0];
  assert.equal(parcel.seen,0);
  assert.equal(parcel.trip,winner);
  for (const [key,value] of Object.entries(toy)) assert.equal(parcel[key],value);
  assert.ok(parcel.at<=returned.now);
  assert.ok(!JSON.stringify(returned).includes(b.owner));
  await call('visits',primary,a.credentials,{...visible,received:[winner]});
  clock+=86400000*3;
  assert.deepEqual((await call('visits',primary,a.credentials,visible)).items,[]);
  await send(99);
  assert.equal((await list(a)).items[0].itemId,toy.itemId);
  assert.deepEqual((await list(b)).items,[]);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM souvenirs').get().n,1);
});

test('hosts accept ten at most, including reservations, and only match while visible',async t => {
  const {call} = harness(t);
  const a = await call('session',primary,{}, {},201);
  const b = await call('session',primary,{}, {},201);
  const visible = {visible:true};
  await call('home',primary,a.credentials,{revision:0,data});
  await call('visits',primary,b.credentials,visible);
  await call('visits',primary,b.credentials,{visible:false});
  const send = cat => call('visits/go',primary,a.credentials,{visible:true,cat,revision:1});
  const solo = await send(99);
  assert.equal(solo.nearby,false);
  assert.equal(solo.guests.length,0);
  assert.equal((await call('visits',primary,b.credentials,visible)).guests.length,1);
  for (let cat = 98; cat >= 89; cat--) await send(cat);
  const host = await call('visits',primary,b.credentials,visible);
  assert.equal(host.guests.length,10);
  assert.equal(new Set(host.guests.map(g=>g.id)).size,10);
  assert.equal((await call('visits',primary,a.credentials,visible)).out.length,11);
});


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
  const restored = JSON.parse(store.getItem('nekomu.household.v3'));
  assert.equal(restored.count, 23);
  assert.equal(new Set(restored.order).size,100);
  assert.deepEqual(snapshot(store), data);
  assert.throws(() => restore(store, data));
  assert.equal(snapshot(storage()), null);
  const old = snapshot(storage({'nekomu.household.v1': {...home,count:2,cats:home.cats.slice(0,1)}}));
  assert.equal(old, null);
  assert.equal(snapshot(storage({'nekomu.household.v2':home,'nekomu.journal.v1':{}})),null);
  assert.throws(() => validate({...data, journals:{71:{}}}));
  assert.throws(() => snapshot(storage({'nekomu.household.v3': {...home,cats:[{id:'1'}]}})));
  assert.throws(() => snapshot(storage({'nekomu.household.v3': {...home,order:Array(100).fill(0)}})));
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

test('refreshing the same home retains the tail of its local roster', () => {
  const store = storage();
  const latest = structuredClone(data);
  latest.household.cats[0].name = '他の端末の名前';
  restore(store,latest,home);
  const result = JSON.parse(store.getItem('nekomu.household.v3'));
  assert.deepEqual(result.order,home.order);
  assert.deepEqual(result.cats.slice(20),home.cats.slice(20));
  assert.deepEqual(snapshot(store),latest);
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
    if (origin === legacy) assert.equal(res.headers.get('Access-Control-Allow-Origin'), null);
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

test('only an authorized browser can enroll and a ceremony is scoped, short-lived and single-use',async t=>{
  const {call,sql} = harness(t);
  const a = await call('session',primary,{}, {},201);
  const b = await call('session',primary,{}, {},201);
  await call('home',primary,a.credentials,{revision:0,data});
  const unrelated = {...b.credentials,'X-Nekomu-Home':a.owner};
  await call('read',primary,unrelated,{},409);
  await call('home',primary,unrelated,{revision:1,data},409);
  await call('homes/resume',primary,unrelated,{revision:1},403);
  await call('passkey/enroll/options',primary,unrelated,{},403);
  await call('passkey/open/options',legacy,{}, {},403);
  const options = await call('passkey/enroll/options',primary,a.credentials);
  assert.equal(options.rp.id,'nekomu.pet');
  assert.equal(options.authenticatorSelection.residentKey,'required');
  assert.equal(options.authenticatorSelection.userVerification,'required');
  await call('passkey/enroll/verify',primary,b.credentials,{id:'bad'},403);
  await call('passkey/open/verify',primary,a.credentials,{id:'bad'},403);
  assert.equal(sql.prepare('SELECT count(*) n FROM ceremonies').get().n,1);
  await call('passkey/enroll/verify',primary,a.credentials,{id:'bad'},403);
  assert.equal(sql.prepare('SELECT count(*) n FROM ceremonies').get().n,0);
  await call('passkey/open/options',primary,a.credentials);
  sql.exec('UPDATE ceremonies SET expires=0');
  await call('passkey/open/verify',primary,a.credentials,{id:'bad'},403);
  assert.equal(sql.prepare('SELECT count(*) n FROM device_homes').get().n,0);
});

test('origin, credential type, size, ownership, revision and history are enforced',async t => {
  const {call,sql,env} = harness(t);
  await call('session', 'https://example.com', {}, {}, 403);
  await call('home',legacy,{}, {},403,'OPTIONS');
  await call('session',legacy,{}, {},403);
  await call('home',primary,{}, {},401);
  const {owner,credentials:auth} = await call('session',primary,{}, {},201);
  const token = auth.Cookie.split('=')[1];
  assert.notEqual(sql.prepare('SELECT token_hash FROM devices').get().token_hash,token);
  await call('read',primary,{Authorization:'Bearer '+token},{},401);
  await call('read',primary,{Cookie:'__Host-nekomu='+owner},{},401);
  await call('handoff',primary,auth,{},404);
  await call('claim',primary,auth,{},404);
  await call('home',primary,auth,{revision:0,data:'x'.repeat(98304)},413);
  for (const change of [{cats:home.cats}, {order}, {bonds:[[99,0,0.8]]}, {extra:true}])
    await call('home',primary,auth,{revision:0,data:{...data,household:{...data.household,...change}}},422);
  const next = revision => ({revision,data:{...data,household:{...data.household,count:23+revision}}});
  for(let i=0;i<7;i++) {
    assert.equal((await call('home',primary,auth,next(i))).revision,i+1);
    assert.equal((await call('home',primary,auth,next(i))).revision,i+1);
  }
  await call('home',primary,auth,next(0),409);
  assert.deepEqual(sql.prepare('SELECT revision FROM previous_saves ORDER BY revision').all().map(s=>s.revision),[3,4,5,6]);
  env.REGISTRATIONS.limit = () => ({success:false});
  await call('session',primary,{}, {},429);
});

test('public stats aggregate activity anonymously and admin stats require ADMIN_TOKEN', async t => {
  const {call,sql,env} = harness(t);
  let now = Date.parse('2026-12-20T12:00:00Z');
  t.mock.method(Date, 'now', () => now);
  const a = await call('session', primary, {}, {}, 201);
  const b = await call('session', primary, {}, {}, 201);
  await call('session', primary, {}, {}, 201); // unsaved home
  const homeA = snapshot(storage({
    'nekomu.household.v3': { ...home, count: 5, owned: 2 },
    'nekomu.layout.v2': { active: 'wide', finish: 'tatami', rooms: { wide: {
      sofa:[0,0,0], bed:[1,0,0], tower:[2,0,0], shelf:[3,0,0], box0:[0,1,0], box1:[1,1,0],
      box2:[2,1,0], tray:[3,1,0], work:[0,2,0], fern:[1,2,0], tree:[2,2,0], rug:[3,2,0],
    } } },
  }));
  const homeB = snapshot(storage({ 'nekomu.household.v3': { ...home, count: 3, owned: 1 } }));
  await call('home', primary, a.credentials, { revision: 0, data: homeA });
  await call('home', primary, b.credentials, { revision: 0, data: homeB });
  sql.prepare("INSERT INTO passkeys VALUES ('cred-a',?,(SELECT token_hash FROM devices WHERE owner=?),'pk',0)").run(a.owner, a.owner);
  await call('visits', primary, b.credentials, { visible: true });
  const gone = await call('visits/go', primary, a.credentials, { visible: true, cat: 99, revision: 1 });
  const tripId = gone.out[0].id;
  now += 15000;
  await call('visits', primary, b.credentials, { visible: true });
  await call('visits/take', primary, b.credentials, {
    trip: tripId,
    item: { kind: 'bear', side: 0, outfit: 3, itemId: crypto.randomUUID() },
  });
  now += 12000;
  await call('visits', primary, b.credentials, { visible: true });

  // Public stats: GET works without Origin header and with primary Origin, rejects foreign Origin and POST.
  const badOrigin = await worker.fetch(new Request(primary + '/api/v1/stats', {
    method: 'GET', headers: { Origin: 'https://example.com' },
  }), env);
  assert.equal(badOrigin.status, 403);
  const badMethod = await worker.fetch(new Request(primary + '/api/v1/stats', {
    method: 'POST', headers: { Origin: primary },
  }), env);
  assert.equal(badMethod.status, 405);

  const pubRes = await worker.fetch(new Request(primary + '/api/v1/stats', { method: 'GET' }), env);
  assert.equal(pubRes.status, 200);
  assert.equal(pubRes.headers.get('Cache-Control'), 'public, max-age=30');
  const pub = await pubRes.json();
  assert.equal(pub.summary.homesTotal, 3);
  assert.equal(pub.summary.homesSaved, 2);
  assert.equal(pub.summary.publicHomes, 0);
  assert.equal(pub.publicHomes.length, 0);
  assert.equal(pub.summary.passkeys, 1);
  assert.equal(pub.summary.onlineNow, 2);
  assert.equal(pub.summary.adoptedCats, 3);
  assert.equal(pub.summary.tripsToday, 1);
  assert.equal(pub.summary.souvenirsTotal, 1);
  assert.equal(pub.distributions.roomSize.wide, 1);
  assert.equal(pub.distributions.roomFinish.tatami, 1);
  assert.equal(pub.distributions.souvenirKinds.bear, 1);
  assert.equal(pub.admin, undefined);
  const serialized = JSON.stringify(pub);
  assert.equal(serialized.includes('猫99'), false);
  assert.equal(serialized.includes(a.owner), false);
  assert.equal(serialized.includes(b.owner), false);

  // Opt-in public listing: only homes with public=true appear in publicHomes, without home UUIDs.
  await call('homes/public', primary, a.credentials, { public: 'yes' }, 400);
  const enabled = await call('homes/public', primary, a.credentials, { public: true });
  assert.equal(enabled.public, true);
  assert.equal((await call('homes', primary, a.credentials)).public, true);
  assert.equal((await call('homes', primary, b.credentials)).public, false);
  now += 20000; // expire 15s public cache
  const pubOptIn = await (await worker.fetch(new Request(primary + '/api/v1/stats', { method: 'GET' }), env)).json();
  assert.equal(pubOptIn.summary.publicHomes, 1);
  assert.equal(pubOptIn.publicHomes.length, 1);
  assert.deepEqual(pubOptIn.publicHomes[0].cats.map(c => c.name), ['猫99', '猫98']);
  assert.equal(pubOptIn.publicHomes[0].roomFinish, 'tatami');
  assert.ok(!JSON.stringify(pubOptIn).includes('playtime'));
  assert.equal(JSON.stringify(pubOptIn.publicHomes).includes(a.owner), false);
  // Turning it off hides the home again; watching devices cannot change public status.
  await call('homes/public', primary, a.credentials, { public: false });
  now += 20000;
  const unlisted = await (await worker.fetch(new Request(primary + '/api/v1/stats'), env)).json();
  assert.equal(unlisted.summary.publicHomes, 0);
  assert.deepEqual(unlisted.publicHomes, []);
  assert.ok(!JSON.stringify(unlisted).includes('猫99'));
  sql.prepare('UPDATE passkeys SET writer=NULL WHERE owner=?').run(a.owner);
  await call('homes/public', primary, a.credentials, { public: true }, 409);

  // Admin stats: 404 when ADMIN_TOKEN is unset, 403 on mismatch, 200 with valid Bearer token.
  const noSecret = await worker.fetch(new Request(primary + '/api/v1/stats/admin', {
    method: 'POST', headers: { Origin: primary, Authorization: 'Bearer secret' },
  }), env);
  assert.equal(noSecret.status, 404);

  env.ADMIN_TOKEN = 'super-secret-token';
  const wrongToken = await worker.fetch(new Request(primary + '/api/v1/stats/admin', {
    method: 'POST', headers: { Origin: primary, Authorization: 'Bearer wrong' },
  }), env);
  assert.equal(wrongToken.status, 403);

  const adminRes = await worker.fetch(new Request(primary + '/api/v1/stats/admin', {
    method: 'POST', headers: { Origin: primary, Authorization: 'Bearer super-secret-token' },
  }), env);
  assert.equal(adminRes.status, 200);
  assert.equal(adminRes.headers.get('Cache-Control'), 'no-store');
  const adminBody = await adminRes.json();
  assert.equal(adminBody.admin.homesTotal, 3);
  const aEntry = adminBody.admin.homes.find(h => h.id === a.owner.slice(0, 8));
  assert.ok(aEntry);
  assert.equal(aEntry.passkey, true);
  assert.equal(aEntry.roomFinish, 'tatami');
  assert.deepEqual(adminBody.admin.homes.find(h => h.id === b.owner.slice(0,8)).playtime,
    {total:27,last:27,past24h:27});
  assert.deepEqual(aEntry.cats.map(c => c.name), ['猫99', '猫98']);
  assert.equal(adminBody.admin.recentSouvenirs.length, 1);
  assert.equal(adminBody.admin.recentSouvenirs[0].catName, '猫99');
});

test('playtime counts confirmed room visits once, clips a rolling day and survives pruning', async t => {
  const {call,sql,env} = harness(t);
  const start = 1800000000;
  let now = start;
  t.mock.method(Date,'now',()=>now*1000);
  const {credentials} = await call('session',primary,{}, {},201);
  const play = async () => (await collectStats(env.DB,now,true)).admin.homes[0].playtime;
  async function ping(seconds,visible=true) {
    now = start+seconds;
    await call('visits',primary,credentials,{visible});
  }
  assert.equal(await play(),null);
  await ping(0);
  await ping(20);
  await ping(20);
  await ping(12,false); // delayed request from an earlier timestamp
  await ping(40);
  assert.deepEqual(await play(),{total:40,last:40,past24h:40});
  await ping(48,false);
  await ping(44); // a late heartbeat cannot reopen a closed interval
  await ping(51,false);
  assert.deepEqual(await play(),{total:48,last:48,past24h:48});
  await ping(90);
  await ping(110);
  now += 600; // no close event
  assert.deepEqual(await play(),{total:68,last:20,past24h:68});
  await ping(86400);
  await ping(86420);
  assert.deepEqual(await play(),{total:88,last:20,past24h:68});
  await ping(86440);
  await ping(86450,false);
  assert.deepEqual(await play(),{total:118,last:50,past24h:70});
  assert.equal(sql.prepare('SELECT count(*) n FROM play_sessions').get().n,2);
  now += 86401;
  assert.deepEqual(await play(),{total:118,last:50,past24h:0});
  await ping(200000);
  await ping(200020);
  await ping(200120,false); // delayed hide after the heartbeat expired
  assert.deepEqual(await play(),{total:138,last:20,past24h:20});
  assert.equal(sql.prepare('SELECT count(*) n FROM play_sessions').get().n,1);
});

test('a second device cannot extend or close the playing device’s session while watching', async t => {
  const {call,sql,env} = harness(t);
  let now = 1800000000;
  t.mock.method(Date,'now',()=>now*1000);
  const a = await call('session',primary,{}, {},201);
  const b = await call('session',primary,{}, {},201);
  const other = {...b.credentials,'X-Nekomu-Home':a.owner};
  sql.prepare('INSERT INTO device_homes SELECT token_hash,? FROM devices WHERE owner=?').run(a.owner,b.owner);
  sql.prepare("INSERT INTO passkeys SELECT 'cred',?,token_hash,'pk',0 FROM devices WHERE owner=?").run(a.owner,a.owner);
  const play = async () => (await collectStats(env.DB,now,true)).admin.homes.find(h=>h.id===a.owner.slice(0,8)).playtime;
  await call('visits',primary,a.credentials,{visible:true});
  now += 20;
  await call('visits',primary,other,{visible:true});
  assert.deepEqual(await play(),{total:0,last:0,past24h:0});
  sql.prepare('UPDATE passkeys SET writer=(SELECT token_hash FROM devices WHERE owner=?)').run(b.owner);
  await call('visits',primary,other,{visible:true});
  now += 10;
  await call('visits',primary,a.credentials,{visible:false});
  now += 10;
  await call('visits',primary,other,{visible:false});
  assert.deepEqual(await play(),{total:40,last:40,past24h:40});
});

test('upgrading homes estimates only short gaps between distinct server observations', async t => {
  const {env,sql} = database(t,(file,db)=>{
    if (file !== '0006_playtime.sql') return;
    db.exec(`
      INSERT INTO owners(id,created,updated) VALUES ('alone',1,10000), ('active',1,100000);
      INSERT INTO devices(token_hash,owner,site) VALUES ('key','active','primary');
      INSERT INTO previous_saves VALUES ('active',1,'{}',101), ('active',2,'{}',99700);
      INSERT INTO trips VALUES ('trip','active',1,1,NULL,'{}',100000,100010,101000);
      INSERT INTO presence VALUES ('active','key',100020);
    `);
  });
  const homes = (await collectStats(env.DB,100030,true)).admin.homes;
  assert.equal(homes.find(h=>h.id==='alone').playtime,null);
  assert.deepEqual(homes.find(h=>h.id==='active').playtime,{total:420,last:320,past24h:320});
  assert.equal(sql.prepare('SELECT count(*) n FROM play_sessions').get().n,1);
});

test('a desktop app reads only the looks of one home, by a key it made itself',async t => {
  const {call,sql,env} = harness(t);
  let clock = Date.parse('2026-12-22T00:00:00Z');
  t.mock.method(Date,'now',()=>clock);
  const token = 'ab'.repeat(32), other = 'cd'.repeat(32);
  const hash = async s => Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
  const key = await hash(token);
  const app = async (path,bearer = token,headers = {},method = 'POST') => {
    const res = await worker.fetch(new Request(primary+'/api/v1/desktop/'+path,
      {method,headers:{Authorization:'Bearer '+bearer,...headers}}),env);
    assert.equal(res.headers.get('Set-Cookie'),null);
    return {status:res.status,body:await res.json()};
  };
  const a = await call('session',primary,{}, {},201);
  const b = await call('session',primary,{}, {},201);
  await call('desktop/allow',primary,a.credentials,{key},409);
  const adopted = snapshot(storage({...entries,'nekomu.household.v3':{...home,owned:3}}));
  await call('home',primary,a.credentials,{revision:0,data:adopted});
  assert.equal((await app('home')).status,401);
  await call('desktop/allow',primary,{...b.credentials,'X-Nekomu-Home':a.owner},{key},403);
  await call('desktop/allow',primary,{}, {key},401);
  await call('desktop/allow',primary,a.credentials,{key:'no'},400);
  assert.equal((await call('desktop/allow',primary,a.credentials,{key})).desktops,1);
  const seen = await app('home');
  assert.equal(seen.status,200);
  assert.deepEqual(seen.body.cats.map(p=>p.id),[99,98,97]);
  assert.deepEqual(seen.body.cats[0].marking,home.cats[0].marking);
  assert.doesNotMatch(JSON.stringify(seen.body),new RegExp(a.owner+'|journal|recent|layout|favorite|bonds'));
  // Nobody else gets in: not a page, not another key, not the published hash.
  assert.equal((await app('home',token,{Origin:primary})).status,403);
  assert.equal((await app('home',token,{Origin:'https://example.org'})).status,403);
  assert.equal((await app('home',other)).status,401);
  assert.equal((await app('home',key)).status,401);
  assert.equal((await app('home',token,{},'PUT')).status,405);
  // The key opens nothing else, not even as a cookie.
  await call('read',primary,{Authorization:'Bearer '+token},{},401);
  await call('home',primary,{Cookie:'__Host-nekomu='+token},{revision:1,data},401);
  // A second home cannot take over a key that is already in use.
  await call('home',primary,b.credentials,{revision:0,data:adopted});
  await call('desktop/allow',primary,b.credentials,{key},409);
  // An approval left alone lapses. One in use lasts.
  await call('desktop/allow',primary,a.credentials,{key:await hash(other)});
  clock += 601000;
  assert.equal((await app('home',other)).status,401);
  assert.equal((await app('home')).status,200);
  assert.equal((await call('homes',primary,a.credentials)).desktops,1);
  // The oldest of too many is forgotten.
  for (let i = 0; i < 5; i++) {
    clock += 1000;
    await call('desktop/allow',primary,a.credentials,{key:await hash('0'.repeat(63)+i)});
  }
  assert.equal((await app('home')).status,401);
  assert.equal((await app('home','0'.repeat(63)+4)).status,200);
  assert.equal((await app('leave','0'.repeat(63)+4)).status,200);
  assert.equal((await app('home','0'.repeat(63)+4)).status,401);
  assert.equal((await app('home','0'.repeat(63)+3)).status,200);
  assert.equal((await call('desktop/stop',primary,a.credentials)).desktops,0);
  assert.equal((await app('home','0'.repeat(63)+3)).status,401);
  assert.equal(sql.prepare('SELECT count(*) AS n FROM desktops').get().n,0);
});

test('outings to the desktop are agreed a day ahead and shared with the room',async t => {
  const {call,sql,env} = harness(t);
  let clock = Date.parse('2026-12-22T00:00:00Z');
  t.mock.method(Date,'now',()=>clock);
  const now = () => clock/1000;
  const hash = async s => Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
  const token = 'ab'.repeat(32), second = 'cd'.repeat(32);
  const app = async (body,bearer = token,status = 200) => {
    const res = await worker.fetch(new Request(primary+'/api/v1/desktop/home',{method:'POST',
      headers:{Authorization:'Bearer '+bearer,...(body && {'Content-Type':'application/json'})},body:body && JSON.stringify(body)}),env);
    assert.equal(res.status,status);
    const {cat,plan} = await res.json();
    return {cat,plan};
  };
  const none = {cat:null,plan:[]};
  const a = await call('session',primary,{}, {},201);
  const adopted = snapshot(storage({...entries,'nekomu.household.v3':{...home,owned:3}}));
  await call('home',primary,a.credentials,{revision:0,data:adopted});
  for (const s of [token,second]) await call('desktop/allow',primary,a.credentials,{key:await hash(s)});
  const look = async () => (await call('visits',primary,a.credentials,{visible:true})).desktop;
  // Connecting alone takes nobody away, nor does a cat of another home.
  for (const s of [token,second]) assert.deepEqual(await app(undefined,s),none);
  assert.deepEqual(await app({cat:5}),none);
  await app({cat:'99'},token,400);
  assert.deepEqual(await look(),[]);
  const first = await app({cat:99});
  assert.equal(first.plan[0][0],now());
  assert.ok(first.plan.at(-1)[1] >= now()+86400);
  first.plan.forEach(([from,until],i) => {
    assert.ok(until-from >= 3600 && until-from <= 10800);
    if (i) assert.ok(from-first.plan[i-1][1] >= 900 && from-first.plan[i-1][1] <= 2700);
  });
  // The room is given the very same times. Asking again only adds to the end.
  assert.deepEqual(await look(),[first]);
  assert.deepEqual(await app({cat:99},second),none);
  const go = {visible:true,revision:1};
  await call('visits/go',primary,a.credentials,{...go,cat:99},409);
  clock = (first.plan[0][1]+60)*1000;
  const later = await app({cat:99});
  assert.deepEqual(later.plan.slice(0,first.plan.length-1),first.plan.slice(1));
  assert.ok(later.plan.at(-1)[1] >= now()+86400);
  // At home in between, a cat may visit, but only until it is expected.
  const visit = (await call('visits/go',primary,a.credentials,{...go,cat:99})).out.find(v=>v.cat === 99);
  assert.ok(visit.until <= later.plan[0][0]);
  // Picked from the menu, it comes at once and is called back for that.
  const soon = await app({cat:99,soon:true});
  assert.equal(soon.plan[0][0],now());
  assert.ok(sql.prepare('SELECT home_at FROM trips WHERE id=?').get(visit.id).home_at <= now()+15);
  assert.deepEqual(await app({cat:99,soon:true}),soon);
  // Another cat takes over the whole arrangement.
  const swapped = await app({cat:98});
  assert.equal(swapped.cat,98);
  assert.deepEqual(await look(),[swapped]);
  assert.equal((await app({cat:99},second)).cat,99);
  assert.equal((await look()).length,2);
  assert.deepEqual(await app({cat:null}),none);
  assert.deepEqual((await look()).map(v=>v.cat),[99]);
  // A desktop that is never heard from again lets go within about a day.
  clock += 2*86400000;
  assert.deepEqual(await look(),[]);
  assert.deepEqual(await app(undefined,second),none);
});

test('whoever feels like it visits the desktop, a few at a time and never in two places',async t => {
  const {call,sql,env} = harness(t);
  let clock = Date.parse('2026-12-22T00:00:00Z');
  t.mock.method(Date,'now',()=>clock);
  const now = () => clock/1000;
  const hash = async s => Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
  const token = 'ab'.repeat(32), second = 'cd'.repeat(32);
  const app = async (body,bearer = token,status = 200) => {
    const res = await worker.fetch(new Request(primary+'/api/v1/desktop/home',{method:'POST',
      headers:{Authorization:'Bearer '+bearer,...(body && {'Content-Type':'application/json'})},body:body && JSON.stringify(body)}),env);
    assert.equal(res.status,status);
    return res.json();
  };
  const a = await call('session',primary,{}, {},201);
  const toy = {itemId:'secret-item',kind:'bear',side:0,outfit:3};
  const cats = home.cats.map(p => p.id === 99 ? {...p,favorite:toy} : p);
  await call('home',primary,a.credentials,{revision:0,data:snapshot(storage({...entries,'nekomu.household.v3':{...home,cats,owned:6}}))});
  for (const s of [token,second]) await call('desktop/allow',primary,a.credentials,{key:await hash(s)});
  const look = async () => (await call('visits',primary,a.credentials,{visible:true})).desktop;
  const flat = party => party.flatMap(({cat,plan}) => plan.map(([from,until]) => ({cat,from,until})));
  await app({party:'yes'},token,400);
  for (const s of [token,second]) assert.deepEqual((await app(undefined,s)).party,[]);
  await call('visits/go',primary,a.credentials,{visible:true,revision:1,cat:99});
  const reply = await app({party:true,soon:true}), first = reply.party;
  // The app learns which toy it is, but not the item itself.
  assert.deepEqual(reply.cats.find(p=>p.id === 99).favorite,{kind:'bear',side:0,outfit:3});
  assert.doesNotMatch(JSON.stringify([reply,await app()]),/secret-item/);
  assert.equal((await app()).cats.some(p=>p.favorite),false);
  const check = party => {
    const all = flat(party), peak = Math.max(...all.map(o => all.filter(k => k.from <= o.from && o.from < k.until).length));
    for (const {plan} of party) plan.forEach(([from,until],i) => {
      assert.ok(until-from >= 600 && until-from <= 3600);
      if (i) assert.ok(from-plan[i-1][1] >= 900,'no time at home');
    });
    assert.ok(peak <= 3,'too many at once');
    assert.ok(Math.max(...all.map(o=>o.until)) >= now()+86400-1800);
    return peak;
  };
  assert.ok(check(first) >= 2);
  assert.equal(first.length,6,'not everybody gets a turn');
  // Somebody is there nearly all the time.
  const busyAt = at => flat(first).some(o => o.from <= at && at < o.until);
  assert.ok(Array.from({length:1440},(_,i) => busyAt(now()+60*i)).filter(Boolean).length > 1300);
  assert.ok(flat(first).some(o=>o.from === now()),'nobody came at once');
  assert.deepEqual(await look(),first);
  const start = first.find(p=>p.cat === 99)?.plan[0][0];
  if (start) assert.ok(sql.prepare('SELECT home_at FROM trips WHERE cat=99').get().home_at <= Math.max(start,now()+15));
  // Asking again keeps every agreed outing.
  clock += 3*3600000;
  const later = (await app({party:true})).party;
  check(later);
  const kept = JSON.stringify(flat(later));
  for (const o of flat(first)) if (o.until > now()) assert.ok(kept.includes(JSON.stringify(o)));
  // Another computer gets cats only while they are not at the first one.
  const busy = new Set(later.map(p=>p.cat)), other = (await app({party:true,soon:true},second)).party;
  assert.ok(other.length);
  for (const o of flat(other)) assert.ok(!flat(later).some(k => k.cat === o.cat && k.from < o.until+900 && o.from < k.until+900),'in two places');
  const merged = await look();
  assert.equal(new Set(merged.map(p=>p.cat)).size,merged.length);
  assert.equal(flat(merged).length,flat(later).length+flat(other).length);
  // An older app that names a cat cannot take one of them either.
  assert.equal((await app({cat:[...busy][0]},second)).cat,null);
  assert.deepEqual((await app({party:null})).party,[]);
  assert.equal((await app({cat:[...busy][0]},second)).cat,[...busy][0]);
  assert.deepEqual((await app(undefined,second)).party,[]);
  // The home of a single cat lets it go out and come home, too.
  await call('home',primary,a.credentials,{revision:1,data:snapshot(storage({...entries,'nekomu.household.v3':{...home,owned:1}}))});
  await app({cat:null},second);
  assert.equal(check((await app({party:true})).party),1);
});

test('deleting a home leaves nothing but its ID and does not touch any other home',async t => {
  const {call,sql} = harness(t);
  const a = await call('session',primary,{}, {},201), b = await call('session',primary,{}, {},201);
  const c = await call('session',primary,{}, {},201);
  await call('home',primary,a.credentials,{revision:0,data});
  await call('home',primary,a.credentials,{revision:1,data:{...data,journals:{}}});
  await call('home',primary,b.credentials,{revision:0,data});
  await call('visits',primary,b.credentials,{visible:true});
  await call('visits/go',primary,a.credentials,{visible:true,cat:99,revision:2});
  sql.prepare("INSERT INTO passkeys(credential,owner,writer,public_key,counter) SELECT 'k',?,token_hash,'p',0 FROM devices WHERE owner=?").run(a.owner,a.owner);
  // Another browser that opened the home with the passkey is only watching.
  sql.prepare('INSERT INTO device_homes(device,home) SELECT token_hash,? FROM devices WHERE owner=?').run(a.owner,c.owner);
  const watcher = {...c.credentials,'X-Nekomu-Home':a.owner};
  const before = sql.prepare('SELECT * FROM owners WHERE id=?').get(b.owner);
  await call('homes/delete',primary,watcher,{revision:2},409);
  await call('homes/delete',primary,{...b.credentials,'X-Nekomu-Home':a.owner},{revision:2},403);
  await call('homes/delete',primary,a.credentials,{revision:1},409);
  await call('homes/delete',primary,a.credentials,{},409);
  assert.equal((await call('read',primary,a.credentials)).revision,2);
  assert.equal(sql.prepare('SELECT count(*) n FROM deleted_homes').get().n,0);
  await call('homes/delete',primary,a.credentials,{revision:2});
  for (const {name} of sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name<>'deleted_homes'").all())
    assert.ok(!JSON.stringify(sql.prepare('SELECT * FROM '+name).all()).includes(a.owner),name);
  assert.equal(sql.prepare('SELECT count(*) n FROM passkeys').get().n,0);
  assert.deepEqual(sql.prepare('SELECT * FROM owners WHERE id=?').get(b.owner),before);
  assert.equal(sql.prepare('PRAGMA foreign_key_check').all().length,0);
  // Every browser learns of it and none can write the old copy back.
  for (const headers of [{...a.credentials,'X-Nekomu-Home':a.owner},watcher]) {
    await call('read',primary,headers,{},410);
    await call('home',primary,headers,{revision:2,data},410);
  }
  const fresh = await call('session',primary,a.credentials);
  assert.notEqual(fresh.owner,a.owner);
  assert.equal(fresh.data,null);
});

test('only homes that nobody has used for two years are deleted automatically',async t => {
  const {call,sql,env} = harness(t);
  const day = 86400000, start = Date.parse('2027-01-01T00:00:00Z');
  let clock = start;
  t.mock.method(Date,'now',()=>clock);
  t.mock.method(console,'log',()=>{});
  const sweep = () => worker.scheduled({scheduledTime:clock},env);
  const adopted = snapshot(storage({...entries,'nekomu.household.v3':{...home,owned:3}}));
  const make = async () => {
    const s = await call('session',primary,{}, {},201);
    await call('home',primary,s.credentials,{revision:0,data:adopted});
    await call('home',primary,s.credentials,{revision:1,data:{...adopted,journals:{}}});
    return s;
  };
  const [gone,read,watched,app,mover] = [await make(),await make(),await make(),await make(),await make()];
  const empty = await call('session',primary,{}, {},201);
  const link = 'INSERT INTO device_homes(device,home) SELECT token_hash,? FROM devices WHERE owner=?';
  const passkey = sql.prepare("INSERT INTO passkeys(credential,owner,writer,public_key,counter) SELECT ?,owner,token_hash,'p',0 FROM devices WHERE owner=?");
  for (const s of [gone,watched]) passkey.run(s.owner,s.owner);
  // This browser began with a home it no longer opens and watches another.
  sql.prepare(link).run(watched.owner,mover.owner);
  const watcher = {...mover.credentials,'X-Nekomu-Home':watched.owner};
  await call('visits',primary,gone.credentials,{visible:true});
  await call('visits',primary,read.credentials,{visible:true});
  await call('visits/go',primary,gone.credentials,{visible:true,cat:99,revision:2});
  const token = 'ab'.repeat(32);
  const key = Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))).toString('hex');
  await call('desktop/allow',primary,app.credentials,{key});
  const desktop = async () => assert.equal((await worker.fetch(new Request(primary+'/api/v1/desktop/home',
    {method:'POST',headers:{Authorization:'Bearer '+token}}),env)).status,200);
  await desktop();
  const ids = () => sql.prepare('SELECT id FROM owners').all().map(r=>r.id).sort();
  const all = ids();
  // Looking without saving counts, as does the desktop app on its own.
  clock = start+400*day;
  await call('read',primary,read.credentials);
  await call('read',primary,watcher);
  await desktop();
  // Somebody else asking for a home does not keep it.
  await call('read',primary,{...read.credentials,'X-Nekomu-Home':gone.owner},{},409);
  sql.prepare('INSERT INTO deleted_homes(id,at) VALUES (?,?)').run('old',start/1000-86400);
  sql.prepare('INSERT INTO deleted_homes(id,at) VALUES (?,?)').run('recent',clock/1000);
  clock = start+731*day;
  await sweep();
  assert.deepEqual(ids(),all);
  assert.deepEqual(sql.prepare('SELECT id FROM deleted_homes').all().map(r=>r.id),['recent']);
  // One that comes back at the last moment stays.
  await call('read',primary,empty.credentials);
  clock = start+733*day;
  await sweep();
  assert.deepEqual(ids(),[read,watched,app,empty].map(s=>s.owner).sort());
  for (const {name} of sql.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()) {
    const rows = JSON.stringify(sql.prepare('SELECT * FROM '+name).all());
    for (const s of [gone,mover]) assert.ok(!rows.includes(s.owner),name);
  }
  assert.equal(sql.prepare('PRAGMA foreign_key_check').all().length,0);
  assert.equal((await call('read',primary,read.credentials)).revision,2);
  assert.equal((await call('session',primary,mover.credentials)).owner,watched.owner);
  await call('read',primary,gone.credentials,{},401);
  await desktop();
});

test('homes from before the opening date was kept count from the migration',async t => {
  const {sql,env} = database(t,(file,sql) => {
    if (file === '0010_opened.sql') sql.exec("INSERT INTO owners(id,created) VALUES ('early',1000)");
  });
  t.mock.method(console,'log',()=>{});
  const count = () => sql.prepare('SELECT count(*) n FROM owners').get().n;
  await worker.scheduled({scheduledTime:Date.now()+731*86400000},env);
  assert.equal(count(),1);
  await worker.scheduled({scheduledTime:Date.now()+733*86400000},env);
  assert.equal(count(),0);
});

function desktopStore() {
  const entries = new Map();
  return {
    entries,
    async put(key, value, options) { entries.set(key, {value, metadata: options?.metadata}); },
    async get(key,type) {
      const value = entries.get(key)?.value;
      if (!value) return null;
      return type === 'json' ? JSON.parse(value) : new Response(value).body;
    },
    async getWithMetadata(key) { return entries.get(key) || {value: null}; },
  };
}

test('the desktop installers and updates come only from Cloudflare, including pinned versions', async t => {
  const DESKTOP = desktopStore();
  const network = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected external download'));
  const get = (path,method='GET') => worker.fetch(new Request(primary+'/desktop/'+path,{method}),{DESKTOP});
  assert.equal((await get('update.json')).status,204);
  assert.equal((await get('nekomu.msix')).status,404);
  assert.equal((await get('update-arm64.json')).status,204);
  assert.equal((await get('nekomu-arm64.msix')).status,404);
  assert.equal((await get('update-macos.json')).status,204);
  assert.equal((await get('nekomu.dmg')).status,404);
  const winInfo = {version:'0.10.7',sha256:'ab'.repeat(32),size:7};
  const armInfo = {version:'0.10.7',sha256:'ef'.repeat(32),size:3};
  const macInfo = {version:'0.1.2',sha256:'cd'.repeat(32),size:9};
  await DESKTOP.put('latest.json',JSON.stringify({...winInfo,url:'https://example.com/'}));
  await DESKTOP.put('nekomu-0.10.7.msix','package');
  await DESKTOP.put('nekomu-0.9.5.msix','prior');
  await DESKTOP.put('latest-arm64.json',JSON.stringify(armInfo));
  await DESKTOP.put('nekomu-arm64-0.10.7.msix','arm');
  await DESKTOP.put('latest-macos.json',JSON.stringify(macInfo));
  await DESKTOP.put('nekomu-0.1.2.dmg','mac-image');
  await DESKTOP.put('nekomu-0.1.0.dmg','mac-prior');
  assert.deepEqual(await (await get('update.json')).json(),winInfo);
  assert.deepEqual(await (await get('update-arm64.json')).json(),armInfo);
  assert.deepEqual(await (await get('update-macos.json')).json(),macInfo);
  const ok = await get('nekomu.msix');
  assert.equal(ok.headers.get('Content-Type'),'application/msix');
  assert.match(ok.headers.get('Content-Disposition'),/attachment; filename="nekomu\.msix"/);
  assert.equal(await ok.text(),'package');
  const arm = await get('nekomu-arm64.msix');
  assert.equal(arm.headers.get('Content-Type'),'application/msix');
  assert.equal(arm.headers.get('Content-Disposition'),'attachment; filename="nekomu-arm64.msix"');
  assert.equal(await arm.text(),'arm');
  assert.equal((await get('nekomu-arm64.msix','HEAD')).body,null);
  assert.equal(await (await get('nekomu-arm64.msix?v=0.10.7')).text(),'arm');
  assert.equal((await get('nekomu-arm64.msix?v=0.9.5')).status,404);
  const macOk = await get('nekomu.dmg');
  assert.equal(macOk.headers.get('Content-Type'),'application/x-apple-diskimage');
  assert.match(macOk.headers.get('Content-Disposition'),/attachment; filename="nekomu\.dmg"/);
  assert.equal(await macOk.text(),'mac-image');
  assert.equal((await get('nekomu.msix','HEAD')).body,null);
  assert.equal((await get('nekomu.dmg','HEAD')).body,null);
  assert.equal(await (await get('nekomu.msix?v=0.9.5')).text(),'prior');
  assert.equal(await (await get('nekomu.dmg?v=0.1.0')).text(),'mac-prior');
  assert.equal((await get('nekomu.msix?v=0.2.1')).status,404);
  assert.equal((await get('nekomu.dmg?v=0.2.1')).status,404);
  for (const name of ['nekomu.msix','update.json','nekomu-arm64.msix','update-arm64.json','nekomu.dmg','update-macos.json'])
    assert.equal((await get(name,'POST')).status,405);
  for (const value of ['0.2','1.0.0-beta','1.0.65536','00.2.1','../other','']) {
    assert.equal((await get('nekomu.msix?v='+value)).status,400);
    assert.equal((await get('nekomu-arm64.msix?v='+value)).status,400);
    assert.equal((await get('nekomu.dmg?v='+value)).status,400);
  }
  await DESKTOP.put('latest.json',JSON.stringify({...winInfo,sha256:'bad'}));
  assert.equal((await get('update.json')).status,503);
  assert.equal((await get('update-arm64.json')).status,200);
  assert.equal((await get('update-macos.json')).status,200);
  assert.equal(network.mock.callCount(),0);
});

test('desktop update metadata stays at the edge for 60 seconds and never in the browser', async t => {
  const DESKTOP = desktopStore(), edge = new Map();
  const saved = Object.getOwnPropertyDescriptor(globalThis, 'caches');
  t.after(() => {
    if (saved) Object.defineProperty(globalThis, 'caches', saved);
    else delete globalThis.caches;
  });
  globalThis.caches = { default: {
    async put(key, response) { edge.set(key, response); },
    async match(key) {
      const hit = edge.get(key)?.clone();
      // Cloudflare's browser TTL can raise max-age on a Cache API hit.
      if (hit) hit.headers.set('Cache-Control', 'public, max-age=14400');
      return hit;
    },
  } };
  for (const suffix of ['', '-arm64', '-macos']) {
    const info = {version:'1.2.3', sha256:'ab'.repeat(32), size:42};
    const key = 'latest'+suffix+'.json', url = primary+'/desktop/update'+suffix+'.json';
    await DESKTOP.put(key, JSON.stringify(info));
    for (const method of ['GET','GET','HEAD']) {
      const pending = [];
      const response = await worker.fetch(new Request(url,{method}), {DESKTOP}, {waitUntil: p => pending.push(p)});
      await Promise.all(pending);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      if (method === 'HEAD') assert.equal(response.body, null);
      else assert.deepEqual(await response.json(), info);
      assert.equal(edge.get(url).headers.get('Cache-Control'), 'public, max-age=60');
      DESKTOP.entries.delete(key); // Subsequent reads must use the cached copy.
    }
  }
});

test('publication requires a signed identity for this workflow, environment, platform tag and file',async t => {
  const {generateKeyPair,exportJWK,SignJWT} = createRequire(new URL('../server/package.json',import.meta.url))('jose');
  const {privateKey,publicKey} = await generateKeyPair('RS256');
  const issuer = 'https://token.actions.githubusercontent.com';
  t.mock.method(globalThis,'fetch',async url => {
    assert.equal(String(url),issuer+'/.well-known/jwks');
    return Response.json({keys:[{...await exportJWK(publicKey),kid:'test',alg:'RS256'}]});
  });
  const env = {DESKTOP:desktopStore(),REGISTRATIONS:{limit:async()=>({success:true})}};
  const endpoint = primary+'/api/v1/desktop/publish';
  const armEndpoint = endpoint+'/arm64';
  const send = async (tag,overrides={},body='test package',destination=endpoint,audience=destination) => {
    const hash = Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body))).toString('hex');
    const ref = 'refs/tags/'+tag, repository = 'espresso3389/nekomu';
    const jwt = await new SignJWT({repository,repository_id:'1498025339',repository_owner_id:'1311400',
      ref,ref_type:'tag',event_name:'push',environment:'release',
      workflow_ref:repository+'/.github/workflows/desktop.yml@'+ref,...overrides})
      .setProtectedHeader({alg:'RS256',kid:'test'}).setIssuer(issuer).setAudience(audience+'/'+hash)
      .setIssuedAt().setExpirationTime('5m').sign(privateKey);
    return worker.fetch(new Request(destination,{method:'PUT',body,headers:{
      Authorization:'Bearer '+jwt,'X-Nekomu-SHA256':hash,'Content-Length':String(body.length),
    }}),env);
  };
  assert.equal((await worker.fetch(new Request(endpoint,{method:'PUT'}),env)).status,401);
  for (const claims of [{repository_id:'other'},{workflow_ref:'other'},{environment:'dev'},{event_name:'workflow_dispatch'}])
    assert.equal((await send('windows-v0.10.0',claims)).status,403);
  assert.equal((await send('desktop-v0.10.0')).status,403);
  assert.equal((await send('linux-v0.10.0')).status,403);
  assert.equal((await send('macos-v0.10.0',{},'arm',armEndpoint)).status,403);
  assert.equal((await send('windows-v0.10.0',{},'arm',armEndpoint,endpoint)).status,401);
  assert.equal((await send('windows-v0.10.0',{},'arm',endpoint,armEndpoint)).status,401);
  {
    const hash = Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('test package'))).toString('hex');
    const ref = 'refs/tags/windows-v0.10.0', repository = 'espresso3389/nekomu';
    const jwt = await new SignJWT({repository,repository_id:'1498025339',repository_owner_id:'1311400',
      ref,ref_type:'tag',event_name:'push',environment:'release',
      workflow_ref:repository+'/.github/workflows/desktop.yml@'+ref})
      .setProtectedHeader({alg:'RS256',kid:'test'}).setIssuer(issuer).setAudience(endpoint+'/'+hash)
      .setIssuedAt().setExpirationTime('5m').sign(privateKey);
    assert.equal((await worker.fetch(new Request(endpoint,{method:'PUT',body:'wrong',headers:{
      Authorization:'Bearer '+jwt,'X-Nekomu-SHA256':hash,'Content-Length':'5',
    }}),env)).status,422);
  }
  assert.equal(env.DESKTOP.entries.size,0);
  const winBytes = 'windows msix', macBytes = 'macos dmg';
  const winHash = Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(winBytes))).toString('hex');
  const macHash = Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(macBytes))).toString('hex');
  for (const v of ['0.9.1','0.10.0','0.10.0']) assert.equal((await send('windows-v'+v,{},winBytes)).status,200);
  assert.equal((await send('windows-v0.9.2',{},winBytes)).status,409);
  for (const v of ['0.9.1','0.10.0','0.10.0']) assert.equal((await send('windows-v'+v,{},'arm',armEndpoint)).status,200);
  assert.equal((await send('windows-v0.10.0',{},winBytes,armEndpoint)).status,409);
  assert.equal((await send('windows-v0.9.2',{},'arm',armEndpoint)).status,409);
  const armHash = Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('arm'))).toString('hex');
  assert.deepEqual(await env.DESKTOP.get('latest-arm64.json','json'),{version:'0.10.0',sha256:armHash,size:3});
  assert.ok(env.DESKTOP.entries.has('nekomu-arm64-0.9.1.msix'));
  for (const v of ['0.1.0','0.2.0','0.2.0']) assert.equal((await send('macos-v'+v,{},macBytes)).status,200);
  assert.equal((await send('macos-v0.1.5',{},macBytes)).status,409);
  assert.deepEqual(await env.DESKTOP.get('latest.json','json'),{version:'0.10.0',sha256:winHash,size:winBytes.length});
  assert.deepEqual(await env.DESKTOP.get('latest-macos.json','json'),{version:'0.2.0',sha256:macHash,size:macBytes.length});
  assert.ok(env.DESKTOP.entries.has('nekomu-0.9.1.msix'));
  assert.ok(env.DESKTOP.entries.has('nekomu-0.1.0.dmg'));
});
