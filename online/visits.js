import { api, lock, sync } from './client.js';
import { state } from './archive.js';

// Keep visit state separate from the household snapshot. A guest never
// occupies a saved slot, even when both homes chose the same default cat.
export function connectVisits(ui,t) {
  const row = document.getElementById('outing');
  const button = document.getElementById('takeWalk');
  const note = document.getElementById('tripNote');
  let snapshot, offset = 0, sequence = 0, busy = false, failed = false;
  let deadline, heartbeat, nextWalk = performance.now() + 15000;
  const time = () => Math.floor((Date.now() + offset) / 1000);
  const apply = ui.bindTrips(render);
  function render(cat) {
    row.hidden = false;
    const now = time();
    const trip = snapshot?.out.find(item => item.cat === cat);
    const away = trip && trip.until > now;
    const done = trip && !away && trip.day === Math.floor((now + 32400) / 86400);
    const left = away ? trip.until-now : 0;
    const watching = snapshot?.watching || state()?.role === 'watching';
    button.textContent = t('callBack');
    button.hidden = !away || watching;
    button.disabled = !!(busy || watching || !away || left <= 15);
    note.textContent = busy ? t('loading') : failed ? t('walkError') : done ? t(trip.visited ? 'visited' : 'walked')
      : !away ? t('walkInfo') : left <= 15 ? t('returning')
      : t(trip.visited ? 'visiting' : 'onWalk') + ' · ' + t('eta').replace('{0}',Math.ceil(left/60));
    button.onclick = away ? () => travel(cat,trip.id) : null;
  }
  // Return on the last confirmed deadline even if connectivity is lost.
  function project() {
    clearTimeout(deadline);
    if (!snapshot || document.hidden) return;
    const now = time();
    const {out,guests} = snapshot;
    const applied = apply(out.filter(v => v.until > now),
      guests.filter(v => v.arrival <= now && v.until > now));
    const events = [...out.map(v => v.until),...guests.flatMap(v => [v.arrival,v.until])];
    const next = Math.min(...events.filter(at => at > now));
    if (!applied || Number.isFinite(next))
      deadline = setTimeout(project,applied ? next*1000-offset-Date.now()+50 : 1000);
  }
  async function request(device,path,body) {
    const seq = ++sequence;
    const next = await api(path,device,body);
    if (seq !== sequence || device.owner !== state()?.owner) return;
    offset = next.now*1000-Date.now();
    snapshot = next;
    failed = false;
    project();
    return next;
  }
  async function poll() {
    clearTimeout(heartbeat);
    if (document.hidden) return;
    const device = state();
    if (device?.owner && !busy) {
      try {
        const info = await request(device,'visits',{visible:ui.viewingRoom()});
        if (info && !info.watching && performance.now() >= nextWalk) {
          nextWalk = performance.now() + 15000;
          const cat = ui.strollCandidate(info.out,info.nearby);
          if (cat !== undefined) await travel(cat);
        }
      } catch { project(); }
    }
    if (!document.hidden) heartbeat = setTimeout(poll,device ? 20000 : 2000);
  }
  async function travel(cat,trip) {
    if (busy || document.hidden) return;
    busy = true;
    const save = document.getElementById('savePets');
    save.disabled = button.disabled = true;
    note.textContent = t('loading');
    try {
      await lock(async () => {
        if (trip) return request(state(),'visits/recall',{visible:true,trip});
        if (!ui.readyForTrip(cat) || !ui.prepare()) return;
        const result = await sync(true);
        if (result?.restored) return location.reload();
        if (result?.watching || !ui.readyForTrip(cat)) return;
        const device = state();
        await request(device,'visits/go',{visible:true,cat,revision:device.revision});
      });
    } catch {
      failed = true;
      note.textContent = t('walkError');
    } finally {
      busy = save.disabled = button.disabled = false;
      project();
      if (failed && trip) poll();
    }
  }
  document.addEventListener('visibilitychange',() => {
    clearTimeout(heartbeat);
    if (!document.hidden) {
      project();
      poll();
    } else {
      clearTimeout(deadline);
      const device = state();
      if (device?.owner) api('visits',device,{visible:false}).catch(() => {});
    }
  });
  heartbeat = setTimeout(poll,1200);
}
