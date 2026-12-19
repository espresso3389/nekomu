import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { englishText, englishNames } from '../src/en.js';
import { zhCN, chineseNames } from '../src/zh-CN.js';
import { zhHant, traditionalNames } from '../src/zh-Hant.js';
import { frenchText } from '../src/fr.js';
import { spanishText } from '../src/es.js';
import { russianText, russianNames, russianReplayLabels } from '../src/ru.js';
import { koreanText, koreanNames, koreanReplayLabels } from '../src/ko.js';
import { germanText, germanReplayLabels } from '../src/de.js';

const src = new URL('../src/', import.meta.url);
const read = file => readFileSync(new URL(file, src), 'utf8');
const dictionaries = {
  en: englishText, 'zh-CN': zhCN, 'zh-Hant': zhHant, fr: frenchText, es: spanishText, ru: russianText,
  ko: koreanText, de: germanText,
};
const japanese = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u;

test('all languages cover the same messages, placeholders and default cat names', () => {
  const slots = text => (text.match(/\{\d+\}/g) ?? []).sort();
  for (const names of [chineseNames, traditionalNames, russianNames, koreanNames]) {
    assert.deepEqual(Object.keys(englishNames).sort(), Object.keys(names).sort());
    assert.equal(new Set(Object.values(names)).size, 100);
  }
  for (const key of new Set(Object.values(dictionaries).flatMap(Object.keys))) {
    for (const [locale, dict] of Object.entries(dictionaries)) {
      assert.ok(Object.hasOwn(dict, key), locale + ' missing ' + key);
      assert.deepEqual(slots(dict[key]), slots(key), locale + ' placeholders in ' + key);
    }
  }
});

// Compare against the Japanese sources too. A new control can be absent
// from every dictionary, and some replay captions only appear by chance.
test('simulator controls, captions and Japanese messages have translations', () => {
  const missing = new Set();
  function check(file, key) {
    if (!japanese.test(key)) return;
    for (const [locale, dict] of Object.entries(dictionaries)) {
      if (!Object.hasOwn(dict, key)) missing.add(file + ' (' + locale + ') ' + key);
    }
  }
  const html = read('index.html')
    .replace(/<!--[\s\S]*?-->|<(script|style)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<option\b[^>]*\slang=[^>]*>[^<]*<\/option>/gi, '');
  for (const labels of [russianReplayLabels, koreanReplayLabels, germanReplayLabels]) {
    for (const [pass, label] of Object.entries(labels)) {
      assert.ok(html.includes('data-pass="' + pass + '"'), 'Unknown motion in replay labels: ' + pass);
      assert.ok(label.trim() && !japanese.test(label), 'Missing short replay label: ' + pass);
    }
  }
  for (const text of html.split(/<[^>]*>/g)) check('index.html', text.trim().replace(/\s+/g, ' '));
  for (const [, key] of html.matchAll(/\b(?:title|aria-label)="([^"]+)"/g)) check('index.html', key);
  for (const file of readdirSync(src)) {
    if (!file.endsWith('.js') || Object.hasOwn(dictionaries, file.slice(0, -3))) continue;
    // Some functions return a Japanese label for the caller to translate.
    // Check those literals as well as strings passed directly to tr().
    for (const [literal] of read(file).matchAll(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`[^`\n]*`/g)) {
      const key = literal.slice(1, -1);
      if (file === 'cats.js' && Object.hasOwn(englishNames, key)) continue;
      if (file === 'language.js' && key === 'コミット ') continue; // Prefix for the revision link.
      check(file, key);
    }
  }
  assert.equal(missing.size, 0, 'Missing translations\n' + [...missing].join('\n'));
});
