// Only durable data crosses the storage boundary. No meshes, positions,
// timers or object references from the live room belong in a save.
// V1 tabs can keep saving without overwriting a newer coat or outfit.
const householdKey = 'nekomu.household.v3';
let lastHousehold = null;
let protectSave = false;
const temperaments = {
  ordinary: ['マイペース', ordinary],
  lively: ['活発', lively],
  sleepy: ['お昼寝好き', sleepy],
  laidBack: ['ごろごろ好き', laidBack],
  cuddly: ['あまえんぼう', ordinary],
  explorer: ['好奇心旺盛', ordinary],
};
const pets = profiles.map((p) => ({ ...p, temper: habitKey(p), marking: null, collar: null, bell: false, favorite: null }));
const changedBonds = new Set();
let saveTimer, storageWarning = '';
// Hosted builds can pause writes while another home is active. The
// standalone edition always keeps its original local save behaviour.
let canSaveHome = () => true;

function editPet({ id, name, coat, face, build, temper, marking = null, collar = null, bell = false }) {
  const pet = pets[id];
  const habit = temperaments[temper][1];
  Object.assign(pet, { name, coat, face, build, temper, habit, marking, collar, bell });
  const c = pool[id];
  if (!c) return;
  c.name = name;
  if (coat !== c.coat || marking !== c.marking) setCoat(c, coat, marking);
  if (collar !== c.collar || bell !== c.bell) setCollar(c, collar, bell);
  if (face !== c.face || build !== c.build) {
    setShape(c, pet);
    if (paused && cats.includes(c)) pose(c, 0);
  }
  if (temper !== c.temper) {
    c.temper = temper;
    c.habit = habit;
    resetNeeds(c);
  }
  if (c === selected) showIdentity(c);
}

function loadHousehold() {
  const validId = (id) => Number.isInteger(id) && id >= 0 && id < MAX_CATS;
  try {
    lastHousehold = localStorage.getItem(householdKey);
    const json = lastHousehold;
    if (!json) return;
    const { order, count, owned, cats: saved, bonds } = JSON.parse(json);
    if (!Array.isArray(order) || order.length !== MAX_CATS || !order.every(validId) ||
        new Set(order).size !== MAX_CATS || !Number.isInteger(count) || count < 1 || count > MAX_CATS ||
        (owned !== undefined && (!Number.isInteger(owned) || owned < 0 || owned > 20)) ||
        !Array.isArray(saved) || !Array.isArray(bonds)) throw Error('Invalid household');

    homeOrder.splice(0, MAX_CATS, ...order);
    requested = Math.min(count,40);
    ownedCount = owned ?? Math.min(count,20);
    const items = new Set();
    for (const pet of saved) {
      if (!pet || !validId(pet.id) || !validId(pet.coat) || typeof pet.name !== 'string' ||
          !pet.name.trim() || pet.name.length > 12 ||
          typeof pet.temper !== 'string' || !Object.hasOwn(temperaments, pet.temper)) continue;
      const collar = collarColors.has(pet.collar) ? pet.collar : null;
      const face = typeof pet.face === 'string' && Object.hasOwn(faceShapes, pet.face) ? pet.face : profiles[pet.id].face;
      const build = typeof pet.build === 'string' && Object.hasOwn(builds, pet.build) ? pet.build : profiles[pet.id].build;
      // Keep unknown versions intact if an older offline copy opens a newer save.
      if ((pet.marking != null && !validMarking(pet.marking)) || (pet.collar != null && !collar) ||
          (pet.face != null && pet.face !== face) || (pet.build != null && pet.build !== build) ||
          (pet.favorite?.outfit != null && pet.favorite.outfit !== 0 && !plushStyle(pet.favorite.outfit))) {
        protectSave = true;
        storageWarning = '一部の見た目を読み込めません。元のデータは上書きしません。';
      }
      editPet({ ...pet, face, build, marking: validMarking(pet.marking) ? pet.marking : null,
        collar, bell: !!collar && pet.bell === true });
      const toy = pet.favorite;
      if (toy && typeof toy.itemId === 'string' && toy.itemId && !items.has(toy.itemId) &&
          typeof toy.kind === 'string' && Object.hasOwn(plushNames, toy.kind) && [-1, 0, 1].includes(toy.side)) {
        pets[pet.id].favorite = { ...toy, outfit: plushStyle(toy.outfit) ? toy.outfit : 0 };
        items.add(toy.itemId);
      }
    }
    for (const entry of bonds) {
      if (!Array.isArray(entry)) continue;
      const [a, b, value] = entry;
      if (!validId(a) || !validId(b) || a === b || !Number.isFinite(value)) continue;
      const key = pairId(a, b);
      changedBonds.add(key);
      affinityMap.set(key, cl(value, -1, 1));
    }
  } catch {
    protectSave = lastHousehold !== null;
    storageWarning = protectSave ? '保存した猫を読み込めません。元のデータは上書きしません。'
      : '保存した猫を読み込めませんでした。';
  }
}

function saveHousehold() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (protectSave || !canSaveHome()) return;
  try {
    if (localStorage.getItem(householdKey) !== lastHousehold) {
      storageWarning = '別のタブで保存されました。再読み込みしてから編集してください。';
      return;
    }
    const json = JSON.stringify({
      order: homeOrder,
      count: requested,
      owned: ownedCount,
      cats: pets.map(({ id, name, coat, face, build, temper, marking, collar, bell, favorite }) =>
        ({ id, name, coat, face, build, temper, marking, collar, bell, favorite })),
      bonds: Array.from(changedBonds, (key) => [...key.split(':').map(Number), affinityMap.get(key)])
        .filter(([a,b]) => isOurs(a) && isOurs(b)),
    });
    localStorage.setItem(householdKey, json);
    dispatchEvent(new Event('nekomu:saved'));
    lastHousehold = json;
    storageWarning = '';
  } catch {
    storageWarning = '保存できないため、このページを開いている間だけ有効です。';
  }
}

// Batch changes caused by play. Flush before a reload or a mobile tab freeze.
function scheduleHouseholdSave() {
  if (!saveTimer && !storageWarning) saveTimer = setTimeout(saveHousehold, 500);
}
function flushHousehold() {
  if (saveTimer) saveHousehold();
}
addEventListener('pagehide', flushHousehold);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) flushHousehold();
});
loadHousehold();
