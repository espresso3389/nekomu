import { api, lock, sync } from './client.js';
import { state } from './archive.js';
import { installSouvenirs } from './souvenirs.js';

// Keep visit state separate from the household snapshot. A guest never
// occupies a saved slot, even when both homes chose the same default cat.
export function connectVisits(ui,t) {
  const row = document.getElementById('outing');
  const button = document.getElementById('takeWalk');
  const note = document.getElementById('tripNote');
  let snapshot, offset = 0, sequence = 0, busy = false, failed = false;
  let deadline, heartbeat, nextWalk = performance.now() + 15000;
  const time = () => Math.floor((Date.now() + offset) / 1000);
  const shown = new Set(), departed = new Set();
  const receipts = new Set();
  // Outings to the desktop are arranged ahead, so this page can start and end
  // them by itself. Each looks like a trip while it lasts.
  const outings = () => (snapshot?.desktop ?? []).flatMap(({cat,plan}) =>
    plan.map(([from,until]) => ({id:'desktop',cat,day:0,from,until,desktop:true})));
  const present = (list,now) => list.filter(v => v.from <= now && v.until > now);
  const apply = ui.bindTrips(render,take);
  installSouvenirs(ui,t);
  async function take(trip,item) {
    const device = state();
    if (!device?.owner || snapshot?.watching || device.role === 'watching' ||
        !snapshot?.guests.some(g => g.id === trip && g.until > time())) return false;
    // A lost reply can be retried with exactly the same trip and toy.
    for (let attempt=0; attempt<2; attempt++) {
      try {
        const result = await api('visits/take',device,{trip,item});
        if (!result.taken || device.owner !== state()?.owner) return false;
        departed.add(trip);
        ui.notify(t('took').replace('{0}',ui.plushLabel(item)));
        setTimeout(project,0);
        return true;
      } catch (e) {
        if (['changed','signed_out','moved'].includes(e.message)) break;
      }
    }
    return false;
  }
  function render(cat) {
    row.hidden = false;
    const now = time();
    const trip = present(outings(),now).find(item => item.cat === cat) ?? snapshot?.out.find(item => item.cat === cat);
    const away = trip && trip.until > now;
    const done = trip && !away && trip.day === Math.floor((now + 32400) / 86400);
    const souvenir = snapshot?.items?.find(item => item.trip === trip?.id && item.at <= now);
    const left = away ? trip.until-now : 0;
    const watching = snapshot?.watching || state()?.role === 'watching';
    button.textContent = t('callBack');
    // A cat on the desktop goes home from there.
    button.hidden = !away || watching || !!trip.desktop;
    button.disabled = !!(busy || watching || !away || left <= 15);
    note.textContent = busy ? t('loading') : failed ? t('walkError') : done ? t(trip.visited ? 'visited' : 'walked')
      : !away ? t('walkInfo') : left <= 15 ? t('returning')
      : t(trip.desktop ? 'onDesktop' : trip.visited ? 'visiting' : 'onWalk') + ' · ' + t('eta').replace('{0}',Math.ceil(left/60));
    if (souvenir && !busy && !failed) note.textContent += ' ' + t('brought').replace('{0}',ui.plushLabel(souvenir));
    button.onclick = away && !trip.desktop ? () => travel(cat,trip.id) : null;
  }
  // Return on the last confirmed deadline even if connectivity is lost.
  function project() {
    clearTimeout(deadline);
    if (!snapshot || document.hidden) return;
    const now = time();
    const {out,guests,items=[]} = snapshot;
    const arrived = items.filter(item => !item.seen && item.at <= now && !shown.has(item.trip));
    const plans = outings();
    const applied = apply([...present(plans,now),...out.filter(v => v.until > now)],
      guests.filter(v => v.arrival <= now && v.until > now && !departed.has(v.id)),arrived);
    if (applied) for (const item of arrived) {
      shown.add(item.trip);
      receipts.add(item.trip);
      const name = ui.souvenirName(item);
      ui.notify((name ? name+' · ' : '') + t('brought').replace('{0}',ui.plushLabel(item)));
    }
    const events = [...plans.flatMap(v => [v.from,v.until]),...out.map(v => v.until),...guests.flatMap(v => [v.arrival,v.until]),...items.map(i=>i.at)];
    const next = Math.min(...events.filter(at => at > now));
    if (!applied || Number.isFinite(next))
      deadline = setTimeout(project,applied ? next*1000-offset-Date.now()+50 : 1000);
  }
  async function request(device,path,body) {
    const seq = ++sequence;
    const next = await api(path,device,body);
    if (seq !== sequence || device.owner !== state()?.owner) return;
    offset = next.now*1000-Date.now();
    for (const id of departed) if (!next.guests.some(g=>g.id===id)) departed.delete(id);
    if (!next.watching) for (const id of body.received ?? []) {
      if (!next.items?.some(item=>item.trip===id && !item.seen)) receipts.delete(id);
    }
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
        const info = await request(device,'visits',{visible:ui.viewingRoom(),received:[...receipts].slice(0,20)});
        if (info && !info.watching && performance.now() >= nextWalk) {
          nextWalk = performance.now() + 15000;
          const cat = ui.strollCandidate([...info.out,...outings().filter(v => v.from < time()+120)],info.nearby);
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
