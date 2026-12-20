import { primary, legacy, startMove, finishMove } from './client.js';

const source = location.origin === legacy && location.pathname.startsWith('/nekomu/');
const oldHome = legacy + '/nekomu/';
const key = 'nekomu.move.v1';
const proofKey = key + '.return';
const message = document.getElementById('message');
const retry = document.getElementById('retry');
const link = document.getElementById('home');
const language = 'nekomu.language';
const validLanguage = value => ['ja','en','zh-CN','zh-Hant','fr','es','ru','ko','de'].includes(value);
const ja = (navigator.language || '').startsWith('ja');
const text = (a, b) => ja ? a : b;
document.documentElement.lang = ja ? 'ja' : 'en';
document.title = text('猫たちのお引っ越し', 'Moving your cats');
document.querySelector('h1').textContent = document.title;
retry.textContent = text('もう一度試す', 'Try again');
link.textContent = text('新サイトを開く', 'Open the new site');
link.href = primary + '/';

// Allow only simulator and notebook destinations. Never redirect to a URL
// supplied by a query string, fragment or saved credential.
function target(path, search, hash) {
  const url = new URL(primary);
  if (['notes/', 'notes/index.html', 'notes/media/walk.html'].includes(path)) url.pathname = '/' + path;
  const params = new URLSearchParams(search);
  for (const name of ['lang','replay']) {
    if (params.has(name)) url.searchParams.set(name, params.get(name));
  }
  if (hash && !hash.includes('ticket=')) url.hash = hash;
  return url;
}

async function depart() {
  const path = location.pathname.slice('/nekomu/'.length);
  const url = target(path, location.search, location.hash);
  const lang = localStorage.getItem(language);
  let transfer;
  try {
    transfer = await startMove();
  } catch (error) {
    if (error.message !== 'moved') throw error;
  }
  if (!transfer) {
    if (validLanguage(lang) && !url.searchParams.has('lang')) url.searchParams.set('lang', lang);
    return location.replace(url);
  }
  const fragment = new URLSearchParams({ ...transfer, path: url.pathname.slice(1), search: url.search, hash: url.hash });
  const proof = new URLSearchParams(location.search).get('return');
  if (proof) fragment.set('return', proof);
  if (validLanguage(lang)) fragment.set('lang', lang);
  location.replace(primary + '/move/#' + fragment);
}

let incoming;
async function arrive() {
  if (location.origin !== primary) throw new Error('site');
  if (location.hash) {
    const fragment = location.hash.slice(1);
    history.replaceState(null, '', '/move/');
    const fields = Object.fromEntries(new URLSearchParams(fragment));
    // A privacy setting can strip the referrer. In that case ask the fixed
    // old site to reissue the ticket with a nonce from this tab. Never
    // accept an unsolicited sign-in link or forward its ticket.
    if (!document.referrer || new URL(document.referrer).origin !== legacy) {
      if (!fields.return) {
        const next = target(fields.path, fields.search, fields.hash);
        const back = new URL(next.pathname.slice(1) + next.search + next.hash, oldHome);
        const nonce = crypto.randomUUID();
        sessionStorage.setItem(proofKey, nonce);
        back.searchParams.set('return', nonce);
        return location.replace(back);
      }
      if (fields.return !== sessionStorage.getItem(proofKey)) throw new Error('site');
    }
    sessionStorage.removeItem(proofKey);
    incoming = fields;
    sessionStorage.setItem(key, JSON.stringify(incoming));
  }
  incoming ??= JSON.parse(sessionStorage.getItem(key) ?? 'null');
  if (!incoming) throw new Error('site');
  await finishMove(incoming);
  const { path, search, hash, lang } = incoming;
  if (validLanguage(lang) && !localStorage.getItem(language)) localStorage.setItem(language, lang);
  sessionStorage.removeItem(key);
  location.replace(target(path, search, hash));
}

async function run() {
  retry.hidden = link.hidden = true;
  message.textContent = source
    ? text('先頭20匹までの猫とお部屋を預けて、保存を確認しています。', 'Saving and checking your room and up to 20 cats.')
    : text('新しいお部屋に猫たちを迎えています。', 'Welcoming your cats to their new home.');
  try {
    if (window.top !== window.self) throw new Error('site');
    await (source ? depart() : arrive());
  } catch (error) {
    retry.hidden = link.hidden = false;
    const blocked = ['site','changed','invalid_snapshot'].includes(error.message);
    if (error.message === 'occupied') {
      retry.hidden = true;
      message.textContent = text('新サイトに別のお部屋があるため、お引っ越しを止めました。両方の記録を残しています。ブラウザーのデータは消さないでください。',
        'This browser already has another home on the new site. Both saves are intact. Please keep your browser data.');
      sessionStorage.removeItem(key);
    } else if (!source && blocked) {
      message.textContent = text('引き継ぎを確認できませんでした。以前のサイトからやり直してください。',
        'The transfer could not be verified. Try again from the old site.');
      retry.onclick = () => location.replace(oldHome);
    } else {
      message.textContent = text('お引っ越しを完了できませんでした。元の記録は残っています。通信とブラウザーの保存設定を確認してください。',
        'The move could not finish. Your original data is still there. Check your connection and browser storage settings.');
      retry.onclick = run;
    }
  }
}
run();
