import { browserSupportsWebAuthn, startRegistration, startAuthentication } from '@simplewebauthn/browser';
import { official, primary } from '../server/site.js';
import { api, autoSave, lock, preserveLocal, selectHome, sync } from './client.js';
import { changing, discard, metaKey, recover, save, state } from './archive.js';
import { snapshot } from './snapshot.js';
import { card, element } from './cards.js';
import { claimed, codeOf, forget } from './desktop.js';
import { words } from './words.js';
import { connectVisits } from './visits.js';

const farewell = 'nekomu.deleted.v1';
if (location.origin === primary && window.top === window.self) {
  lock(() => {
    if (recover()) return location.reload();
    let bound = state()?.owner;
    let leaving = false;
    function canSave() {
      try {
        const current = state();
        return !leaving && !changing() && current?.role !== 'watching' && (!bound || bound === current?.owner);
      } catch { return false; }
    }
    function reload() {
      leaving = true;
      location.reload();
    }
    // The reloaded page opens another home, or a new one, and says why.
    function gone(owner) {
      if (state()?.owner !== owner) return void discard(owner);
      leaving = true;
      discard(owner);
      sessionStorage.setItem(farewell,'1');
      location.reload();
    }
    addEventListener('storage', e => {
      if (e.key === metaKey && bound && bound !== state()?.owner) reload();
    });
    dispatchEvent(new CustomEvent('nekomu:connect',{detail:{canSave,connect(ui) {
      const show = install(ui,reload,gone);
      autoSave(status => {
        bound ??= state()?.owner;
        show(status);
      },gone);
      show.greet();
    }}}));
  }).catch(() => dispatchEvent(new CustomEvent('nekomu:backup',{detail:'conflict'})));
}

function desktopLinks(language,t) {
  const link = element('a',t('downloadDesktop'));
  link.href = '/desktop/' + (language === 'ja' ? '#ja' : '#en');
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.querySelector('.notesLink').after(link);

  const invite = link.cloneNode();
  invite.className = 'desktopInvite';
  invite.innerHTML = `<svg viewBox="0 0 40 40" aria-hidden="true">
    <rect x="2" y="6" width="36" height="25" rx="4" fill="#b8ded9"/>
    <path d="M20 31v5m-7 0h14M3 26h34" />
    <path d="M10 26q-2-5 0-9l-.4-6q0-2 2-1l5 4q3-1 6 0l5-4q2-1 2 1l-.4 6q2 4 0 9z" fill="#eda965"/>
    <path d="M16 14l1 2m3-2v3m4-3-1 2m-8 4v1m10-1v1m-7 2q1 1 2-1 1 2 2 1"/>
  </svg>`;
  const label = element('span');
  label.append(element('b',t('desktopInvite')),element('small',t('desktopPlatforms')));
  invite.append(label);
  document.getElementById('catPicker').append(invite);

  // Only the shortcut in the room can be dismissed. The cat list keeps its link.
  const key = 'nekomu.hideDesktopInvite';
  try {
    if (localStorage.getItem(key)) return;
  } catch { /* The shortcut can still be closed for this visit. */ }
  const shortcut = element('div',null,'desktopShortcut glass');
  const close = element('button','×');
  close.title = t('close');
  close.setAttribute('aria-label',close.title);
  close.onclick = () => {
    shortcut.remove();
    try { localStorage.setItem(key,'1'); } catch { /* Storage is optional. */ }
  };
  shortcut.append(invite.cloneNode(true),close);
  document.querySelector('nav').after(shortcut);
}

function install(ui,reload,gone) {
  const t = words(ui.language);
  connectVisits(ui,t);
  const get = id => document.getElementById(id);
  const button = element('button',t('signIn'));
  button.id = 'manageHomes';
  button.setAttribute('aria-haspopup','dialog');
  button.setAttribute('aria-controls','homePanel');
  get('catPicker').append(button);
  if (official) desktopLinks(ui.language,t);
  const panel = element('dialog');
  panel.id = 'homePanel';
  panel.setAttribute('aria-labelledby','homesTitle');
  const heading = element('div',null,'homeHeading');
  const title = element('h2',button.textContent);
  title.id = 'homesTitle';
  const close = element('button','×','homeClose');
  close.title = t('close');
  close.setAttribute('aria-label',close.title);
  close.onclick = () => panel.close();
  heading.append(title,close);
  const content = element('div');
  const status = element('p');
  status.setAttribute('role','status');
  const privacy = element('details');
  privacy.append(element('summary',t('storage')),element('p',t('records')),element('p',t('access')));
  if (official) {
    const policy = element('a',t('policy'),'homeStatsLink');
    policy.href = '/privacy/' + (ui.language === 'ja' ? '' : '#en');
    policy.target = '_blank';
    policy.rel = 'noopener';
    privacy.append(policy);
  }
  panel.append(heading,content,status,privacy);
  document.body.append(panel);

  let busy = false;
  panel.oncancel = event => { if (busy) event.preventDefault(); };
  async function run(work) {
    if (busy) return;
    busy = true;
    content.inert = close.disabled = true;
    status.textContent = t('loading');
    try {
      await work();
      status.textContent = '';
    } catch (error) {
      if (error.message === 'deleted') return gone(error.owner);
      status.textContent = error.name === 'NotAllowedError' || error.name === 'AbortError' ||
        error.code === 'ERROR_CEREMONY_ABORTED' ? '' : t('error');
    } finally {
      busy = false;
      content.inert = close.disabled = false;
    }
  }
  function action(id,label,fn,primary = false) {
    const node = element('button',label,primary ? 'homePrimary' : '');
    node.id = id;
    node.onclick = () => run(fn);
    content.append(node);
    return node;
  }
  function updateSignIn(role) {
    button.textContent = t(role ? 'signedIn' : 'signIn');
  }
  function show(status) {
    const role = state()?.role;
    const watching = role === 'watching';
    updateSignIn(role);
    const detail = watching ? {message:t('watch')} : status;
    dispatchEvent(new CustomEvent('nekomu:backup',{detail}));
    if (watching) get('saveNote').textContent = t('watch');
  }
  // A viewer may still interact with the cats. Edits must wait for an
  // explicit change of the saving device, including after a tab switch.
  function open() {
    privacy.open = false;
    title.textContent = button.textContent;
    panel.showModal();
    if (ui.hasPetEdits()) {
      content.replaceChildren(element('p',t('edits')));
      status.textContent = '';
      return;
    }
    content.replaceChildren();
    run(menu);
  }
  button.onclick = open;
  for (const id of ['savePets','saveRoom','plus','minus']) {
    get(id).addEventListener('click',e => {
      if (state()?.role !== 'watching') return;
      e.stopImmediatePropagation();
      if (id === 'savePets') {
        title.textContent = button.textContent;
        privacy.open = false;
        content.replaceChildren(element('p',t('explain')));
        status.textContent = '';
        panel.showModal();
      } else {
        ui.notify(t('watch'));
      }
    },true);
  }
  async function enroll() {
    const device = await lock(async () => {
      if (!ui.prepare()) throw new Error('unsaved');
      await sync(true);
      return state();
    });
    const optionsJSON = await api('passkey/enroll/options',device);
    const result = await startRegistration({optionsJSON});
    await api('passkey/enroll/verify',device,result);
    await menu();
  }
  async function login() {
    const session = await api('session');
    const optionsJSON = await api('passkey/open/options',session);
    const result = await startAuthentication({optionsJSON});
    const {owner} = await api('passkey/open/verify',session,result);
    await compare(owner,t('incoming'),session);
  }
  async function change(target,session,resume = false) {
    await lock(async () => {
      const current = state();
      let remote = await api('read',target);
      if (remote.revision !== target.revision) throw new Error('changed');
      const keepAs = await preserveLocal(session);
      if (resume) {
        await api('homes/resume',remote,{revision:remote.revision});
        remote = await api('read',remote);
      }
      if (state()?.owner !== current?.owner) throw new Error('changed');
      await selectHome(remote,keepAs);
      reload();
    });
  }
  async function compare(owner,label,session) {
    const remote = await api('read',{owner});
    const local = snapshot(localStorage);
    if (!local) return change(remote,session);
    const same = state()?.owner === remote.owner;
    if (same && JSON.stringify(local) === JSON.stringify(remote.data)) {
      await lock(() => sync(true));
      return menu();
    }
    title.textContent = t('choose');
    privacy.open = false;
    content.replaceChildren(element('p',t(same ? 'separate' : 'keep')));
    const stay = card(t('current'),local,ui,() => {
      if (!same) return panel.close();
      run(() => lock(async () => {
        if (state()?.owner !== owner || JSON.stringify(local) !== JSON.stringify(snapshot(localStorage)))
          throw new Error('changed');
        const copy = await api('homes/copy',session,{data:local});
        save(copy);
        reload();
      }));
    });
    stay.id = 'keepCurrent';
    const other = card(label,remote.data,ui,() => run(() => change(remote,session)));
    other.id = 'openIncoming';
    content.append(stay,other);
    if (remote.role === 'watching') content.append(element('p',t('explain')));
  }
  async function menu() {
    const {device,details} = await lock(async () => {
      const device = state() ?? await api('session');
      if (!state()) save({owner:device.owner,revision:0});
      try {
        const details = await api('homes',device);
        save({...state(),role:details.role});
        return {device,details};
      } catch (e) {
        if (!['changed','signed_out'].includes(e.message)) throw e;
        return {device};
      }
    });
    const local = snapshot(localStorage);
    updateSignIn(details?.role);
    title.textContent = button.textContent;
    content.replaceChildren();
    if (!details?.role) content.append(element('p',t('about'),'homeIntro'),element('small',t('intro')));
    content.append(card(t('current'),local || ui.preview(),ui));
    const watching = details?.role === 'watching';
    if (watching) {
      show('watching');
      content.append(element('p',t('watch'),'homeActive'),element('p',t('explain')));
      action('resumeHere',t('resume'),async () => change(await api('read',device),device,true),true);
    } else if (details?.role === 'playing') {
      content.append(element('p',t('done'),'homeActive'));
    }
    if (browserSupportsWebAuthn()) {
      action('recallCats',t(details?.role ? 'another' : 'open'),login,!details?.role);
      if (details && !details.role) action('registerCats',t('enroll'),enroll);
      content.append(element('small',t('remember')));
    } else content.append(element('p',t('unavailable')));
    const others = details?.homes.filter(h => h.owner !== device.owner) ?? [];
    const current = details?.homes.find(h => h.owner === device.owner);
    if (!watching && current?.revision > device.revision && local)
      action('compareSave',t('saved'),() => compare(device.owner,t('saved'),device));
    if (others.length) content.append(element('small',t('other')));
    for (const h of others) {
      const name = h.names.join(' · ') || t('saved');
      action('home-'+h.owner,name+' · '+ui.catCount(h.count)+' ›',
        () => compare(h.owner,t(h.registered ? 'incoming' : 'saved'),device));
    }
    if (details) {
      const box = element('div',null,'homePublic');
      const label = element('label',null,'homeToggle');
      const check = element('input');
      check.type = 'checkbox';
      check.id = 'publicHome';
      check.checked = !!details.public;
      check.disabled = watching;
      check.onchange = () => run(async () => {
        const next = check.checked;
        try {
          await api('homes/public',device,{public:next});
          details.public = next;
        } catch (err) {
          check.checked = !next;
          throw err;
        }
      });
      label.append(check,element('span',t('publicHome')));
      const link = element('a',t('openStats'),'homeStatsLink');
      link.href = '/stats/';
      link.target = '_blank';
      link.rel = 'noopener';
      box.append(label,element('small',t('publicHelp')),link);
      content.append(box);
      if (details.desktops) action('stopDesktops',t('desktopStop').replace('{0}',details.desktops),
        () => confirmStopDesktops(device,details.desktops));
    }
    if (!watching && current?.revision > 0)
      action('deleteHome',t('deleteHome'),() => confirmDelete(details.role)).classList.add('homeQuiet');
    // Adopting a cat or switching homes first is fine. The request waits.
    if (claimed() && local?.household.order.length) action('askDesktop',t('desktopTitle'),ask,true);
  }
  function confirmStopDesktops(device,count) {
    title.textContent = t('disconnect');
    privacy.open = false;
    content.replaceChildren(element('p',t('desktopStopWhat').replace('{0}',count)));
    const cancel = action('keepDesktops',t('cancel'),menu,true);
    action('disconnectDesktops',t('disconnect'),async () => {
      await api('desktop/stop',device);
      await menu();
    });
    panel.scrollTop = 0;
    // Wait until run() has made the panel interactive again.
    requestAnimationFrame(() => cancel.focus());
  }
  function confirmDelete(role) {
    const local = snapshot(localStorage);
    title.textContent = t('deleteHome');
    privacy.open = false;
    content.replaceChildren();
    if (local) content.append(card(t('current'),local,ui));
    content.append(element('p',t('deleteWhat')));
    if (role) content.append(element('p',t('deleteKey')));
    const label = element('label',null,'homeToggle');
    const check = element('input');
    check.type = 'checkbox';
    check.id = 'deleteSure';
    label.append(check,element('span',t('deleteSure')));
    content.append(label);
    const yes = action('deleteNow',t('deleteNow'),() => lock(async () => {
      await sync(true);
      const device = state();
      await api('homes/delete',device,{revision:device.revision});
      gone(device.owner);
    }),true);
    yes.disabled = true;
    check.onchange = () => { yes.disabled = !check.checked; };
    action('keepHome',t('deleteKeep'),menu);
  }
  // The desktop app opened this page. Show what it asks for and let the
  // owner compare the number before handing over its key.
  async function ask() {
    const key = claimed();
    if (!key) return menu();
    const local = snapshot(localStorage);
    title.textContent = t('desktopTitle');
    content.replaceChildren();
    if (!local?.household.order.length) {
      content.append(element('p',t('desktopEmpty')));
      if (browserSupportsWebAuthn()) action('recallCats',t('open'),login);
      return;
    }
    const code = element('p',codeOf(key),'desktopCode');
    code.id = 'desktopCode';
    content.append(card(t('current'),local,ui),element('p',t('desktopAsk')),code,element('small',t('desktopScope')));
    action('allowDesktop',t('desktopAllow'),async () => {
      const device = await lock(async () => {
        await sync(true);
        return state();
      });
      await api('desktop/allow',device,{key});
      forget();
      content.replaceChildren(element('p',t('desktopDone'),'homeActive'));
    },true);
    action('refuseDesktop',t('desktopRefuse'),async () => {
      forget();
      panel.close();
    });
  }
  show.greet = () => {
    if (sessionStorage.getItem(farewell)) {
      sessionStorage.removeItem(farewell);
      ui.notify(t('deleted'));
    }
    if (!claimed() || panel.open) return;
    privacy.open = false;
    panel.showModal();
    run(ask);
  };
  return show;
}
