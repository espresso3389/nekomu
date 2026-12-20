// The journal only observes the live room. No mood, random draw or preset
// relationship can add a memory without the corresponding action.
const journalKey = 'nekomu.journal.v2';
const placeNames = {
  window: '窓辺', tower: '猫タワー', steps: '壁の階段', shelf: '本棚', sofa: 'ソファ',
  bed: 'ベッド', box: '段ボール箱', sun: '日だまり', rug: 'ラグ', herbs: '園芸棚', zabuton: '座布団',
};
const journalScenes = {
  bird: ['window', '窓辺で小鳥にくぎづけ。'],
  rain: ['window', 'ガラスを伝う雨粒を目で追っていました。'],
  sky: ['window', '窓辺からじっと空を眺めていました。'],
  tower: ['tower', '猫タワーの上で、すやすや。'],
  steps: ['steps', '壁の階段のてっぺんでお昼寝。'],
  shelf: ['shelf', '本棚の上から、部屋を見渡していました。'],
  herbs: ['herbs', '園芸棚の上で、鉢植えの隣に座っていました。'],
  zabuton: ['zabuton', '藍色の座布団で、ひと休み。'],
  sofa: ['sofa', 'ソファの上でひと休み。'],
  bed: ['bed', 'ベッドにおさまって、のんびり。'],
  box: ['box', '段ボール箱の中で丸くなって眠りました。'],
  sun: ['sun', '日だまりで、ぽかぽかひなたぼっこ。'],
  rug: ['rug', 'ラグの上でくつろいでいました。'],
  pet: [null, 'なでてもらって、ごきげん。'],
};
const friendScenes = {
  groom: '{0}の毛づくろいをしてあげました。',
  groomed: '{0}に毛づくろいしてもらいました。',
  snuggle: '{0}と寄り添ってひと休み。',
  together: '{0}とくっついて、ふたりでお昼寝。',
  beside: '{0}の寝顔のそばでひと休み。',
  nearby: '{0}のそばで、すやすや。',
};
const recentLimit = 6;
function emptyJournal() {
  return { places: {}, friends: {}, recent: [] };
}
function journalScene(c) {
  if (c.mode === 'windowWatch') return c.windowKind;
  if (c.mode === 'boxsleep' && c.den) return 'box';
  if ((c.mode === 'bedrest' || c.mode === 'highNap') && c.place === bedSpot)
    return roomFinish === 'tatami' ? 'zabuton' : 'bed';
  if (restingOnFurniture(c)) {
    if (c.place?.shelf) return roomLook[shelfKey(roomFinish)] === 'herbs' ? 'herbs' : 'shelf';
    if (spots.includes(c.place)) return 'sofa';
    if (c.mode === 'highNap' && c.place === lookout) return 'tower';
    if (c.mode === 'highNap' && c.place === wallSteps.at(-1)) return 'steps';
  }
  if (c.mode === 'plushNap' && c.plush) return 'hug';
  if (c.mode === 'pet' || c.petHand) return 'pet';
  if (REST_SNUGGLE_MODES.has(c.mode) && !c.place) {
    if (c.basking) return 'sun';
    if (range(c.p, rug.position) < rug.geometry.parameters.radius) return 'rug';
  }
  return null;
}

function journalBuddy(c) {
  const o = c.partner;
  if (c.mode === 'groom' && o?.mode === 'groomed' && o.partner === c) return o;
  const b = c.snuggleWith;
  if (b && SNUGGLE_ACTIVE_MODES.has(c.mode) && SNUGGLE_ACTIVE_MODES.has(b.mode) &&
      !c.place && !b.place && range(c.p, b.p) < .85 &&
      (b.snuggleWith !== c || c.id < b.id)) return b;
  return null;
}

// Wait for a sustained action. A change of sleeping pose or a hundred
// successive frames of the same nap still count as just one visit.
function observeJournals() {
  if (review) return;
  for (const c of cats) {
    const active = isOurs(c.id) && isResident(c) && !c.exit && !c.flight && !c.thunder;
    const scene = active && journalScene(c);
    if (!scene) c.journalStay = null;
    else if (c.journalStay?.scene !== scene) c.journalStay = { scene, start: t };
    else if (t - c.journalStay.start >= 1.25) {
      const event = { scene, at: Date.now() };
      if (scene === 'hug') {
        const { kind, side, outfit } = c.plush;
        event.toy = { kind, side, outfit };
      }
      remember(c.id, event);
      c.journalStay.start = Infinity;
    }

    const b = active && journalBuddy(c);
    const action = c.mode === 'groom' ? 'groom' : 'snuggle';
    if (!b || !isOurs(b.id) || !isResident(b) || b.exit || b.flight || b.thunder || !b.root.visible) c.journalPair = null;
    else if (c.journalPair?.id !== b.id || c.journalPair.action !== action)
      c.journalPair = { id: b.id, action, start: t };
    else if (t - c.journalPair.start >= 1.25) {
      const at = Date.now();
      const shared = (self, other) => {
        if (action === 'groom') return self === c ? 'groom' : 'groomed';
        if (self.mode === 'nap') return other.mode === 'nap' ? 'together' : 'nearby';
        return other.mode === 'nap' ? 'beside' : 'snuggle';
      };
      remember(c.id, { scene: shared(c, b), buddy: b.id, at });
      remember(b.id, { scene: shared(b, c), buddy: c.id, at });
      c.journalPair.start = Infinity;
    }
  }
}

function addMemory(book, event) {
  const { scene, buddy } = event;
  const place = journalScenes[scene]?.[0];
  if (place) book.places[place] = (book.places[place] || 0) + 1;
  if (buddy != null) {
    const counts = book.friends[buddy] ??= { groom: 0, snuggle: 0 };
    counts[scene === 'groom' || scene === 'groomed' ? 'groom' : 'snuggle']++;
  }
  book.recent.unshift(event);
  if (book.recent.length > recentLimit) book.recent.pop();
}

// Keep observations separate from the editable household. An older tab
// watching cats should never claim a profile edit or overwrite a coat.
let journals = {}, journalRaw = null, journalTimer, journalWarning = '';
const pendingMemories = [];
function readJournals() {
  const raw = localStorage.getItem(journalKey);
  if (raw === journalRaw) return;
  const loaded = raw === null ? {} : JSON.parse(raw);
  const record = (value) => value && typeof value === 'object' && !Array.isArray(value);
  if (!record(loaded)) throw Error('Invalid journal');
  const knownCat = (id) => Number.isInteger(id) && id >= 0 && id < MAX_CATS;
  const count = (n) => Number.isSafeInteger(n) && n >= 0;
  function validEvent({ scene, buddy, at, toy }, id) {
    if (typeof scene !== 'string' || !Number.isSafeInteger(at) || at <= 0 || at > 8.64e15) return false;
    if (buddy != null) return knownCat(buddy) && buddy !== id && Object.hasOwn(friendScenes, scene);
    if (scene === 'hug') return toy && typeof toy.kind === 'string' && Object.hasOwn(plushNames, toy.kind) && [-1, 0, 1].includes(toy.side) &&
      (toy.outfit === 0 || !!plushStyle(toy.outfit));
    return Object.hasOwn(journalScenes, scene);
  }
  for (const [key, book] of Object.entries(loaded)) {
    if (!knownCat(+key) || String(+key) !== key || !record(book.places) || !record(book.friends) ||
        !Array.isArray(book.recent) || book.recent.length > recentLimit ||
        !book.recent.every((event) => validEvent(event, +key)) ||
        !Object.entries(book.places).every(([place, n]) => Object.hasOwn(placeNames, place) && count(n)) ||
        !Object.entries(book.friends).every(([id, n]) => knownCat(+id) && String(+id) === id && +id !== +key && count(n.groom) && count(n.snuggle)))
      throw Error('Invalid journal');
  }
  journals = loaded;
  journalRaw = raw;
  for (const [id, event] of pendingMemories) addMemory(journals[id] ??= emptyJournal(), event);
}
// A future stray may reuse the local profile number of a former resident.
// Do not attach that resident's friendships and notes to an unrelated cat.
function forgetResidents(ids) {
  for (const key of changedBonds) {
    if (!key.split(':').some(n => ids.includes(+n))) continue;
    changedBonds.delete(key);
    affinityMap.delete(key);
  }
  flushJournals(ids);
}
function flushJournals(removed) {
  clearTimeout(journalTimer);
  journalTimer = null;
  if (journalWarning || !canSaveHome()) return;
  try {
    readJournals();
    if (Array.isArray(removed)) {
      for (const id of removed) delete journals[id];
      for (const book of Object.values(journals)) {
        for (const id of removed) delete book.friends[id];
        book.recent = book.recent.filter(event => !removed.includes(event.buddy));
      }
    }
    if (pendingMemories.length || Array.isArray(removed)) {
      const json = JSON.stringify(journals);
      localStorage.setItem(journalKey, json);
      dispatchEvent(new Event('nekomu:saved'));
      journalRaw = json;
      pendingMemories.length = 0;
    }
  } catch {
    journalWarning = '手帳を保存できません。新しい記録はこのページを開いている間だけ残ります。';
    pendingMemories.length = 0;
  }
}
function remember(id, event) {
  addMemory(journals[id] ??= emptyJournal(), event);
  if (journalWarning) return;
  pendingMemories.push([id, event]);
  journalTimer ??= setTimeout(flushJournals, 500);
}
addEventListener('pagehide', flushJournals);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushJournals();
});
flushJournals();
