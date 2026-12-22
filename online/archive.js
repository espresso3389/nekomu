import { snapshot, restore, validate } from './snapshot.js';

export const metaKey = 'nekomu.device.v1';
const files = ['household.v3','journal.v2','layout.v2','layout.v1'].map(k => 'nekomu.'+k);
const archive = id => 'nekomu.local.v2.' + id;
const switching = 'nekomu.switch.v2';

export function state() {
  return JSON.parse(localStorage.getItem(metaKey) ?? 'null');
}
export function save(value) {
  const json = JSON.stringify(value);
  localStorage.setItem(metaKey,json);
  if (localStorage.getItem(metaKey) !== json) throw new Error('changed');
}
export const changing = () => !!localStorage.getItem(switching);
const read = () => files.map(key => localStorage.getItem(key));
function replace(values) {
  files.forEach((key,i) => {
    if (values[i] === null) localStorage.removeItem(key);
    else localStorage.setItem(key,values[i]);
  });
}

// The rollback marker is written before any of the live keys change.
// After a crash restore the old set as one unit before allowing uploads.
export function recover() {
  if (!changing()) return false;
  const {device, values} = JSON.parse(localStorage.getItem(switching));
  localStorage.removeItem(switching);
  replace(values);
  if (device) save(device);
  else localStorage.removeItem(metaKey);
  return true;
}

// Drop this browser's copy of a home that no longer exists.
export function discard(owner) {
  localStorage.removeItem(archive(owner));
  if (state()?.owner !== owner) return false;
  replace(files.map(() => null));
  localStorage.removeItem(switching);
  localStorage.removeItem(metaKey);
  return true;
}

export function activate(device, data, keepAs) {
  validate(data);
  const old = {device:state(), values:read()};
  const existing = old.device?.owner === device.owner ? old.values :
    JSON.parse(localStorage.getItem(archive(device.owner)) ?? 'null');
  if (keepAs && snapshot(localStorage)) {
    // Include local-only residents, inactive profiles and full journals.
    localStorage.setItem(archive(keepAs),JSON.stringify(old.values));
  }
  localStorage.setItem(switching,JSON.stringify(old));
  try {
    replace(files.map(() => null));
    if (existing) replace(existing);
    if (JSON.stringify(snapshot(localStorage)) !== JSON.stringify(data)) {
      replace(files.map(() => null));
      const home = existing && JSON.parse(existing[0]);
      const journals = existing && JSON.parse(existing[1]);
      restore(localStorage,data,home,journals);
    }
    save(device);
    localStorage.removeItem(switching);
  } catch (e) {
    recover();
    throw e;
  }
}
