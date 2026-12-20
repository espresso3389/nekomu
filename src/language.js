// Japanese is the source text and the fallback for untranslated messages.
// Only translate template text at startup, before names or saved data enter the DOM.
const languageKey = 'nekomu.language';
const languagePicker = document.getElementById('language');
const locales = {
  ja: {},
  en: { text: englishText, names: englishNames, singular: '1 cat' },
  fr: { text: frenchText, names: englishNames, singular: '1 chat' },
  es: { text: spanishText, names: englishNames, singular: '1 gato' },
  ru: { text: russianText, names: russianNames, shortName: 'Рус.', replayLabels: russianReplayLabels },
  ko: { text: koreanText, names: koreanNames, replayLabels: koreanReplayLabels },
  de: { text: germanText, names: englishNames, singular: '1 Katze', shortName: 'DE', replayLabels: germanReplayLabels },
  'zh-CN': { text: zhCN, names: chineseNames },
  'zh-Hant': { text: zhHant, names: traditionalNames },
};
function supportedLanguage(tag) {
  if (!tag) return;
  const [base, variant] = tag.toLowerCase().split('-');
  // An explicit script takes priority over the region (e.g. zh-Hans-HK).
  if (base === 'zh') return ['hant', 'tw', 'hk', 'mo'].includes(variant) ? 'zh-Hant' : 'zh-CN';
  if (Object.hasOwn(locales, base)) return base;
}
function systemLanguage() {
  const preferences = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of preferences) {
    const match = supportedLanguage(tag);
    if (match) return match;
  }
  return 'en';
}
function preferredLanguage() {
  const valid = (value) => value === 'auto' || Object.hasOwn(locales, value);
  const query = new URLSearchParams(location.search).get('lang');
  const requestedLanguage = query === 'auto' ? query : supportedLanguage(query);
  if (requestedLanguage) return requestedLanguage;
  try {
    const saved = localStorage.getItem(languageKey);
    if (valid(saved)) return saved;
  } catch {}
  return 'auto';
}
let languageMode = preferredLanguage();
const language = languageMode === 'auto' ? systemLanguage() : languageMode;
const { text: messages, names: localizedNames, singular, shortName, replayLabels } = locales[language];
function displayName(pet) {
  if (!localizedNames || pet.name !== profiles[pet.original ?? pet.id]?.name) return pet.name;
  return localizedNames[pet.name] ?? pet.name;
}
// Russian needs three plural forms: 1 кот, 2 кота, 5 котов, 21 кот.
function russianCats(n) {
  const ten = n % 10, hundred = n % 100;
  if (ten === 1 && hundred !== 11) return n + ' кот';
  if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return n + ' кота';
  return n + ' котов';
}
function catCount(n) {
  if (language === 'ru') return russianCats(n);
  if (n === 1 && singular) return singular;
  return n + tr('匹');
}
function shortDate(date) {
  const day = date.getDate(), month = date.getMonth() + 1;
  if (language === 'fr' || language === 'es') return day + '/' + month + ' ';
  if (language === 'ru') return day + '.' + String(month).padStart(2, '0') + ' ';
  if (language === 'de') return day + '.' + month + '. ';
  return month + tr('月') + day + tr('日 ');
}
function tr(source, ...args) {
  const text = messages && Object.hasOwn(messages, source) ? messages[source] : source;
  return args.length ? text.replace(/\{(\d+)\}/g, (_, i) => args[i]) : text;
}

document.documentElement.lang = language;
function updateLanguageLabels() {
  const name = code => languagePicker.querySelector('option[value="' + code + '"]').textContent;
  languagePicker.querySelector('[value="auto"]').textContent = tr('自動（{0}）', name(systemLanguage()));
  // The toolbar follows the language actually on screen, even if a reload
  // is waiting for an open editor to close.
  const current = name(language);
  document.getElementById('currentLanguage').textContent = current;
  const button = document.getElementById('settings');
  if (shortName) button.dataset.shortName = shortName;
  const detail = languageMode === 'auto' ? tr('自動（{0}）', current) : current;
  button.title = tr('表示言語') + ' · ' + detail;
  button.setAttribute('aria-label', button.title);
}
languagePicker.value = languageMode;
updateLanguageLabels();
languagePicker.onchange = () => {
  languageMode = languagePicker.value;
  const url = new URL(location.href);
  try {
    if (languageMode === 'auto') localStorage.removeItem(languageKey);
    else localStorage.setItem(languageKey, languageMode);
    url.searchParams.delete('lang');
  } catch {
    url.searchParams.set('lang', languageMode);
  }
  const next = languageMode === 'auto' ? systemLanguage() : languageMode;
  if (next !== language || url.href !== location.href) location.replace(url.href);
  else updateLanguageLabels();
};
addEventListener('languagechange', () => {
  updateLanguageLabels();
  // Do not discard unsaved cat or furniture edits on an OS preference change.
  if (languageMode !== 'auto' || systemLanguage() === language) return;
  const editor = document.querySelector('#household[open], #layoutEditor[open]');
  if (!editor) location.reload();
  else editor.addEventListener('close', () => {
    if (systemLanguage() !== language) location.reload();
  }, { once: true });
});
if (messages) {
  document.title = tr(document.title);
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement.matches('script, style, option[lang]')) continue;
    const source = node.data.trim();
    const key = source.replace(/\s+/g, ' ');
    if (Object.hasOwn(messages, key)) node.data = node.data.replace(source, () => tr(key));
  }
  for (const attr of ['title', 'aria-label']) {
    for (const el of document.querySelectorAll('[' + attr + ']')) {
      const text = el.getAttribute(attr);
      el.setAttribute(attr, text.startsWith('コミット ') ? tr('コミット {0}', text.slice(5)) : tr(text));
    }
  }
  if (replayLabels) {
    for (const button of document.querySelectorAll('#reviewTop [data-pass]')) {
      const short = replayLabels[button.dataset.pass];
      if (!short) continue;
      button.title = button.textContent;
      button.textContent = short;
    }
  }
}
