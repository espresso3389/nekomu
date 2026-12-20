import { snapshot, restore, validate } from './snapshot.js';

export const primary = 'https://nekomu.pet';
export const legacy = 'https://espresso3389.github.io';
const metaKey = 'nekomu.device.v1';
const source = location.origin === legacy && location.pathname.startsWith('/nekomu/');
const destination = location.origin === primary;
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const check = ok => { if (!ok) throw new Error('changed'); };
const state = () => JSON.parse(localStorage.getItem(metaKey) ?? 'null');
function save(value) {
  localStorage.setItem(metaKey, JSON.stringify(value));
  check(equal(state(), value));
}
export const lock = fn => navigator.locks ? navigator.locks.request(metaKey, fn) : fn();

async function api(action, device, body = {}) {
  check(source || destination);
  const headers = { 'Content-Type': 'application/json' };
  if (source && device) {
    check(/^[a-f0-9]{64}$/.test(device.token));
    headers.Authorization = 'Bearer ' + device.token;
  }
  const response = await fetch(primary + '/api/v1/' + action, {
    method: action === 'home' ? 'PUT' : 'POST',
    headers, body: JSON.stringify(body), redirect: 'error',
    credentials: source ? 'omit' : 'same-origin', cache: 'no-store',
    signal: AbortSignal.timeout(12000),
  });
  if (response.status === 410) throw new Error('moved');
  if ([401,403,409,422].includes(response.status)) throw new Error('changed');
  if (!response.ok) throw new Error('offline');
  return response.json();
}

async function openDevice(device, movingTo) {
  const empty = destination && device?.revision === 0 && !device.pending && !snapshot(localStorage);
  const remote = await api(device && !empty ? 'read' : 'session', device);
  // A successful claim may have lost its response. The same cookie is
  // already attached to the home we were importing in that case.
  if (movingTo && remote.owner === movingTo) return { remote };
  if (empty && device.owner !== remote.owner && !snapshot(localStorage)) {
    // Either an empty session lost its cookie or the browser closed after
    // the atomic claim and before restoring localStorage.
    device = { owner: remote.owner, revision: 0 };
    save(device);
  }
  if (device) check(remote.owner === device.owner);
  else {
    check(!state());
    device = { owner: remote.owner, revision: 0 };
    if (source) device.token = remote.token;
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
async function sync(moving = false) {
  const previous = state();
  let data = snapshot(localStorage);
  if (moving && !data && !previous) return null;
  if (!moving && lastSaved && equal(data, lastSaved.data) && equal(previous, lastSaved.device))
    return { saved: true };
  const { device, remote } = await openDevice(previous);
  if (!data && !remote.data) return null;
  if (!data && remote.data) {
    check(!snapshot(localStorage));
    restore(localStorage, remote.data);
    data = remote.data;
    if (!moving) {
      accept(device, remote);
      return { restored: true };
    }
  }
  check(data && equal(data, snapshot(localStorage)));
  if (!equal(data, remote.data)) {
    check(remote.revision === device.revision || (remote.revision === device.revision + 1 &&
      device.pending === await fingerprint(remote.data)));
    device.pending = await fingerprint(data);
    save(device);
    const written = await api('home', device, { revision: remote.revision, data });
    delete device.pending;
    accept(device, written);
  } else {
    delete device.pending;
    accept(device, remote);
  }
  if (!moving) {
    lastSaved = { device, data };
    return { saved: true };
  }
  const proof = await api('read', device);
  check(proof.owner === device.owner && proof.revision === device.revision && equal(proof.data, data));
  const { ticket } = await api('handoff', device, { revision: proof.revision });
  check(equal(snapshot(localStorage), data) && /^[a-f0-9]{64}$/.test(ticket));
  return { ticket, owner: device.owner };
}

export async function startMove() {
  check(source);
  return lock(() => sync(true));
}
export async function finishMove({ ticket, owner }) {
  check(destination && /^[a-f0-9]{64}$/.test(ticket) && typeof owner === 'string');
  return lock(async () => {
    const previous = state();
    const local = snapshot(localStorage);
    // Never replace a different room or merge two people's pets.
    if (local) {
      if (previous?.owner !== owner) throw new Error('occupied');
      return;
    }
    const { remote } = await openDevice(previous, owner);
    if (remote.data && remote.owner !== owner) throw new Error('occupied');
    check(!snapshot(localStorage));
    const claimed = remote.data ? remote : await api('claim', null, { ticket, owner });
    check(claimed.owner === owner && claimed.revision > 0);
    validate(claimed.data);
    restore(localStorage, claimed.data);
    save({ owner, revision: claimed.revision });
  });
}

export function autoSave(status) {
  if (!source && !destination) return;
  let timer, busy = false, dirty = false, retry = 5000;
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
      const result = await lock(() => sync());
      if (result?.restored) return location.reload();
      status(result?.saved ? 'saved' : 'ready');
      retry = 5000;
    } catch (e) {
      if (['changed','moved','invalid_snapshot'].includes(e.message) || e instanceof SyntaxError) status('conflict');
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
  addEventListener('nekomu:saved', () => { status('ready'); schedule(); });
}
