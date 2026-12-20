// The room is suspended while the sheet is open. Keep edits in a draft
// so Cancel and Escape also undo additions, departures and moves.
const household = $('household');
const faceTemplate = document.querySelector('#editCats > svg');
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
function updatePetLabel(row = $('petList').querySelector('[aria-pressed="true"]')) {
  const pet = draft.pets[+row.dataset.cat];
  const text = document.createElement('span');
  text.textContent = displayName(pet);
  const note = document.createElement('small');
  const stray = !draft.order.slice(0,draft.count).includes(pet.id);
  row.classList.toggle('stray',stray);
  note.textContent = stray ? tr('野良猫') : awayCats.has(pet.id) ? tr('お出かけ中') : tr(temperaments[pet.temper][0]);
  text.append(note);
  row.replaceChildren(catBadge(pet.coat, pet), text);
}
// The cat list, pending edits and portrait stay in place while reading.
function setJournal(open) {
  if (open) flushJournals();
  household.classList.toggle('reading', open);
  $('journalPage').hidden = !open;
  $('petOptions').hidden = open;
  $('houseTitle').textContent = open ? tr('うちの子手帳') : tr('うちの猫');
  $('journalToggle').setAttribute('aria-expanded', open);
  $('journalToggle').lastElementChild.textContent = open ? tr('編集に戻る') : tr('うちの子手帳');
  const changes = hasPetEdits();
  $('savePets').hidden = open && !changes;
  $('cancelPets').textContent = open && !changes ? tr('閉じる') : tr('キャンセル');
  showSaveNote(open, changes);
}
function hasPetEdits() {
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
    bindTrips(render) {
      renderTrip = render;
      updateTripButton();
      return (out, guests) => {
        if (review || layoutEditor.open) return false;
        updateVisits(out, guests);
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
function showSaveNote(open, changes) {
  if (draft && homeOrder.slice(0,ownedCount).some(id=>draft.order.indexOf(id) >= draft.count)) {
    $('saveNote').textContent = tr('保存するとお別れです。元には戻せません。');
    return;
  }
  $('saveNote').textContent = tr(open
    ? journalWarning || storageWarning || (changes ? '猫の編集はまだ保存されていません。' : backupNote || 'このブラウザーに自動で記録します。')
    : storageWarning || backupNote || 'このブラウザーに保存します。');
}
addEventListener('nekomu:backup', ({ detail }) => {
  backupNote = {
    ready: '迎えた猫を自動で預けます。',
    saved: '迎えた猫を預けました。',
    offline: '預け入れを再試行します。',
    conflict: '預け入れを停止しました。端末の記録は残ります。',
  }[detail] || detail?.message || '';
  if (household.open) showSaveNote(!$('journalPage').hidden, !$('savePets').hidden);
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
  $('sendOut').disabled = draft.count === 1 || awayCats.has(draft.id);
  if (renderTrip && isOurs(draft.id)) renderTrip(draft.id);
  else $('outing').hidden = true;
}

function showPet(id) {
  draft.id = id;
  const pet = draft.pets[id];
  const index = draft.order.indexOf(id);
  for (const row of $('petList').children) row.setAttribute('aria-pressed', +row.dataset.cat === id);
  $('petList').querySelector('[aria-pressed="true"]').scrollIntoView({ block: 'nearest', inline: 'nearest' });
  document.querySelector('.petEditor').scrollTop = 0;
  const family = index < draft.count, naming = family && !isOurs(id);
  household.classList.toggle('meeting', !family);
  if (!family && !$('journalPage').hidden) setJournal(false);
  $('journalToggle').hidden = !family;
  $('welcomePet').hidden = family;
  $('welcomePet').disabled = draft.count >= ownedLimit;
  $('welcomePet').textContent = tr(draft.count >= ownedLimit ? '全員います' : '＋ 迎える');
  $('petName').readOnly = !naming;
  $('petName').value = displayName(pet);
  $('petName').parentElement.querySelector('label').textContent = tr(family ? '名前' : '野良猫');
  $('petAccessories').hidden = $('petActions').hidden = !family;
  $('sendOut').hidden = !isOurs(id);
  $('petTraits').textContent = [tr(temperaments[pet.temper][0]),
    tr('顔立ち') + ' ' + tr(faceShapes[pet.face]), tr('体形') + ' ' + tr(builds[pet.build][0])].join(' ・ ');
  $('petName').placeholder = displayName(profiles[id]);
  const toy = pet.favorite;
  $('petInfo').textContent = tr(pet.sex) + '　' + [tr('左利き'), tr('両利き'), tr('右利き')][pet.pawBias + 1] +
    (toy ? '\n♥ ' + plushLabel(toy) : '');
  if (!$('journalPage').hidden) {
    showJournal(pet);
    previewPet();
    return;
  }
  $('moveEarlier').disabled = index === 0;
  $('moveLater').disabled = index === draft.count - 1;
  updateTripButton();
  updateChoices();
  previewPet();
}
function updateChoices() {
  const pet = draft.pets[draft.id];
  for (const b of $('collars').children) b.setAttribute('aria-pressed', b.dataset.collar === (pet.collar ?? ''));
  $('petBell').disabled = !pet.collar;
  $('petBell').setAttribute('aria-pressed', pet.bell);
  updatePetLabel();
  updateTripButton();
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

function renderRoster(id) {
  $('petCount').textContent = catCount(draft.count);
  $('petList').replaceChildren();
  const family = draft.order.slice(0,draft.count);
  const available = draft.encounters.filter(i => !family.includes(i));
  for (const catId of [...family,...available]) {
    const row = petButton('', () => showPet(catId));
    row.dataset.cat = catId;
    updatePetLabel(row);
    $('petList').append(row);
  }
  showPet(id);
}

$('editCats').onclick = () => {
  keys.clear();
  closeExtras();
  const encounters = strayIds.filter(id => cats.some(c => c.id === id && isResident(c)));
  draft = { pets: pets.map(p => ({...(strayProfiles.get(p.id) ?? p)})),
    order:homeOrder.slice(), count:ownedCount, size:requested, encounters, side:1, zoom:false };
  setJournal(false);
  household.showModal();
  const id = isOurs(selected.id) || encounters.includes(selected.id) ? selected.id :
    ownedCount ? homeOrder[0] : encounters[0];
  if (id === undefined) {
    household.close();
    return;
  }
  renderRoster(id);
};
$('petName').oninput = (e) => {
  if ($('petName').readOnly) return;
  draft.pets[draft.id].name = e.target.value.trim() || profiles[draft.id].name;
  updatePetLabel();
};
function movePet(step) {
  const i = draft.order.indexOf(draft.id);
  draft.order.splice(i, 1);
  draft.order.splice(i + step, 0, draft.id);
  renderRoster(draft.id);
}
$('moveEarlier').onclick = () => movePet(-1);
$('moveLater').onclick = () => movePet(1);
$('sendOut').onclick = () => {
  const i = draft.order.indexOf(draft.id);
  if (draft.count <= 1 || awayCats.has(draft.id) || !isOurs(draft.id)) return;
  if (i < draft.size) draft.size = Math.max(1,draft.size-1);
  draft.order.splice(i,1);
  draft.count--;
  draft.order.push(draft.id);
  renderRoster(draft.order[min(i,draft.count-1)]);
  showSaveNote(false,true);
};
$('welcomePet').onclick = () => {
  const id = draft.id;
  if (draft.count >= ownedLimit || !draft.encounters.includes(id) || draft.order.indexOf(id) < draft.count) return;
  draft.order.splice(draft.order.indexOf(id),1);
  draft.order.splice(draft.count++,0,id);
  renderRoster(id);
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
