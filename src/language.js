// Japanese is the source text and the fallback for untranslated messages.
// Only translate template text at startup, before names or saved data enter the DOM.
const languageKey = 'nekomu.language';
const languagePicker = document.getElementById('language');
function systemLanguage() {
  const preferences = navigator.languages?.length ? navigator.languages : [navigator.language];
  for (const tag of preferences) {
    if (/^zh(-|$)/i.test(tag)) return 'zh-CN';
    if (/^ja(-|$)/i.test(tag)) return 'ja';
    if (/^en(-|$)/i.test(tag)) return 'en';
  }
  return 'en';
}
function preferredLanguage() {
  const valid = (value) => ['auto', 'ja', 'zh-CN', 'en'].includes(value);
  const query = new URLSearchParams(location.search).get('lang');
  if (valid(query)) return query;
  try {
    const saved = localStorage.getItem(languageKey);
    if (valid(saved)) return saved;
  } catch {}
  return 'auto';
}
let languageMode = preferredLanguage();
const language = languageMode === 'auto' ? systemLanguage() : languageMode;
const messages = { 'zh-CN': zhCN, en: englishText }[language];
const localizedNames = { 'zh-CN': chineseNames, en: englishNames }[language];
function displayName(pet) {
  if (!localizedNames || pet.name !== profiles[pet.id].name) return pet.name;
  return localizedNames[pet.name] ?? pet.name;
}
function catCount(n) {
  if (language === 'en' && n === 1) return '1 cat';
  return n + tr('匹');
}
function tr(source, ...args) {
  const text = messages && Object.hasOwn(messages, source) ? messages[source] : source;
  return args.length ? text.replace(/\{(\d+)\}/g, (_, i) => args[i]) : text;
}

document.documentElement.lang = language;
function updateAutoOption() {
  const detected = systemLanguage();
  const name = languagePicker.querySelector('option[value="' + detected + '"]').textContent;
  languagePicker.querySelector('[value="auto"]').textContent = tr('自動（{0}）', name);
}
languagePicker.value = languageMode;
updateAutoOption();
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
};
addEventListener('languagechange', () => {
  updateAutoOption();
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
}
