const SESSION_KEY = 'nekomu.stats.admin';
const COLLAR_HEX = {
  red: '#cf4836',
  blue: '#3b73b5',
  green: '#3a8f63',
  yellow: '#d8a62d',
  pink: '#d77296',
  violet: '#7f5ab3',
};

const TEXT = {
  ja: {
    pageTitle: 'ねこむの統計 | nekomu',
    navNotes: '研究ノート',
    navRoom: 'お部屋を開く',
    title: 'ねこむの統計',
    lead: 'いま開いているおうちや「うちの猫」、お出かけ・おみやげの動向をまとめて見られます。',
    autoRefresh: '30秒ごとに更新',
    refresh: '更新',
    adminOpen: '運営者',
    adminActive: '運営者モード中',
    adminKeyLabel: '運営者キー',
    adminUnlock: '詳細を表示',
    adminLogout: '解除',
    adminInvalid: '運営者キーが一致しないか、現在無効になっています。',
    adminReady: '運営者ビュー（読み取り専用）を表示中です。',
    kpiHeading: 'サマリー',
    liveHeading: 'ライブ状況',
    liveTripsTitle: 'いまお出かけ中の猫',
    liveTripsNote: 'お名前やおうちIDは伏せた状態で表示しています。',
    recentSouvenirsTitle: '最近届いたおみやげ',
    recentSouvenirsNote: '誰かのおうちから持ち帰られた最近のぬいぐるみです。',
    publicHomesTitle: '公開中のおうち',
    publicHomesNote: '「おうちの公開を許可する」をオンにしているおうちの一覧です。',
    emptyPublicHomes: '現在公開中のおうちはありません。お部屋の「サインイン」メニューから公開を許可できます。',
    publicTag: '公開中',
    distHeading: '傾向と分布',
    adminHeading: '運営者ビュー（読み取り専用）',
    adminNote: '各おうちのプレイ時間、猫の名前や頭数、部屋の設定、お出かけの詳細を確認できます。',
    adminHomesTitle: 'おうち一覧',
    searchPlaceholder: 'ID・猫の名前で検索',
    filterAll: 'すべて',
    filterOnline: 'オンライン中',
    filterAdopted: 'うちの猫あり',
    filterPasskey: 'パスキーあり',
    filterOut: 'お出かけ中',
    sortUpdated: '最終更新順',
    sortCreated: '作成日順',
    sortAdopted: 'うちの猫数順',
    sortTotal: '累計プレイ時間順',
    sortLast: '直近1回の長さ順',
    sortDay: '過去24時間のプレイ時間順',
    playNote: '約20秒ごとに部屋の表示を確認します。計測開始前は保存などの記録が5分以内に続いた区間だけを数えるため、短めに出ます。「—」は記録不足です。',
    colPlay: 'プレイ時間（推定）',
    playTotal: '累計',
    playCurrent: '今回',
    playLast: '前回',
    playDay: '過去24時間',
    colHome: 'おうち',
    colState: '状態',
    colCounts: '頭数',
    colCats: 'うちの猫',
    colRoom: '部屋',
    colExtra: 'その他',
    adminTripsTitle: 'お出かけ詳細',
    adminSouvenirsTitle: '最近のおみやげ詳細',
    updated: t => `更新 ${t}`,
    loadError: '統計データの取得に失敗しました。少し待ってから再試行してください。',
    emptyTrips: 'いまはお出かけ中の猫はいません。',
    emptySouvenirs: 'まだおみやげの記録はありません。',
    emptyHomes: '条件に一致するおうちはありません。',
    kpi: {
      online: 'いまオンライン',
      onlineSub: (a24, a7) => `24時間: ${a24} / 7日: ${a7}`,
      homes: '総おうち数',
      homesSub: (saved, pk) => `保存済: ${saved} / パスキー: ${pk}`,
      active30: '30日アクティブ',
      active30Sub: (a24, a7) => `24h: ${a24} / 7d: ${a7}`,
      adopted: 'うちの猫 総数',
      adoptedSub: avg => `保存済おうち平均 ${avg} 匹`,
      outNow: 'いまお出かけ中',
      outSub: (v, s) => `滞在中: ${v} / お散歩中: ${s}`,
      tripsToday: '今日のお出かけ',
      tripsTodaySub: '日本時間 0時リセット',
      souvenirs: 'おみやげ総数',
      souvenirsSub: k => `くま ${k.bear} / うさぎ ${k.bunny} / さかな ${k.fish}`,
    },
    charts: {
      daily: '日別の新規おうち（直近14日・JST）',
      adoptedCount: 'うちの猫の頭数分布',
      tempers: '性格の分布',
      room: '部屋の広さ・仕上げ',
      traits: '体格・顔の形・鈴',
      collars: '首輪の色',
      souvenirs: 'おみやげの種類',
    },
    tempers: {
      ordinary: 'ふつう',
      lively: 'やんちゃ',
      sleepy: 'ねむりや',
      laidBack: 'のんびり',
      cuddly: 'あまえんぼ',
      explorer: 'たんけんか',
    },
    builds: { regular: '標準', plump: 'ふっくら', round: 'まんまる' },
    faces: { classic: '標準顔', exotic: 'エキゾチック' },
    collars: { none: '首輪なし', red: '赤', blue: '青', green: '緑', yellow: '黄', pink: '桃', violet: '紫' },
    sizes: { standard: '標準', wide: '広め' },
    finishes: { wood: 'フローリング', carpet: 'カーペット', tatami: '畳', garden: 'お庭' },
    kinds: { bear: 'くま', bunny: 'うさぎ', fish: 'さかな' },
    states: { visiting: '滞在中', heading: '移動中', strolling: 'お散歩中', returning: '帰り道' },
    bell: '鈴付き',
    remaining: m => `残り約${m}分`,
    remainingSoon: 'まもなく帰宅',
    agoMin: m => `${m}分前`,
    agoHour: h => `${h}時間前`,
    agoDay: d => `${d}日前`,
    justNow: 'たった今',
    onlineLabel: 'オンライン',
    unsaved: '未保存',
    passkeyTag: 'パスキー',
    devices: n => `端末 ${n}`,
    souvenirTag: n => `おみやげ ${n}`,
    outTag: n => `お出かけ ${n}`,
    roomCount: (r, a) => `部屋 ${r ?? '-'} / うち ${a}`,
    adminShown: (shown, total) => `${shown} / ${total} 件表示`,
    strollDest: 'お散歩中',
    seenTag: seen => (seen ? '開封済' : '未確認'),
  },
  en: {
    pageTitle: 'nekomu Stats',
    navNotes: 'Research Notes',
    navRoom: 'Open Simulator',
    title: 'nekomu Stats',
    lead: 'Live overview of active homes, adopted cats, outings and souvenirs across nekomu.',
    autoRefresh: 'Auto-refresh (30s)',
    refresh: 'Refresh',
    adminOpen: 'Admin',
    adminActive: 'Admin mode',
    adminKeyLabel: 'Admin key',
    adminUnlock: 'Unlock details',
    adminLogout: 'Lock',
    adminInvalid: 'Admin key did not match or admin mode is disabled.',
    adminReady: 'Showing read-only admin details.',
    kpiHeading: 'Summary',
    liveHeading: 'Live activity',
    liveTripsTitle: 'Cats out right now',
    liveTripsNote: 'Shown anonymously without custom names or home IDs.',
    recentSouvenirsTitle: 'Recent souvenirs',
    recentSouvenirsNote: 'Plush toys recently brought home from visits.',
    publicHomesTitle: 'Public homes',
    publicHomesNote: 'Homes that opted in to “Allow listing this home publicly”.',
    emptyPublicHomes: 'No homes are listed publicly yet. You can opt in from the Sign in menu inside the simulator.',
    publicTag: 'Public',
    distHeading: 'Distributions & trends',
    adminHeading: 'Admin view (read-only)',
    adminNote: 'View playtime, cat names and counts, room settings and active outings for each home.',
    adminHomesTitle: 'Homes',
    searchPlaceholder: 'Search by ID or cat name',
    filterAll: 'All',
    filterOnline: 'Online now',
    filterAdopted: 'Has family cats',
    filterPasskey: 'Has passkey',
    filterOut: 'Cats out now',
    sortUpdated: 'Last updated',
    sortCreated: 'Newest created',
    sortAdopted: 'Most family cats',
    sortTotal: 'Most playtime overall',
    sortLast: 'Latest session length',
    sortDay: 'Most playtime in the past 24h',
    playNote: 'We check room visibility about every 20 seconds. Earlier estimates may be low because we only count gaps of up to 5 minutes between records such as saves. A dash (—) means too little data.',
    colPlay: 'Est. playtime',
    playTotal: 'Total',
    playCurrent: 'Current',
    playLast: 'Last session',
    playDay: 'Past 24h',
    colHome: 'Home',
    colState: 'Status',
    colCounts: 'Cats',
    colCats: 'Family cats',
    colRoom: 'Room',
    colExtra: 'Details',
    adminTripsTitle: 'Active outings (detail)',
    adminSouvenirsTitle: 'Recent souvenirs (detail)',
    updated: t => `Updated ${t}`,
    loadError: 'Could not load statistics. Please try again shortly.',
    emptyTrips: 'No cats are out for a walk right now.',
    emptySouvenirs: 'No souvenirs recorded yet.',
    emptyHomes: 'No homes match the current filter.',
    kpi: {
      online: 'Online now',
      onlineSub: (a24, a7) => `24h: ${a24} / 7d: ${a7}`,
      homes: 'Total homes',
      homesSub: (saved, pk) => `Saved: ${saved} / Passkeys: ${pk}`,
      active30: '30d active',
      active30Sub: (a24, a7) => `24h: ${a24} / 7d: ${a7}`,
      adopted: 'Adopted cats',
      adoptedSub: avg => `Avg ${avg} per saved home`,
      outNow: 'Cats out now',
      outSub: (v, s) => `Visiting: ${v} / Strolling: ${s}`,
      tripsToday: 'Outings today',
      tripsTodaySub: 'Resets midnight JST',
      souvenirs: 'Total souvenirs',
      souvenirsSub: k => `Bear ${k.bear} / Bunny ${k.bunny} / Fish ${k.fish}`,
    },
    charts: {
      daily: 'New homes per day (14d, JST)',
      adoptedCount: 'Adopted cats per home',
      tempers: 'Personalities',
      room: 'Room size & finish',
      traits: 'Build, face & bell',
      collars: 'Collar colors',
      souvenirs: 'Souvenir kinds',
    },
    tempers: {
      ordinary: 'Ordinary',
      lively: 'Lively',
      sleepy: 'Sleepy',
      laidBack: 'Laid-back',
      cuddly: 'Cuddly',
      explorer: 'Explorer',
    },
    builds: { regular: 'Regular', plump: 'Plump', round: 'Round' },
    faces: { classic: 'Classic', exotic: 'Exotic' },
    collars: { none: 'No collar', red: 'Red', blue: 'Blue', green: 'Green', yellow: 'Yellow', pink: 'Pink', violet: 'Violet' },
    sizes: { standard: 'Standard', wide: 'Wide' },
    finishes: { wood: 'Wood', carpet: 'Carpet', tatami: 'Tatami', garden: 'Garden' },
    kinds: { bear: 'Bear', bunny: 'Bunny', fish: 'Fish' },
    states: { visiting: 'Visiting', heading: 'On the way', strolling: 'Strolling', returning: 'Returning' },
    bell: 'With bell',
    remaining: m => `~${m}m left`,
    remainingSoon: 'Returning soon',
    agoMin: m => `${m}m ago`,
    agoHour: h => `${h}h ago`,
    agoDay: d => `${d}d ago`,
    justNow: 'just now',
    onlineLabel: 'Online',
    unsaved: 'Unsaved',
    passkeyTag: 'Passkey',
    devices: n => `${n} dev`,
    souvenirTag: n => `${n} toys`,
    outTag: n => `${n} out`,
    roomCount: (r, a) => `Room ${r ?? '-'} / Family ${a}`,
    adminShown: (shown, total) => `Showing ${shown} of ${total}`,
    strollDest: 'Strolling',
    seenTag: seen => (seen ? 'Opened' : 'Unopened'),
  },
};

let lang = (navigator.language || '').toLowerCase().startsWith('ja') ? 'ja' : 'en';
let adminToken = sessionStorage.getItem(SESSION_KEY) || '';
let latestData = null;
let timer = null;
let requestId = 0;

const $ = id => document.getElementById(id);
const el = (tag, props = {}, children = []) => {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'style') Object.assign(node.style, v);
    else node.setAttribute(k, v);
  }
  for (const child of children) {
    if (child != null) node.append(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
};

function t() {
  return TEXT[lang];
}

function hexColor(num) {
  if (typeof num !== 'number') return '#d4a373';
  return '#' + num.toString(16).padStart(6, '0');
}

function formatAgo(ts, now) {
  if (!ts) return '-';
  const diff = Math.max(0, now - ts);
  if (diff < 60) return t().justNow;
  if (diff < 3600) return t().agoMin(Math.floor(diff / 60));
  if (diff < 86400) return t().agoHour(Math.floor(diff / 3600));
  return t().agoDay(Math.floor(diff / 86400));
}

function formatRemain(until, now) {
  const sec = until - now;
  if (sec <= 60) return t().remainingSoon;
  return t().remaining(Math.ceil(sec / 60));
}

function applyLanguage() {
  const dict = t();
  document.documentElement.lang = lang;
  document.title = dict.pageTitle;
  $('langBtn').textContent = lang === 'ja' ? 'EN' : '日本語';
  for (const node of document.querySelectorAll('[data-i18n]')) {
    const key = node.getAttribute('data-i18n');
    if (typeof dict[key] === 'string') node.textContent = dict[key];
  }
  for (const node of document.querySelectorAll('[data-i18n-placeholder]')) {
    const key = node.getAttribute('data-i18n-placeholder');
    if (typeof dict[key] === 'string') node.setAttribute('placeholder', dict[key]);
  }
  updateAdminButton();
  if (latestData) render(latestData);
}

function updateAdminButton() {
  const btn = $('adminBtn');
  const active = !!(latestData?.admin);
  btn.textContent = active ? t().adminActive : t().adminOpen;
  btn.classList.toggle('active', active);
  $('adminClear').hidden = !adminToken;
}

// Forget private results immediately, even if the public refresh fails.
function clearAdmin() {
  adminToken = '';
  sessionStorage.removeItem(SESSION_KEY);
  if (latestData) delete latestData.admin;
  $('adminSection').hidden = true;
  $('homeSearch').value = '';
  for (const id of ['adminMsg', 'adminSummary', 'adminHomesBody', 'adminTrips', 'adminTripsCount',
    'adminSouvenirs', 'adminSouvenirsCount']) {
    $(id).replaceChildren();
  }
  updateAdminButton();
}

function renderKpis(data) {
  const s = data.summary;
  const k = t().kpi;
  const cards = [
    { label: k.online, value: s.onlineNow, sub: k.onlineSub(s.active24h, s.active7d), live: true },
    { label: k.homes, value: s.homesTotal, sub: k.homesSub(s.homesSaved, s.passkeys) },
    { label: k.active30, value: s.active30d, sub: k.active30Sub(s.active24h, s.active7d) },
    { label: k.adopted, value: s.adoptedCats, sub: k.adoptedSub(s.avgAdoptedCats) },
    { label: k.outNow, value: s.outNow, sub: k.outSub(s.visitingNow, s.strollingNow) },
    { label: k.tripsToday, value: s.tripsToday, sub: k.tripsTodaySub },
    { label: k.souvenirs, value: s.souvenirsTotal, sub: k.souvenirsSub(data.distributions.souvenirKinds) },
  ];
  const grid = $('kpiGrid');
  grid.replaceChildren(...cards.map(c => el('div', { class: 'kpi' }, [
    el('div', { class: 'kpi-label' }, [
      c.live ? el('span', { class: s.onlineNow > 0 ? 'dot' : 'dot off', 'aria-hidden': 'true' }) : null,
      c.label,
    ]),
    el('div', { class: 'kpi-value', text: String(c.value) }),
    el('div', { class: 'kpi-sub', text: c.sub }),
  ])));
}

function renderLive(data) {
  const dict = t();
  const trips = data.live.trips;
  $('liveTripsCount').textContent = String(data.summary.outNow);
  const tripsEl = $('liveTrips');
  if (!trips.length) {
    tripsEl.replaceChildren(el('div', { class: 'empty', text: dict.emptyTrips }));
  } else {
    tripsEl.replaceChildren(...trips.map(tr => {
      const tags = [
        el('span', { class: `tag ${tr.state}`, text: dict.states[tr.state] || tr.state }),
        el('span', { class: 'tag', text: dict.tempers[tr.temper] || tr.temper }),
        el('span', { class: 'tag', text: dict.builds[tr.build] || tr.build }),
      ];
      if (tr.collar) {
        tags.push(el('span', { class: 'tag' }, [
          el('span', { class: 'swatch', style: { width: '9px', height: '9px', background: COLLAR_HEX[tr.collar] || '#888' } }),
          dict.collars[tr.collar] || tr.collar,
        ]));
      }
      if (tr.bell) tags.push(el('span', { class: 'tag', text: dict.bell }));
      return el('div', { class: 'live-item' }, [
        el('div', { class: 'live-main' }, [
          el('span', { class: 'swatch', style: { background: hexColor(tr.base) } }),
          el('div', { class: 'tags' }, tags),
        ]),
        el('span', { class: 'meta', text: formatRemain(tr.homeAt, data.now) }),
      ]);
    }));
  }

  const souvenirs = data.live.recentSouvenirs;
  $('recentSouvenirsCount').textContent = String(data.summary.souvenirsTotal);
  const souvEl = $('recentSouvenirs');
  if (!souvenirs.length) {
    souvEl.replaceChildren(el('div', { class: 'empty', text: dict.emptySouvenirs }));
  } else {
    souvEl.replaceChildren(...souvenirs.map(s => el('div', { class: 'live-item' }, [
      el('div', { class: 'tags' }, [
        el('span', { class: 'tag visiting', text: dict.kinds[s.kind] || s.kind }),
        el('span', { class: 'meta mono', text: `#${s.outfit}` }),
      ]),
      el('span', { class: 'meta', text: formatAgo(s.homeAt, data.now) }),
    ])));
  }
}

function barCard(title, rows, accent = '') {
  const max = Math.max(1, ...rows.map(r => r.value));
  return el('article', { class: 'panel' }, [
    el('h3', { text: title }),
    el('div', { class: 'bar-list' }, rows.map(r => el('div', { class: 'bar-row' }, [
      el('span', { text: r.label }),
      el('div', { class: 'bar-track' }, [
        el('div', { class: `bar-fill ${accent}`, style: { width: r.value ? `${Math.max(3, (r.value / max) * 100)}%` : '0%' } }),
      ]),
      el('span', { class: 'bar-val', text: String(r.value) }),
    ]))),
  ]);
}

function dailyCard(title, daily) {
  const max = Math.max(1, ...daily.map(d => d.count));
  return el('article', { class: 'panel' }, [
    el('h3', { text: title }),
    el('div', { class: 'daily-chart' }, daily.map(d => el('div', { class: 'daily-col', title: `${d.date}: ${d.count}` }, [
      el('div', { class: 'daily-bar-wrap' }, [
        el('div', {
          class: d.count ? 'daily-bar' : 'daily-bar zero',
          style: { height: d.count ? `${Math.max(8, (d.count / max) * 100)}%` : '3px' },
        }),
      ]),
      el('span', { class: 'daily-lbl', text: d.date.slice(8) }),
    ]))),
  ]);
}

function renderPublicHomes(data) {
  const dict = t();
  const list = data.publicHomes || [];
  $('publicHomesCount').textContent = String(data.summary.publicHomes ?? list.length);
  const grid = $('publicHomesGrid');
  if (!list.length) {
    grid.replaceChildren(el('div', { class: 'empty', text: dict.emptyPublicHomes }));
    return;
  }
  grid.replaceChildren(...list.map(h => {
    const statusTag = h.online
      ? el('span', { class: 'tag visiting' }, [el('span', { class: 'dot' }), dict.onlineLabel])
      : el('span', { class: 'meta', text: formatAgo(h.updated, data.now) });
    const roomLabel = `${dict.sizes[h.roomSize] || h.roomSize} / ${dict.finishes[h.roomFinish] || h.roomFinish}`;
    const catChips = h.cats.map(c => el('span', { class: 'cat-chip' }, [
      el('span', { class: 'swatch', style: { width: '10px', height: '10px', background: hexColor(c.base) } }),
      c.name,
      c.collar ? el('span', { class: 'swatch', style: { width: '7px', height: '7px', background: COLLAR_HEX[c.collar] || '#888' } }) : null,
    ]));
    const metaTags = [
      el('span', { class: 'tag', text: dict.roomCount(h.roomCount, h.adoptedCount) }),
    ];
    if (h.outNow) metaTags.push(el('span', { class: 'tag strolling', text: dict.outTag(h.outNow) }));
    if (h.souvenirsCount) metaTags.push(el('span', { class: 'tag', text: dict.souvenirTag(h.souvenirsCount) }));

    return el('article', { class: 'public-card' }, [
      el('div', { class: 'public-card-head' }, [
        el('span', { class: 'meta', text: roomLabel }),
        statusTag,
      ]),
      catChips.length
        ? el('div', { class: 'cat-chips' }, catChips)
        : el('div', { class: 'meta', text: '-' }),
      el('div', { class: 'tags' }, metaTags),
    ]);
  }));
}

function renderDistributions(data) {
  const d = data.distributions;
  const dict = t();
  const c = dict.charts;
  const grid = $('distGrid');
  grid.replaceChildren(
    dailyCard(c.daily, d.dailyNewHomes),
    barCard(c.adoptedCount, Object.entries(d.adoptedCount).map(([k, v]) => ({ label: k, value: v }))),
    barCard(c.tempers, Object.entries(d.tempers).map(([k, v]) => ({ label: dict.tempers[k] || k, value: v })), 'rust'),
    barCard(c.room, [
      ...Object.entries(d.roomSize).map(([k, v]) => ({ label: dict.sizes[k] || k, value: v })),
      ...Object.entries(d.roomFinish).map(([k, v]) => ({ label: dict.finishes[k] || k, value: v })),
    ]),
    barCard(c.traits, [
      ...Object.entries(d.builds).map(([k, v]) => ({ label: dict.builds[k] || k, value: v })),
      ...Object.entries(d.faces).map(([k, v]) => ({ label: dict.faces[k] || k, value: v })),
      { label: dict.bell, value: d.bellCount },
    ], 'rust'),
    barCard(c.collars, Object.entries(d.collars).map(([k, v]) => ({ label: dict.collars[k] || k, value: v }))),
    barCard(c.souvenirs, Object.entries(d.souvenirKinds).map(([k, v]) => ({ label: dict.kinds[k] || k, value: v })), 'rust'),
  );
}

function formatPlaytime(seconds) {
  if (seconds == null) return '—';
  const ja = lang === 'ja';
  if (seconds < 60) return seconds + (ja ? '秒' : 's');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  return [
    hours && hours + (ja ? '時間' : 'h'),
    minutes && minutes + (ja ? '分' : 'm'),
  ].filter(Boolean).join(ja ? '' : ' ');
}

function playtimeCell(home) {
  const dict = t();
  const entries = [
    [dict.playTotal, home.playtime?.total],
    [home.online ? dict.playCurrent : dict.playLast, home.playtime?.last],
    [dict.playDay, home.playtime?.past24h],
  ];
  return el('td', {}, [el('dl', { class: 'playtime' }, entries.flatMap(([label, seconds]) => [
    el('dt', { text: label }), el('dd', { text: formatPlaytime(seconds) }),
  ]))]);
}

function renderAdmin(data) {
  const sec = $('adminSection');
  if (!data.admin) {
    sec.hidden = true;
    return;
  }
  sec.hidden = false;
  const dict = t();
  const q = $('homeSearch').value.trim().toLowerCase();
  const filter = $('homeFilter').value;
  const sort = $('homeSort').value;

  let homes = data.admin.homes.slice();
  if (filter === 'online') homes = homes.filter(h => h.online);
  else if (filter === 'adopted') homes = homes.filter(h => h.adoptedCount > 0);
  else if (filter === 'passkey') homes = homes.filter(h => h.passkey);
  else if (filter === 'out') homes = homes.filter(h => h.outNow > 0);

  if (q) {
    homes = homes.filter(h => h.id.toLowerCase().includes(q) || h.cats.some(c => c.name.toLowerCase().includes(q)));
  }

  if (sort === 'created') homes.sort((a, b) => b.created - a.created);
  else if (sort === 'adopted') homes.sort((a, b) => b.adoptedCount - a.adoptedCount || (b.updated ?? 0) - (a.updated ?? 0));
  else if (['total', 'last', 'past24h'].includes(sort)) homes.sort((a, b) => (b.playtime?.[sort] ?? -1) - (a.playtime?.[sort] ?? -1));
  else homes.sort((a, b) => Math.max(b.updated ?? 0, b.lastSeen ?? 0, b.created) - Math.max(a.updated ?? 0, a.lastSeen ?? 0, a.created));

  $('adminSummary').textContent = dict.adminShown(homes.length, data.admin.homesTotal);
  const tbody = $('adminHomesBody');
  if (!homes.length) {
    tbody.replaceChildren(el('tr', {}, [el('td', { colspan: '7', text: dict.emptyHomes })]));
  } else {
    tbody.replaceChildren(...homes.map(h => {
      const stateNodes = [];
      if (h.online) {
        stateNodes.push(el('span', { class: 'tag visiting' }, [el('span', { class: 'dot' }), dict.onlineLabel]));
      } else if (!h.saved) {
        stateNodes.push(el('span', { class: 'tag', text: dict.unsaved }));
      } else {
        stateNodes.push(el('span', { class: 'meta', text: formatAgo(h.updated, data.now) }));
      }
      const catChips = h.cats.map(c => el('span', { class: 'cat-chip' }, [
        el('span', { class: 'swatch', style: { width: '10px', height: '10px', background: hexColor(c.base) } }),
        c.name,
      ]));
      const extraTags = [];
      if (h.public) extraTags.push(el('span', { class: 'tag visiting', text: dict.publicTag }));
      if (h.passkey) extraTags.push(el('span', { class: 'tag visiting', text: dict.passkeyTag }));
      extraTags.push(el('span', { class: 'tag', text: dict.devices(h.devices) }));
      if (h.souvenirsCount) extraTags.push(el('span', { class: 'tag', text: dict.souvenirTag(h.souvenirsCount) }));
      if (h.outNow) extraTags.push(el('span', { class: 'tag strolling', text: dict.outTag(h.outNow) }));

      return el('tr', {}, [
        el('td', {}, [
          el('div', { class: 'mono', text: h.id }),
          el('div', { class: 'meta', text: formatAgo(h.created, data.now) }),
        ]),
        playtimeCell(h),
        el('td', {}, [el('div', { class: 'tags' }, stateNodes)]),
        el('td', { class: 'meta', text: dict.roomCount(h.roomCount, h.adoptedCount) }),
        el('td', {}, [catChips.length ? el('div', { class: 'cat-chips' }, catChips) : el('span', { class: 'meta', text: '-' })]),
        el('td', { class: 'meta', text: h.roomSize ? `${dict.sizes[h.roomSize] || h.roomSize} / ${dict.finishes[h.roomFinish] || h.roomFinish}` : '-' }),
        el('td', {}, [el('div', { class: 'tags' }, extraTags)]),
      ]);
    }));
  }

  const trips = data.admin.activeTrips;
  $('adminTripsCount').textContent = String(trips.length);
  const tripsEl = $('adminTrips');
  if (!trips.length) {
    tripsEl.replaceChildren(el('div', { class: 'empty', text: dict.emptyTrips }));
  } else {
    tripsEl.replaceChildren(...trips.map(tr => el('div', { class: 'live-item' }, [
      el('div', { class: 'live-main' }, [
        el('span', { class: 'swatch', style: { background: hexColor(tr.base) } }),
        el('div', { class: 'tags' }, [
          el('strong', { text: tr.catName }),
          el('span', { class: 'mono meta', text: `${tr.origin} → ${tr.host || dict.strollDest}` }),
          el('span', { class: `tag ${tr.state}`, text: dict.states[tr.state] || tr.state }),
        ]),
      ]),
      el('span', { class: 'meta', text: formatRemain(tr.homeAt, data.now) }),
    ])));
  }

  const souvs = data.admin.recentSouvenirs;
  $('adminSouvenirsCount').textContent = String(souvs.length);
  const souvsEl = $('adminSouvenirs');
  if (!souvs.length) {
    souvsEl.replaceChildren(el('div', { class: 'empty', text: dict.emptySouvenirs }));
  } else {
    souvsEl.replaceChildren(...souvs.map(s => el('div', { class: 'live-item' }, [
      el('div', { class: 'tags' }, [
        el('span', { class: 'tag visiting', text: dict.kinds[s.kind] || s.kind }),
        el('strong', { text: s.catName }),
        el('span', { class: 'mono meta', text: s.home }),
        el('span', { class: 'tag', text: dict.seenTag(s.seen) }),
      ]),
      el('span', { class: 'meta', text: formatAgo(s.homeAt, data.now) }),
    ])));
  }
}

function render(data) {
  latestData = data;
  const dt = new Date(data.now * 1000);
  $('updatedAt').textContent = t().updated(dt.toLocaleTimeString(lang === 'ja' ? 'ja-JP' : 'en-US'));
  renderKpis(data);
  renderLive(data);
  renderPublicHomes(data);
  renderDistributions(data);
  renderAdmin(data);
  updateAdminButton();
}

async function fetchStats(fromForm = false) {
  // A response started before sign-out must never restore the admin view.
  const id = ++requestId;
  const errEl = $('errorBanner');
  errEl.hidden = true;
  try {
    let res;
    if (adminToken) {
      res = await fetch('/api/v1/stats/admin', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + adminToken },
      });
      if (id !== requestId) return;
      if (res.status === 403 || res.status === 404) {
        clearAdmin();
        $('adminMsg').textContent = t().adminInvalid;
        res = await fetch('/api/v1/stats');
      } else if (res.ok && fromForm) {
        $('adminMsg').textContent = t().adminReady;
      }
    } else {
      res = await fetch('/api/v1/stats');
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (id === requestId) render(data);
  } catch {
    if (id !== requestId) return;
    errEl.textContent = t().loadError;
    errEl.hidden = false;
  }
}

function syncTimer() {
  if (timer) clearInterval(timer);
  timer = null;
  if ($('autoRefresh').checked) {
    timer = setInterval(() => {
      if (!document.hidden) fetchStats(false);
    }, 30000);
  }
}

$('langBtn').addEventListener('click', () => {
  lang = lang === 'ja' ? 'en' : 'ja';
  applyLanguage();
});
$('refreshBtn').addEventListener('click', () => fetchStats(false));
$('autoRefresh').addEventListener('change', syncTimer);
$('adminBtn').addEventListener('click', () => {
  const panel = $('adminAuth');
  panel.hidden = !panel.hidden;
  $('adminBtn').setAttribute('aria-expanded', String(!panel.hidden));
  if (!panel.hidden) $('adminToken').focus();
});
$('adminForm').addEventListener('submit', async e => {
  e.preventDefault();
  const value = $('adminToken').value.trim();
  if (!value) return;
  clearAdmin();
  adminToken = value;
  sessionStorage.setItem(SESSION_KEY, value);
  updateAdminButton();
  $('adminToken').value = '';
  await fetchStats(true);
});
$('adminClear').addEventListener('click', async () => {
  clearAdmin();
  await fetchStats(false);
});
for (const id of ['homeSearch', 'homeFilter', 'homeSort']) {
  $(id).addEventListener('input', () => latestData && renderAdmin(latestData));
  $(id).addEventListener('change', () => latestData && renderAdmin(latestData));
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && $('autoRefresh').checked) fetchStats(false);
});

applyLanguage();
syncTimer();
fetchStats(false);
