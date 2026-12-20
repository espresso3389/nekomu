export function element(tag, content, className) {
  const el = document.createElement(tag);
  if (content) el.textContent = content;
  if (className) el.className = className;
  return el;
}

export function card(label, data, ui, action) {
  const h = data.household;
  const pets = h.order.slice(0,3).map(id => h.cats.find(p => p.id === id) ?? {id});
  const names = pets.map(p => ui?.cat(p) || p.name).filter(Boolean);
  const root = element(action ? 'button' : 'div',null,'homeCard');
  const details = element('span');
  const count = ui ? ui.catCount(h.order.length) : h.order.length + (document.documentElement.lang === 'ja' ? '匹' : ' cats');
  details.append(element('small',label + ' · ' + count), element('strong',names.join(' · ') + (h.order.length > 3 ? ' …' : '')));
  if (ui && pets.length) root.append(ui.badge(pets[0]));
  root.append(details);
  if (action) {
    root.append(element('span','›','homeArrow'));
    root.onclick = action;
  }
  return root;
}
