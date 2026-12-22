// The desktop app opens nekomu.pet/#desktop=<hash of its key>. The fragment
// stays in this browser and the key itself never leaves the app. Keep the
// request through a reload, since the owner may switch homes first.
const waiting = 'nekomu.desktop.v1';
const isKey = s => /^[a-f0-9]{64}$/.test(s ?? '');
const limit = 600000;

export function claimed() {
  const found = /^#desktop=([a-f0-9]{64})$/.exec(location.hash)?.[1];
  if (found) {
    history.replaceState(null,'',location.pathname + location.search);
    sessionStorage.setItem(waiting,JSON.stringify({key:found,at:Date.now()}));
  }
  try {
    const {key,at} = JSON.parse(sessionStorage.getItem(waiting));
    return isKey(key) && Date.now() - at < limit ? key : null;
  } catch { return null; }
}
export const forget = () => sessionStorage.removeItem(waiting);
// The app works out the same six digits.
export function codeOf(key) {
  const n = String(parseInt(key.slice(0,8),16) % 1000000).padStart(6,'0');
  return n.slice(0,3) + ' ' + n.slice(3);
}
