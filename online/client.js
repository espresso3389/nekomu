import { snapshot, restore } from './snapshot.js';
import { activate, changing, metaKey, save, state } from './archive.js';
import { primary } from '../server/site.js';

const destination = location.origin === primary;
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const check = ok => { if (!ok) throw new Error('changed'); };
export const lock = fn => navigator.locks ? navigator.locks.request(metaKey, fn) : fn();

export async function api(action, device, body = {}) {
  check(destination);
  const headers = { 'Content-Type': 'application/json' };
  if (device && action !== 'session') headers['X-Nekomu-Home'] = device.owner;
  const response = await fetch(primary + '/api/v1/' + action, {
    method: action === 'home' ? 'PUT' : 'POST',
    headers, body: JSON.stringify(body), redirect: 'error',
    credentials: 'same-origin', cache: 'no-store',
    keepalive: action === 'visits' && !body.visible,
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 410) {
    const deleted = (await response.json()).error === 'deleted';
    throw Object.assign(new Error(deleted ? 'deleted' : 'moved'),{owner:device?.owner});
  }
  if (response.status === 401) throw new Error('signed_out');
  if (action === 'home' && response.status === 409 && (await response.json()).error === 'watching') {
    if (device.owner === state()?.owner) save({...device,role:'watching'});
    throw new Error('changed');
  }
  if ([401,403,409,422].includes(response.status)) throw new Error('changed');
  if (!response.ok) throw new Error('offline');
  const result = await response.json();
  // Pre-adoption homes had no distinction between owned and called cats.
  // Never import that roster through a cookie after a local reset.
  if (result.data?.household && result.data.household.owned === undefined) {
    result.data = {...result.data,household:{count:5,owned:0,order:[],cats:[],bonds:[]},journals:{}};
  }
  return result;
}

async function openDevice(device) {
  const empty = destination && device?.revision === 0 && !device.pending && !snapshot(localStorage);
  const remote = await api(device && !empty ? 'read' : 'session', device);
  if (empty && device.owner !== remote.owner && !snapshot(localStorage)) {
    device = { owner: remote.owner, revision: 0 };
    save(device);
  }
  if (device) check(remote.owner === device.owner);
  else {
    check(!state());
    device = { owner: remote.owner, revision: 0 };
    save(device);
  }
  return { device, remote };
}

function accept(device, remote) {
  check(remote.owner === device.owner && remote.revision >= device.revision);
  check(state()?.owner === device.owner);
  device.revision = remote.revision;
  save(device);
}

// A response may go missing after the server commits. Save the pending
// fingerprint before sending, so a later edit can safely follow that write.
async function fingerprint(data) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data)));
  return Array.from(new Uint8Array(hash)).join('.');
}
let lastSaved;
export async function sync(refresh = false) {
  check(!changing());
  const previous = state();
  let data = snapshot(localStorage);
  if (!refresh && lastSaved && equal(data, lastSaved.data) && equal(previous, lastSaved.device))
    return { saved: true };
  const { device, remote } = await openDevice(previous);
  if (destination) {
    device.role = remote.role;
    save(device);
    if (remote.role === 'watching') {
      if (!data || (refresh && remote.revision > device.revision && device.base === await fingerprint(data))) {
        check(equal(data,snapshot(localStorage)));
        await selectHome(remote);
        return {restored:true};
      }
      return {watching:true};
    }
  }
  if (!data && !remote.data) return null;
  if (!data && remote.data) {
    check(!snapshot(localStorage));
    restore(localStorage, remote.data);
    data = remote.data;
    device.base = await fingerprint(data);
    accept(device, remote);
    return { restored: true };
  }
  check(data && equal(data, snapshot(localStorage)));
  if (!equal(data, remote.data)) {
    if (refresh && remote.data && device.revision < remote.revision && device.base === await fingerprint(data)) {
      check(equal(data,snapshot(localStorage)));
      await selectHome(remote);
      return {restored:true};
    }
    check(remote.revision === device.revision || (remote.revision === device.revision + 1 &&
      device.pending === await fingerprint(remote.data)));
    device.pending = await fingerprint(data);
    save(device);
    const written = await api('home', device, { revision: remote.revision, data });
    device.base = device.pending;
    delete device.pending;
    accept(device, written);
  } else {
    device.base = await fingerprint(data);
    delete device.pending;
    accept(device, remote);
  }
  lastSaved = { device, data };
  return { saved: true };
}

export async function selectHome(remote, keepAs) {
  check(destination && remote.data && remote.revision > 0);
  const {owner,revision,role,data} = remote;
  const base = await fingerprint(data);
  activate({owner,revision,role,base},data,keepAs);
  lastSaved = null;
}

// Preserve a divergent local save under its own identity. In the usual
// case the original home already has an identical copy on the server.
export async function preserveLocal(session) {
  const local = snapshot(localStorage);
  if (!local) return;
  const current = state();
  let original;
  if (current) {
    try { original = await api('read',current); }
    catch (e) { if (!['changed','signed_out'].includes(e.message)) throw e; }
  }
  if (original && (equal(original.data,local) || current.base === await fingerprint(local))) return current.owner;
  if (original && original.role !== 'watching' && current.revision === original.revision) {
    await api('home',current,{revision:current.revision,data:local});
    return current.owner;
  }
  return (await api('homes/copy',session,{data:local})).owner;
}

export function autoSave(status, deleted) {
  if (!destination) return;
  let timer, busy = false, dirty = false, retry = 5000, first = true;
  function schedule(delay = 2000) {
    dirty = true;
    if (!timer && !busy) timer = setTimeout(upload, delay);
  }
  async function upload() {
    timer = null;
    busy = true;
    dirty = false;
    let delay = 2000;
    try {
      const result = await lock(() => sync(first));
      first = false;
      if (result?.restored) return location.reload();
      status(result?.watching ? 'watching' : result?.saved ? 'saved' : 'ready');
      retry = 5000;
    } catch (e) {
      if (e.message === 'deleted') deleted(e.owner);
      else if (['changed','moved','invalid_snapshot','signed_out'].includes(e.message) || e instanceof SyntaxError) status('conflict');
      else {
        status('offline');
        dirty = true;
        delay = retry;
        retry = Math.min(retry * 2, 300000);
      }
    } finally {
      busy = false;
      if (dirty) schedule(delay);
    }
  }
  status('ready');
  schedule(0);
  addEventListener('online', () => { clearTimeout(timer); timer = null; schedule(0); });
  addEventListener('pageshow', e => { if (e.persisted) location.reload(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && state()?.role) { lastSaved = null; schedule(0); }
  });
  // Another device can take over even if this room is paused. The SQL
  // condition protects every save independently of this display refresh.
  setInterval(() => {
    if (!document.hidden && state()?.role === 'playing' && !busy && !timer) {
      lastSaved = null;
      schedule(0);
    }
  }, 60000);
  addEventListener('nekomu:saved', () => { status('ready'); schedule(); });
}
