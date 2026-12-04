// Popup de escolha aberto por um interativo com `ui` (ex.: fogão, plantar no canteiro).
// rows(it) devolve [{ icon, title, sub, enabled }]; escolher a linha i vira action(player, i)
// no interativo (no co-op o pedido vai para o host, que valida). Fecha se o barista se afastar.
import { icon } from '../icons.js';

const REFRESH = 0.2; // s entre reconstruções da lista

export function createChoiceMenu(S, { id, title, hint, rows, closeOnChoose = true }) {
  const el = document.createElement('div');
  el.id = id;
  el.className = 'panel olist cmenu';
  el.innerHTML = `
    <div class="otitle"></div>
    <div class="osub"></div>
    <div class="orows"></div>
    <div class="ohint">${hint}</div>`;
  document.body.appendChild(el);
  const titleEl = el.querySelector('.otitle');
  const subEl = el.querySelector('.osub');
  const rowsEl = el.querySelector('.orows');
  let openIt = null;
  let items = [];
  let lastBuild = -Infinity;

  function build() {
    const t = typeof title === 'function' ? title(openIt) : { title };
    titleEl.textContent = t.title;
    subEl.textContent = t.sub || '';
    subEl.style.display = t.sub ? 'block' : 'none';
    items = rows(openIt);
    rowsEl.replaceChildren();
    items.forEach((r, i) => {
      const row = document.createElement('div');
      row.className = 'orow' + (r.enabled ? ' can' : '');
      row.dataset.idx = i;
      const key = document.createElement('span');
      key.className = 'okey';
      key.textContent = i < 9 ? `${i + 1}` : '·';
      const img = document.createElement('img');
      img.className = 'cicon';
      img.src = icon(r.icon).url;
      const info = document.createElement('span');
      info.className = 'oinfo';
      const name = document.createElement('span');
      name.textContent = r.title;
      const sub = document.createElement('span');
      sub.className = 'csub';
      sub.textContent = r.sub || '';
      info.append(name, sub);
      row.append(key, img, info);
      rowsEl.appendChild(row);
    });
    lastBuild = S.simTime;
  }

  rowsEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    const r = e.target.closest('.orow.can');
    if (r) menu.choose(+r.dataset.idx);
  });
  el.addEventListener('pointerdown', (e) => e.stopPropagation());

  const menu = {
    get isOpen() {
      return !!openIt;
    },
    open(it) {
      S.phone?.close();
      for (const m of Object.values(S.ui)) if (m !== menu && m.isOpen) m.close();
      openIt = it;
      el.classList.add('show');
      build();
    },
    close() {
      openIt = null;
      el.classList.remove('show');
    },
    choose(i) {
      if (!openIt || !items[i]?.enabled) return;
      S.requestAction(openIt, i);
      if (closeOnChoose) menu.close();
      else lastBuild = -Infinity;
    },
    update() {
      if (!openIt) return;
      if (S.current?.it !== openIt) return menu.close();
      if (S.simTime - lastBuild >= REFRESH) build();
    },
  };
  return menu;
}
