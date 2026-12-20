import { plushKinds, plushDesigns } from '../src/toy-catalog.js';

// This is the entire wire format. Never send a dump of localStorage or
// references to animals that will be replaced on the receiving device.
export const limit = 20;
const ids = Array.from({ length: 100 }, (_, i) => i);
const id = v => Number.isInteger(v) && v >= 0 && v < ids.length;
const uint = v => Number.isSafeInteger(v) && v >= 0;
const optional = (v, check) => v == null || check(v);
const oneOf = values => v => values.includes(v);
const shape = (o, keys) => o && typeof o === 'object' && !Array.isArray(o) &&
  Object.keys(o).every(key => keys.includes(key));
function requireValid(ok) {
  if (!ok) throw new Error('invalid_snapshot');
}

function marking(m) {
  return shape(m, ['version', 'seed', 'base', 'dark', 'pattern', 'values']) &&
    [1,2].includes(m.version) && uint(m.seed) && m.seed <= 0xffffffff &&
    [m.base, m.dark].every(v => uint(v) && v <= 0xffffff) && uint(m.pattern) && m.pattern <= 3 &&
    Array.isArray(m.values) && m.values.length === 12*m.version && m.values.every(v => Number.isFinite(v) && v >= 0 && v < 1);
}
export function toy(o, favorite) {
  return shape(o, favorite ? ['itemId', 'kind', 'side', 'outfit'] : ['kind', 'side', 'outfit']) &&
    (!favorite || (typeof o.itemId === 'string' && o.itemId.length > 0 && o.itemId.length <= 100)) &&
    typeof o.kind === 'string' && Object.hasOwn(plushKinds,o.kind) && [-1, 0, 1].includes(o.side) &&
    (favorite && o.outfit === undefined || uint(o.outfit) && o.outfit <= plushDesigns.length);
}
function pet(p) {
  return shape(p, ['id', 'name', 'coat', 'temper', 'face', 'build', 'marking', 'favorite', 'collar', 'bell']) &&
    id(p.id) && id(p.coat) && typeof p.name === 'string' && p.name.trim() && p.name.length <= 12 &&
    ['ordinary','lively','sleepy','laidBack','cuddly','explorer'].includes(p.temper) &&
    optional(p.face, oneOf(['classic','exotic'])) && optional(p.build, oneOf(['regular','plump','round'])) &&
    optional(p.collar, oneOf(['red','blue','green','yellow','pink','violet'])) &&
    optional(p.bell, v => typeof v === 'boolean') && optional(p.marking, marking) && optional(p.favorite, o => toy(o, true));
}
const places = ['window','tower','steps','shelf','herbs','sofa','bed','zabuton','box','sun','rug'];
const scenes = [...places.filter(k => k !== 'window'), 'rain','bird','sky','pet'];
const shared = ['groom','groomed','snuggle','together','beside','nearby'];
function book(b, peers) {
  return shape(b, ['places','friends','recent']) && shape(b.places, places) &&
    Object.values(b.places).every(uint) && shape(b.friends, peers.map(String)) &&
    Object.values(b.friends).every(f => shape(f, ['groom','snuggle']) && uint(f.groom) && uint(f.snuggle)) &&
    Array.isArray(b.recent) && b.recent.length <= 6 &&
    b.recent.every(e => shape(e, ['scene','at','buddy','toy']) && uint(e.at) && e.at > 0 && e.at <= 8.64e15 &&
      (e.scene === 'hug' ? e.buddy === undefined && toy(e.toy, false) :
        e.toy === undefined && (e.buddy === undefined ? scenes.includes(e.scene) :
          peers.includes(e.buddy) && shared.includes(e.scene))));
}
function room(l) {
  const sizes = ['standard','wide'];
  const pieces = ['sofa','bed','tower','shelf','box0','box1','box2','tray','work','fern','tree','rug'];
  const looks = ['sofa','shelf','wood','carpet','tatami','garden','indoorShelf','indoorMat','gardenShelf','gardenMat'];
  return shape(l, ['active','rooms','finish','look']) && sizes.includes(l.active) &&
    optional(l.finish, oneOf(['wood','carpet','tatami','garden'])) &&
    optional(l.look, look => shape(look, looks) && Object.values(look).every(v =>
      typeof v === 'string' && /^(?:#[a-fA-F0-9]{6}|[a-z]{1,16})$/.test(v))) &&
    shape(l.rooms, sizes) && l.rooms[l.active] && Object.values(l.rooms).every(plan =>
      shape(plan, [...pieces, 'tunnel']) && pieces.every(k => Object.hasOwn(plan, k)) &&
      Object.values(plan).every(v => Array.isArray(v) && v.length === 3 &&
        v.every(n => Number.isFinite(n) && Math.abs(n) < 20) && uint(v[2]) && v[2] <= 3));
}

export function validate(data) {
  requireValid(shape(data, ['version','household','journals','layout']) && data.version === 1);
  const h = data.household;
  requireValid(shape(h, ['order','count','owned','cats','bonds']) && Array.isArray(h.order) &&
    Number.isInteger(h.count) && h.count >= 1 && h.count <= ids.length &&
    (h.owned === undefined || (Number.isInteger(h.owned) && h.count <= 40)) &&
    h.order.length <= limit &&
    h.order.length === (h.owned ?? Math.min(h.count, limit)) && h.order.every(id) && new Set(h.order).size === h.order.length);
  // A v1 save may list only the customised cats. An absent profile uses
  // the stable default for the ID in order, and never occupies another slot.
  const items = new Set(), cats = new Set(), bonds = new Set();
  requireValid(Array.isArray(h.cats) && h.cats.length <= h.order.length && Array.isArray(h.bonds));
  for (const p of h.cats) {
    requireValid(pet(p) && h.order.includes(p.id) && !cats.has(p.id));
    cats.add(p.id);
    if (p.favorite) {
      requireValid(!items.has(p.favorite.itemId));
      items.add(p.favorite.itemId);
    }
  }
  for (const entry of h.bonds) {
    requireValid(Array.isArray(entry) && entry.length === 3);
    const [a,b,n] = entry, key = Math.min(a,b) * 100 + Math.max(a,b);
    requireValid(h.order.includes(a) && h.order.includes(b) && a !== b && !bonds.has(key) &&
      Number.isFinite(n) && Math.abs(n) <= 1);
    bonds.add(key);
  }
  requireValid(shape(data.journals, h.order.map(String)) && Object.entries(data.journals)
    .every(([k,b]) => book(b, h.order.filter(i => i !== +k))) && (data.layout === null || room(data.layout)));
  return data;
}

const keys = {
  home: 'nekomu.household.v3', journal: 'nekomu.journal.v2',
  layout: 'nekomu.layout.v2', oldLayout: 'nekomu.layout.v1',
};
export function snapshot(store) {
  const read = key => store.getItem(keys[key]);
  const raw = read('home');
  const layout = read('layout'), oldLayout = read('oldLayout'), notes = read('journal');
  if (raw === null && layout === null && oldLayout === null && notes === null) return null;
  const h = raw === null ? { count: 5, owned:0, order: ids, cats: [], bonds: [] } : JSON.parse(raw);
  requireValid(shape(h, ['order','count','owned','cats','bonds']) && Array.isArray(h.order) &&
    h.order.length === ids.length && h.order.every(id) && new Set(h.order).size === ids.length &&
    Array.isArray(h.cats) && h.cats.every(p => id(p?.id)) && new Set(h.cats.map(p => p.id)).size === h.cats.length &&
    Array.isArray(h.bonds) && h.bonds.every(b => Array.isArray(b) && id(b[0]) && id(b[1])));
  requireValid(uint(h.count) && h.count > 0 && h.count <= ids.length);
  const order = h.order.slice(0, h.owned ?? Math.min(h.count, limit));
  const books = JSON.parse(notes ?? '{}');
  requireValid(shape(books, ids.map(String)));
  const journals = {};
  for (const i of order) {
    if (!Object.hasOwn(books, i)) continue;
    const b = books[i];
    requireValid(shape(b.friends, ids.map(String)));
    journals[i] = {
      places: b.places,
      friends: Object.fromEntries(Object.entries(b.friends).filter(([j]) => order.includes(+j))),
      recent: b.recent.filter(e => e.buddy === undefined || order.includes(e.buddy)),
    };
  }
  return validate({
    version: 1, household: {
      count: Math.min(h.count,40), ...(h.owned !== undefined ? {owned:h.owned} : {}), order, cats: h.cats.filter(p => order.includes(p.id)),
      bonds: h.bonds.filter(([a,b]) => order.includes(a) && order.includes(b)),
    }, journals, layout: layout !== null ? JSON.parse(layout) : oldLayout === null ? null :
      { active: 'standard', rooms: { standard: JSON.parse(oldLayout) } },
  });
}

// Restoring a legacy count keeps the family's IDs and the 100 local profiles.
export function restore(store, data, previous, books) {
  validate(data);
  if (data.household.count > 40) data = {...data,household:{...data.household,count:40}};
  requireValid(!snapshot(store));
  const head = data.household.order, tail = (previous?.order ?? ids).filter(i => !head.includes(i));
  for (let i = !previous && data.household.count > limit ? tail.length - 1 : 0; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tail[i],tail[j]] = [tail[j],tail[i]];
  }
  const household = {...data.household, order:head.concat(tail)};
  const journals = {...data.journals};
  if (previous) {
    // The same home can have local-only residents and inactive profiles.
    // Returning to it must not re-roll their order or erase their records.
    const items = new Set(household.cats.map(p => p.favorite?.itemId).filter(Boolean));
    household.cats = household.cats.concat(previous.cats.filter(p => tail.includes(p.id)).map(p =>
      items.has(p.favorite?.itemId) ? {...p, favorite:null} : p));
    household.bonds = household.bonds.concat(previous.bonds.filter(([a,b]) => tail.includes(a) || tail.includes(b)));
    for (const id of tail) if (books?.[id]) journals[id] = books[id];
  }
  const values = [[keys.home, household], [keys.journal, journals]];
  if (data.layout) values.push([keys.layout, data.layout]);
  const written = [];
  try {
    for (const [key, value] of values) {
      store.setItem(key, JSON.stringify(value));
      written.push(key);
    }
    requireValid(JSON.stringify(snapshot(store)) === JSON.stringify(data));
  } catch (error) {
    for (const key of written) store.removeItem(key);
    throw error;
  }
}
