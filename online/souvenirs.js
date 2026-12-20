import { element } from './cards.js';
import { api } from './client.js';
import { state } from './archive.js';

export function installSouvenirs(ui,t) {
  const open = element('button',t('souvenirs'));
  open.id = 'showSouvenirs';
  open.setAttribute('aria-haspopup','dialog');
  document.getElementById('toyActions').append(open);
  const panel = element('dialog');
  panel.id = 'souvenirs';
  panel.setAttribute('aria-labelledby','souvenirTitle');
  const title = element('h2',t('souvenirs'));
  title.id = 'souvenirTitle';
  const close = element('button','×');
  close.title = t('close');
  close.setAttribute('aria-label',close.title);
  close.onclick = () => panel.close();
  const top = element('div',null,'homeHeading');
  top.append(title,close);
  const list = element('div'), more = element('button',t('moreItems'));
  const note = element('p');
  note.setAttribute('role','status');
  panel.append(top,element('p',t('souvenirHelp')),list,more,note);
  document.body.append(panel);
  const date = new Intl.DateTimeFormat(ui.language,{month:'short',day:'numeric'});
  let sequence = 0;
  async function load() {
    const seq = ++sequence, device = state();
    note.textContent = t('loading');
    more.hidden = true;
    try {
      const result = await api('visits/items',device,{offset:list.childElementCount});
      if (seq !== sequence || !panel.open || device.owner !== state()?.owner) return;
      for (const item of result.items) {
        const row = element('button');
        const icon = document.querySelector('[data-plush="'+item.kind+'"] svg').cloneNode(true);
        const label = element('span',ui.plushLabel(item));
        const detail = [date.format(item.at*1000),ui.souvenirName(item)].filter(Boolean).join(' · ');
        label.append(element('small',detail));
        row.append(icon,label);
        row.onclick = () => {
          const error = ui.playSouvenir(item);
          if (error) note.textContent = t(error);
          else panel.close();
        };
        list.append(row);
      }
      more.hidden = !result.more;
      note.textContent = list.childElementCount ? '' : t('noItems');
    } catch {
      if (seq === sequence) note.textContent = t('walkError');
    }
  }
  more.onclick = load;
  open.onclick = e => {
    e.stopPropagation();
    ui.closeExtras();
    list.replaceChildren();
    panel.showModal();
    load();
  };
}
