// The room is suspended while the sheet is open. Keep edits in a draft
// so Cancel and Escape also undo additions, departures and moves.
const household = $('household');
const faceTemplate = document.querySelector('#pickCat > svg');
let draft, paintPortrait;

function previewPet() {
  paintPortrait ??= createPortrait();
  $('zoomPet').setAttribute('aria-pressed', draft.zoom);
  paintPortrait(draft.pets[draft.id], draft.side, draft.zoom);
}
$('zoomPet').onclick = () => {
  draft.zoom = !draft.zoom;
  previewPet();
};
$('turnPet').onclick = () => {
  draft.side *= -1;
  previewPet();
};

function catBadge(coat, pet) {
  const { base, dark, pattern } = pet?.marking ?? profiles[coat];
  const badge = faceTemplate.cloneNode(true);
  const fur = badge.querySelector('.badgeFur');
  const hex = (color) => '#' + color.toString(16).padStart(6, '0');
  fur.setAttribute('fill', hex(base));
  const chin = fur.nextElementSibling;
  const marks = badge.lastElementChild;
  if (pet?.face === 'exotic') {
    fur.setAttribute('d', 'M8 24Q7 18 9 11Q13 12 17 16Q24 13 31 16Q35 12 39 11Q41 18 40 24Q44 40 24 40Q4 40 8 24Z');
    marks.setAttribute('d', 'M16 25v3m16-3v3M22 27h4l-2 2zM21 32q3-4 6 0M12 30l-7-1m7 4-6 2m30-5 7-1m-7 4 6 2');
  }
  if (pattern === 2 || pattern === 3) {
    const patch = chin.cloneNode();
    patch.setAttribute('fill', hex(dark));
    patch.setAttribute('d', pattern === 2 ? 'M26 16Q36 9 38 23T28 29Q23 25 26 16' : 'M13 28Q24 10 35 28Q24 42 13 28');
    chin.before(patch);
  }
  if (pattern === 0 || pattern === 3) chin.remove();
  if (pattern !== 1) badge.querySelector('.stripes').remove();
  if ((base >> 16) < 100 || pattern === 3) marks.setAttribute('stroke', '#fff6df');
  if (pet?.collar) {
    const band = fur.cloneNode();
    band.removeAttribute('class');
    band.setAttribute('d', 'M12 36Q24 41 36 36L35 41Q24 46 13 41Z');
    band.setAttribute('fill', collarColors.get(pet.collar)[1]);
    band.setAttribute('stroke-width', '1');
    badge.append(band);
    if (pet.bell) {
      const bell = band.cloneNode();
      bell.setAttribute('d', 'M21 43a3 3 0 1 0 6 0a3 3 0 1 0-6 0');
      bell.setAttribute('fill', '#ffce41');
      badge.append(bell);
    }
  }
  return badge;
}

function petButton(label, action) {
  const button = document.createElement('button');
  button.textContent = tr(label);
  button.onclick = action;
  return button;
}
// Keep the nameplate live. The editor has a separate draft and never
// needs to open just to find a cat in the room.
const catPicker = $('catPicker'), roomCats = $('roomCats');
const compactPicker = matchMedia('(max-width: 620px), (max-height: 500px)');
const catKinds = { family: 'うちの猫', stray: '野良猫', guest: 'よその猫' };
// The saved order includes cats outside the room. A live cat replaces its
// own saved entry, and the remaining residents appear once in room order.
function listedCats() {
  const entries = new Map(homeOrder.slice(0,ownedCount).map(id=>[id,pets[id]]));
  for (const c of cats) {
    // A departing cat can stay controllable until its replacement arrives.
    if (isResident(c) && (isOurs(c.id) || strayProfiles.has(c.id) || guestOf(c.id))) entries.set(c.id,c);
  }
  return [...entries.values()];
}
function refreshPicker() {
  if (catPicker.hidden) return;
  const entries = listedCats();
  const count = catCount(entries.length);
  if ($('listCount').textContent !== count) $('listCount').textContent = count;
  for (const [i,c] of entries.entries()) {
    const here = c !== pets[c.id];
    let row = roomCats.children[i];
    if (row?.pet !== c) {
      const fresh = document.createElement('div');
      fresh.pet = c;
      const button = petButton('',()=>{
        if (!here) return openHousehold(c.id);
        if (!cats.includes(c) || !isResident(c)) return;
        select(c);
        focusMode(true);
        if (compactPicker.matches) togglePicker(false);
        else refreshPicker();
      });
      button.dataset.roomCat = c.id;
      if (!here) button.setAttribute('aria-haspopup','dialog');
      const label = document.createElement('span');
      label.className = 'catSummary';
      const name = document.createElement('span');
      name.textContent = displayName(c);
      const kind = document.createElement('span');
      kind.dataset.catKind = isOurs(c.id) ? 'family' : guestOf(c.id) ? 'guest' : 'stray';
      kind.textContent = tr(catKinds[kind.dataset.catKind]);
      label.append(name,kind,document.createElement('small'));
      button.title = name.textContent+' · '+kind.textContent;
      button.append(catBadge(c.coat,c),label);
      const open = petButton('',()=>openHousehold(c.id));
      open.title = tr('プロフィール')+' · '+button.title;
      open.setAttribute('aria-label',open.title);
      open.setAttribute('aria-haspopup','dialog');
      open.setAttribute('aria-controls','household');
      open.dataset.profile = c.id;
      open.append($('foldCats').querySelector('svg').cloneNode(true));
      fresh.append(button,open);
      if (row) row.replaceWith(fresh);
      else roomCats.append(fresh);
      row = fresh;
    }
    const detail = tr(here ? labels[c.mode] || temperaments[c.temper][0] :
      awayCats.has(c.id) ? 'お出かけ中' : '部屋の外');
    const button = row.firstElementChild;
    const note = button.lastElementChild.lastElementChild;
    if (note.textContent !== detail) note.textContent = detail;
    if (!here) continue;
    const active = c === selected;
    if (button.getAttribute('aria-pressed') !== String(active)) {
      button.setAttribute('aria-pressed',active);
      if (active) row.scrollIntoView({block:'nearest'});
    }
  }
  while (roomCats.children.length > entries.length) roomCats.lastElementChild.remove();
}
function togglePicker(open) {
  if (open) {
    closeExtras();
    keys.clear();
  }
  catPicker.hidden = !open;
  $('pickCat').setAttribute('aria-expanded',open);
  if (open) {
    refreshPicker();
    $('foldCats').focus({preventScroll:true});
    roomCats.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
  } else {
    $('pickCat').focus({preventScroll:true});
    roomCats.replaceChildren();
  }
  framePet();
}
$('pickCat').onclick = () => togglePicker(catPicker.hidden);
$('foldCats').onclick = () => togglePicker(false);
catPicker.addEventListener('keydown',e=>{
  if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  e.preventDefault();
  e.stopPropagation();
  const rows = [...roomCats.querySelectorAll('[data-room-cat]:enabled')];
  if (!rows.length) return;
  const i = rows.indexOf(e.target.closest('div')?.firstElementChild);
  const next = e.key === 'ArrowDown' ? i+1 : (i > 0 ? i : rows.length)-1;
  rows[next % rows.length].focus();
});
document.addEventListener('pointerdown',e=>{
  if (!catPicker.hidden && !e.target.closest('header,dialog')) togglePicker(false);
});
// Keep pending edits and the portrait in place while reading.
function setJournal(open) {
  if (open) flushJournals();
  household.classList.toggle('reading', open);
  $('journalPage').hidden = !open;
  $('petOptions').hidden = open;
  $('houseTitle').textContent = open ? tr('うちの子手帳') : tr('プロフィール');
  $('journalToggle').setAttribute('aria-expanded', open);
  $('journalToggle').lastElementChild.textContent = open ? tr('編集に戻る') : tr('うちの子手帳');
  showSaveNote();
}
function hasPetEdits() {
  if (!household.open) return false;
  return draft.count !== ownedCount || draft.order.some((id, i) => id !== homeOrder[i]) ||
    draft.order.slice(0,draft.count).some(id =>
      ['name','collar','bell'].some(k => draft.pets[id][k] !== pets[id][k]));
}
addEventListener('nekomu:connect', ({detail}) => {
  canSaveHome = detail.canSave;
  detail.connect({
    language, catCount, hasPetEdits, notify,
    strollCandidate,
    readyForTrip: id => canSaveHome() && readyForTrip(cats.find(c => c.id === id)),
    viewingRoom: () => !review && !layoutEditor.open,
    plushLabel, closeExtras,
    souvenirName(item) {
      const pet = souvenirCat(item);
      return pet ? displayName(pet) : '';
    },
    playSouvenir(item) {
      if (toyInUse(item.itemId)) return 'inUse';
      if (!toySpace()) return 'full';
      if (review || layoutEditor.open || fight) return 'walkError';
      pause(false);
      dropPlushFromSky(item.kind,item);
    },
    bindTrips(render,take) {
      renderTrip = render;
      takeToyHome = take;
      updateTripButton();
      return (out, guests, items) => {
        if (review || layoutEditor.open) return false;
        updateVisits(out, guests);
        for (const item of items) deliverSouvenir(item);
        updateTripButton();
        return true;
      };
    },
    preview: () => ({household:{count:ownedCount, order:homeOrder.slice(0,ownedCount), cats:pets}}),
    cat: p => displayName({ ...profiles[p.id], ...p }),
    badge: p => catBadge(p.coat ?? p.id, { ...profiles[p.id], ...p }),
    prepare() {
      if ((household.open && hasPetEdits()) || !canSaveHome()) return false;
      flushJournals();
      saveHousehold();
      return !storageWarning && !journalWarning && !protectSave;
    },
  });
}, {once:true});
let backupNote = '';
function showSaveNote() {
  const changes = hasPetEdits();
  const removed = homeOrder.slice(0,ownedCount).filter(id=>draft.order.indexOf(id) >= draft.count);
  $('savePets').hidden = !changes;
  $('backToCats').hidden = changes;
  $('cancelPets').textContent = tr(changes ? 'キャンセル' : '閉じる');
  $('saveNote').textContent = storageWarning || journalWarning ||
    (removed.length ? tr('保存すると「{0}」をうちの猫から外します。', removed.map(id=>displayName(pets[id])).join(' · ')) :
      changes ? tr('猫の編集はまだ保存されていません。') : tr(backupNote || 'このブラウザーに自動で記録します。'));
}
addEventListener('nekomu:backup', ({ detail }) => {
  backupNote = {
    ready: '迎えた猫を自動で預けます。',
    saved: '迎えた猫を預けました。',
    offline: '預け入れを再試行します。',
    conflict: '預け入れを停止しました。端末の記録は残ります。',
  }[detail] || detail?.message || '';
  if (household.open) showSaveNote();
});
$('journalToggle').onclick = () => {
  setJournal($('journalPage').hidden);
  showPet(draft.id);
};
household.addEventListener('cancel', (e) => {
  if (!$('journalPage').hidden) {
    e.preventDefault();
    $('journalToggle').click();
    $('journalToggle').focus();
  }
});

function showJournal(pet) {
  const { places, friends, recent } = journals[pet.id] ?? emptyJournal();
  $('journalName').textContent = displayName(pet);
  const placeList = $('journalPlaces'), friendList = $('journalFriends'), notes = $('journalRecent');
  placeList.replaceChildren();
  friendList.replaceChildren();
  notes.replaceChildren();
  function label(tag, value) {
    const el = document.createElement(tag);
    el.textContent = value;
    return el;
  }
  function discoveries(parent, counts, total, empty, render) {
    const rows = Object.entries(counts).filter(([, record]) => total(record) >= 2)
      .sort((a, b) => total(b[1]) - total(a[1]));
    if (!rows.length) return parent.append(label('p', empty));
    let target = parent;
    for (const [index, [key, record]] of rows.entries()) {
      if (index === 2) {
        target = document.createElement('details');
        target.append(label('summary', tr('ほかの記録も見る（{0}）', rows.length - 2)));
        parent.append(target);
      }
      target.append(render(key, record));
    }
  }
  discoveries(placeList, places, (n) => n, tr('同じ場所で2回くつろぐと、ここに残ります。'), (key, n) => {
    const row = document.createElement('div');
    row.append(label('strong', tr(placeNames[key])), label('small', n + tr('回')));
    return row;
  });
  discoveries(friendList, friends, (n) => n.groom + n.snuggle,
    tr('毛づくろいしたり、寄り添ったり。合計2回で、その子の名前が残ります。'), (id, n) => {
      const friend = draft.pets[id];
      const row = document.createElement('div');
      row.append(catBadge(friend.coat, friend), label('strong', displayName(friend)));
      row.append(label('small', [n.groom && tr('毛づくろい ') + n.groom + tr('回'),
        n.snuggle && tr('寄り添い ') + n.snuggle + tr('回')].filter(Boolean).join(' ・ ')));
      return row;
    });
  const stamp = new Intl.DateTimeFormat(language, {
    month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  for (const { at, scene, buddy, toy } of recent) {
    const item = document.createElement('li');
    const date = new Date(at);
    const when = label('time', stamp.format(date));
    when.dateTime = date.toISOString();
    const text = buddy != null ? tr(friendScenes[scene], displayName(draft.pets[buddy]))
      : scene === 'hug' ? tr('「{0}」をぎゅっと抱いて眠りました。', plushLabel(toy))
      : tr(journalScenes[scene][1]);
    item.append(when, label('span', text));
    notes.append(item);
  }
  if (!recent.length) notes.append(label('li', tr('最初のひとこまは何かな。なでてみたり、窓辺に誘ったりしてみましょう。')));
}

let renderTrip;
function updateTripButton() {
  if (!household.open || !draft) return;
  const pet = draft.pets[draft.id];
  const location = draft.id >= MAX_CATS ? 'よその猫' : awayCats.has(draft.id) ? 'お出かけ中' :
    household.classList.contains('detached') ? '部屋の外' : '';
  $('petInfo').textContent = [location,pet.sex,['左利き','両利き','右利き'][pet.pawBias+1]]
    .filter(Boolean).map(label=>tr(label)).join(' · ');
  const canRemove = isOurs(draft.id) && draft.count > 1 && !awayCats.has(draft.id);
  $('sendOut').hidden = $('sendOut').disabled = !canRemove;
  if (renderTrip && isOurs(draft.id)) renderTrip(draft.id);
  else $('outing').hidden = true;
}

function showPet(id, follow = false) {
  draft.id = id;
  const pet = draft.pets[id];
  const index = draft.order.indexOf(id);
  const family = index >= 0 && index < draft.count, naming = family && !isOurs(id);
  if (follow) {
    const target = cats.find(c=>c.id===id && isResident(c));
    household.classList.toggle('detached',!target);
    if (target) {
      select(target);
      focusMode(true);
    }
  }
  $('prevProfile').hidden = $('nextProfile').hidden = draft.sequence.length < 2;
  document.querySelector('.petEditor').scrollTop = 0;
  household.classList.toggle('meeting', !family);
  if ((!family || naming) && !$('journalPage').hidden) setJournal(false);
  $('journalToggle').hidden = !family || naming;
  $('meetPet').hidden = family || !draft.encounters.includes(id);
  $('welcomePet').disabled = draft.count >= ownedLimit;
  $('welcomePet').textContent = tr(draft.count >= ownedLimit ? '全員います' : '＋ 迎える');
  $('journalName').textContent = displayName(pet);
  $('journalName').hidden = naming;
  $('nameLabel').hidden = $('petName').hidden = $('petName').readOnly = !naming;
  $('petName').value = displayName(pet);
  $('petAccessories').hidden = !family;
  $('petActions').hidden = !family || draft.count < 2;
  $('petPosition').textContent = (index+1)+' / '+draft.count;
  $('petTemper').textContent = tr(temperaments[pet.temper][0]);
  $('petTraits').replaceChildren();
  for (const [key,value] of [['顔立ち',faceShapes[pet.face]],['体形',builds[pet.build][0]]]) {
    const trait = document.createElement('span');
    trait.textContent = tr(key)+' '+tr(value);
    $('petTraits').append(trait);
  }
  $('petName').placeholder = displayName(profiles[pet.id]);
  const toy = pet.favorite;
  updateTripButton();
  framePet();
  $('favoriteToy').hidden = !toy;
  $('favoriteToy').textContent = toy ? '♥ ' + plushLabel(toy) : '';
  if (!$('journalPage').hidden) {
    showJournal(pet);
    previewPet();
    return;
  }
  $('moveEarlier').disabled = index === 0;
  $('moveLater').disabled = index === draft.count - 1;
  updateChoices();
  previewPet();
}
function updateChoices() {
  const pet = draft.pets[draft.id];
  for (const b of $('collars').children) b.setAttribute('aria-pressed', b.dataset.collar === (pet.collar ?? ''));
  $('petBell').disabled = !pet.collar;
  $('petBell').setAttribute('aria-pressed', pet.bell);
  showSaveNote();
}
for (const [id, [name, color]] of [['', [tr('なし')]], ...collarColors]) {
  const button = petButton(color ? '' : name, () => {
    const pet = draft.pets[draft.id];
    pet.collar = id || null;
    if (!id) pet.bell = false;
    updateChoices();
    previewPet();
  });
  button.dataset.collar = id;
  button.title = tr(name);
  button.setAttribute('aria-label', tr(name));
  if (color) button.style.setProperty('--swatch', color);
  $('collars').append(button);
}
$('petBell').onclick = () => {
  const pet = draft.pets[draft.id];
  pet.bell = !pet.bell;
  updateChoices();
  previewPet();
};

// Navigate the same list without discarding pending changes. Visitors use
// temporary IDs outside the saved order, even if their original IDs match.
function stepProfile(step) {
  const ids = draft.sequence;
  showPet(ids[(ids.indexOf(draft.id)+step+ids.length)%ids.length],true);
}
$('prevProfile').onclick = () => stepProfile(-1);
$('nextProfile').onclick = () => stepProfile(1);
function openHousehold(id) {
  const sequence = listedCats().map(c=>c.id);
  if (!sequence.includes(id)) return;
  togglePicker(false);
  keys.clear();
  closeExtras();
  const encounters = sequence.filter(i=>strayProfiles.has(i));
  draft = { pets: pets.map(p => ({...(strayProfiles.get(p.id) ?? p)})),
    order:homeOrder.slice(), count:ownedCount, size:requested, sequence, encounters, side:1, zoom:false };
  for (const [i,guest] of guestCats) draft.pets[i] = guest.profile;
  setJournal(false);
  household.showModal();
  showPet(id,true);
}
// Keep the actual cat centred in the uncovered part of the room.
function framePet() {
  if (household.open && !household.classList.contains('detached')) {
    const box = household.getBoundingClientRect();
    const below = matchMedia('(max-width:760px) and (orientation:portrait)').matches;
    camera.setViewOffset(innerWidth,innerHeight,below ? 0 : -box.right/2,
      below ? (innerHeight-box.top)/2 : 0,innerWidth,innerHeight);
  } else if (!catPicker.hidden && !overview && !compactPicker.matches) {
    const panel = catPicker.parentElement;
    camera.setViewOffset(innerWidth,innerHeight,-(panel.offsetLeft+panel.offsetWidth)/2,0,innerWidth,innerHeight);
  } else if (camera.view?.enabled) camera.clearViewOffset();
  still = 0;
}
household.addEventListener('close', framePet);
$('backToCats').onclick = () => {
  household.close();
  togglePicker(true);
  roomCats.querySelector('[data-profile="'+draft.id+'"]')?.focus();
};
$('petName').oninput = (e) => {
  if ($('petName').readOnly) return;
  draft.pets[draft.id].name = e.target.value.trim() || profiles[draft.id].name;
};
function movePet(step) {
  const i = draft.order.indexOf(draft.id);
  draft.order.splice(i, 1);
  draft.order.splice(i + step, 0, draft.id);
  showPet(draft.id);
}
$('moveEarlier').onclick = () => movePet(-1);
$('moveLater').onclick = () => movePet(1);
$('sendOut').onclick = () => {
  $('removeTitle').textContent = tr('「{0}」をうちの猫から外しますか？',displayName(draft.pets[draft.id]));
  $('removePet').showModal();
};
$('cancelRemove').onclick = () => $('removePet').close();
$('confirmRemove').onclick = () => {
  $('removePet').close();
  const i = draft.order.indexOf(draft.id);
  if (draft.count <= 1 || awayCats.has(draft.id) || !isOurs(draft.id)) return;
  if (i < draft.size) draft.size = Math.max(1,draft.size-1);
  draft.order.splice(i,1);
  draft.count--;
  draft.order.push(draft.id);
  draft.sequence = draft.sequence.filter(id=>id!==draft.id);
  showPet(draft.order[min(i,draft.count-1)],true);
  $('cancelPets').focus();
};
$('welcomePet').onclick = () => {
  const id = draft.id;
  if (draft.count >= ownedLimit || !draft.encounters.includes(id) || draft.order.indexOf(id) < draft.count) return;
  draft.order.splice(draft.order.indexOf(id),1);
  draft.order.splice(draft.count++,0,id);
  showPet(id);
  $('petName').focus();
  $('petName').select();
};
$('cancelPets').onclick = () => household.close();
$('savePets').onclick = () => {
  if (Array.from(awayCats.keys()).some(id => draft.order.indexOf(id) >= draft.count)) {
    $('saveNote').textContent = tr('お出かけ中');
    return;
  }
  const family = draft.order.slice(0,draft.count);
  const released = homeOrder.slice(0,ownedCount).filter(id => !family.includes(id));
  for (const id of family) {
    if (!isOurs(id)) {
      const toy = pool[id]?.favoritePlush;
      pets[id].favorite = toy ? {itemId:toy.itemId,kind:toy.kind,side:toy.side,outfit:toy.outfit} : null;
    }
    editPet(draft.pets[id]);
  }
  homeOrder.splice(0, MAX_CATS, ...draft.order);
  ownedCount = draft.count;
  if (released.length) {
    for (const id of released) {
      pets[id] = {...profiles[id],temper:habitKey(profiles[id]),marking:null,collar:null,bell:false,favorite:null};
    }
  }
  count(draft.size);
  if (released.length && !storageWarning && !protectSave && canSaveHome()) forgetResidents(released);
  const c = pool[draft.id];
  if (c && c !== selected && cats.includes(c) && isResident(c)) select(c);
  household.close();
  notify(storageWarning || 'うちの猫を保存しました');
};
