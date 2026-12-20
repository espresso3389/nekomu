// The room is suspended while the sheet is open. Keep edits in a draft
// so Cancel and Escape also undo additions, departures and moves.
const household = $('household');
const coatChoices = new Map([
  [0, tr('茶トラ')], [1, tr('サバ白')], [2, tr('黒')], [3, tr('白')],
  [15, tr('三毛')], [13, tr('キジ白')], [19, tr('シャム')], [7, tr('ブルー')],
]);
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

function tryMarking(coat, marking) {
  const pet = draft.pets[draft.id];
  pet.history.push({ coat: pet.coat, marking: pet.marking });
  pet.coat = coat;
  pet.marking = marking;
  updateChoices();
  previewPet();
}
$('shuffleMark').onclick = () => {
  const { coat } = draft.pets[draft.id];
  tryMarking(coat, drawMarking(coat, crypto.getRandomValues(new Uint32Array(1))[0]));
};
$('undoMark').onclick = () => {
  const pet = draft.pets[draft.id];
  Object.assign(pet, pet.history.pop());
  updateChoices();
  previewPet();
};

function catBadge(coat, pet) {
  const { base, dark, pattern } = profiles[coat];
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
  note.textContent = tr(temperaments[pet.temper][0]);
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
  const changes = draft.count !== requested || draft.order.some((id, i) => id !== homeOrder[i]) ||
    draft.pets.some((p) => ['name', 'face', 'build', 'coat', 'marking', 'temper', 'collar', 'bell'].some((k) => p[k] !== pets[p.id][k]));
  $('savePets').hidden = open && !changes;
  $('cancelPets').textContent = open && !changes ? tr('閉じる') : tr('キャンセル');
  showSaveNote(open, changes);
}
let backupNote = '';
function showSaveNote(open, changes) {
  $('saveNote').textContent = tr(open
    ? journalWarning || storageWarning || (changes ? '猫の編集はまだ保存されていません。' : backupNote || 'このブラウザーに自動で記録します。')
    : storageWarning || backupNote || 'このブラウザーに保存します。');
}
addEventListener('nekomu:backup', ({ detail }) => {
  backupNote = {
    ready: '先頭20匹まで自動で預けます。',
    saved: '先頭20匹まで預けました。',
    offline: '預け入れを再試行します。',
    conflict: '預け入れを停止しました。端末の記録は残ります。',
  }[detail];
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

function showPet(id) {
  draft.id = id;
  const pet = draft.pets[id];
  const index = draft.order.indexOf(id);
  for (const row of $('petList').children) row.setAttribute('aria-pressed', +row.dataset.cat === id);
  $('petList').children[index].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  document.querySelector('.petEditor').scrollTop = 0;
  $('petName').value = displayName(pet);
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
  $('sendOut').disabled = draft.count === 1;
  const choices = new Map(coatChoices);
  if (!choices.has(id)) choices.set(id, tr('元の柄'));
  $('coats').replaceChildren();
  for (const [coat, name] of choices) {
    const button = petButton(name, () => {
      if (pet.coat === coat) return;
      // Picking a different palette and coming back must recover the same draw.
      const last = pet.history.findLast((item) => item.coat === coat);
      tryMarking(coat, last?.marking ?? null);
    });
    button.prepend(catBadge(coat));
    button.dataset.coat = coat;
    $('coats').append(button);
  }
  updateChoices();
  previewPet();
}
function updateChoices() {
  const pet = draft.pets[draft.id];
  $('undoMark').disabled = !pet.history.length;
  for (const b of $('faces').children) b.setAttribute('aria-pressed', b.dataset.face === pet.face);
  for (const b of $('builds').children) b.setAttribute('aria-pressed', b.dataset.build === pet.build);
  for (const b of $('collars').children) b.setAttribute('aria-pressed', b.dataset.collar === (pet.collar ?? ''));
  $('petBell').disabled = !pet.collar;
  $('petBell').setAttribute('aria-pressed', pet.bell);
  for (const b of $('coats').children) b.setAttribute('aria-pressed', +b.dataset.coat === pet.coat);
  for (const b of $('tempers').children) b.setAttribute('aria-pressed', b.dataset.temper === pet.temper);
  updatePetLabel();
}
for (const [key, choices] of [['face', faceShapes], ['build', builds]]) {
  for (const [id, choice] of Object.entries(choices)) {
    const button = petButton(key === 'face' ? choice : choice[0], () => {
      draft.pets[draft.id][key] = id;
      draft.zoom = key === 'face';
      updateChoices();
      previewPet();
    });
    button.dataset[key] = id;
    $(key + 's').append(button);
  }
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
for (const [key, [name]] of Object.entries(temperaments)) {
  const button = petButton(name, () => {
    draft.pets[draft.id].temper = key;
    updateChoices();
  });
  button.dataset.temper = key;
  $('tempers').append(button);
}

function renderRoster(id) {
  $('petCount').textContent = catCount(draft.count);
  $('petList').replaceChildren();
  $('candidate').replaceChildren();
  for (const [i, catId] of draft.order.entries()) {
    const pet = draft.pets[catId];
    if (i >= draft.count) {
      $('candidate').add(new Option(displayName(pet) + ' ・ ' + tr(temperaments[pet.temper][0]), catId));
      continue;
    }
    const row = petButton('', () => showPet(catId));
    row.dataset.cat = catId;
    updatePetLabel(row);
    $('petList').append(row);
  }
  const full = draft.count === MAX_CATS;
  if (full) $('candidate').add(new Option(tr('全員います')));
  $('candidate').disabled = $('welcomePet').disabled = full;
  showPet(id);
}

$('editCats').onclick = () => {
  keys.clear();
  closeExtras();
  draft = { pets: pets.map((p) => ({ ...p, history: [] })), order: homeOrder.slice(), count: requested, side: 1, zoom: false };
  setJournal(false);
  household.showModal();
  renderRoster(rank[selected.id] < requested ? selected.id : homeOrder[0]);
};
$('petName').oninput = (e) => {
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
  draft.order.splice(i, 1);
  draft.count--;
  draft.order.splice(draft.count, 0, draft.id);
  renderRoster(draft.order[min(i, draft.count - 1)]);
};
$('welcomePet').onclick = () => {
  const id = +$('candidate').value;
  draft.order.splice(draft.order.indexOf(id), 1);
  draft.order.splice(draft.count, 0, id);
  draft.count++;
  renderRoster(id);
};
$('cancelPets').onclick = () => household.close();
$('savePets').onclick = () => {
  for (const pet of draft.pets) editPet(pet);
  homeOrder.splice(0, MAX_CATS, ...draft.order);
  count(draft.count);
  const c = pool[draft.id];
  if (c && c !== selected && cats.includes(c) && isResident(c)) select(c);
  household.close();
  notify(storageWarning || 'うちの猫を保存しました');
};
