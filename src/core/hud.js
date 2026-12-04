import { icon } from '../icons.js';
import { RECIPES } from './kitchen.js';

const DISH_BOARD_RANGE = 2.6; // distância do barista aos pratos do balcão para mostrar as porções

// HUD fixo + elementos presos ao mundo (balão de interação, barra da máquina, textos)
export class Hud {
  constructor(pix) {
    this.pix = pix;
    this.$ = (id) => document.getElementById(id);
    this.overlay = this.$('overlay');
    this.promptEl = this.$('prompt');
    this.machineBar = this.$('machineBar');
    this.starEls = [...this.$('stars').children];
    this.ui = {};
    this.floaters = [];
    this.$('icoCoin').src = icon('coin').url;
    this.$('icoBean').src = icon('bean').url;
    this.$('icoCup').src = icon('cup').url;
    if (this.$('icoPartner')) this.$('icoPartner').src = icon('cup').url;
    // Ingredientes da horta e pratos prontos no balcão (logo abaixo das xícaras)
    const cupsRow = this.$('cups').parentElement;
    const pantry = document.createElement('div');
    pantry.className = 'row pantry';
    for (const k of ['tomato', 'lettuce', 'corn']) {
      const img = document.createElement('img');
      img.src = icon(k).url;
      const span = document.createElement('span');
      span.id = `pantry_${k}`;
      pantry.append(img, span);
    }
    const dishes = document.createElement('div');
    dishes.className = 'row';
    dishes.innerHTML = '<img /><span id="dishes"></span>';
    dishes.querySelector('img').src = icon('salad').url;
    cupsRow.after(pantry, dishes);
    // Plaquinha sobre os pratos do balcão: uma linha por prato com as porções restantes
    this.dishBoard = document.createElement('div');
    this.dishBoard.className = 'dboard';
    this.overlay.appendChild(this.dishBoard);
    this.dishKey = '';
    this.project = (pos, yOff) => pix.project(pos, yOff);
  }

  setText(id, v) {
    if (this.ui[id] !== v && this.$(id)) {
      this.ui[id] = v;
      this.$(id).textContent = v;
    }
  }

  toast(text, kind = '') {
    const t = document.createElement('div');
    t.className = `toast ${kind}`;
    t.textContent = text;
    const box = this.$('toasts');
    box.appendChild(t);
    while (box.children.length > 4) box.firstChild.remove();
    setTimeout(() => t.classList.add('out'), 2400);
    setTimeout(() => t.remove(), 2900);
  }

  float(pos, text, color) {
    const el = document.createElement('div');
    el.className = 'floater';
    el.textContent = text;
    el.style.color = color;
    this.overlay.appendChild(el);
    this.floaters.push({ el, pos: pos.clone(), t: 0 });
  }

  objective({ player, npcs, machine, garden, game }) {
    if (!game.open) return 'Abra a cafeteria: ponha o CAVALETE na calçada';
    if (player.carry > 0) return npcs.front() ? 'Sirva o cliente no BALCÃO' : 'Aguarde um cliente no balcão';
    if (machine.ready > 0) return 'Pegue o café na CAFETEIRA';
    if (machine.brewing) return 'Preparando café...';
    if (game.beans > 0) return 'Use a CAFETEIRA atrás do balcão';
    if (garden.plots.some((p) => p.state === 'ready')) return 'Colha os grãos na HORTA';
    return 'Plante e regue café na HORTA';
  }

  // Linhas na ordem dos pratos no balcão (da bandeja de retirada para o caixa).
  // Só aparece com o barista perto dos pratos (de qualquer lado do balcão).
  updateDishBoard(game, plates, player) {
    const el = this.dishBoard;
    const c = plates?.[1].group.position;
    const near = c && player && Math.hypot(player.pos.x - (c.x + 0.2), player.pos.z - c.z) < DISH_BOARD_RANGE;
    if (!game.dishes.length || !near) {
      el.style.display = 'none';
      return;
    }
    const key = game.dishes.map((d) => `${d.r}:${d.n}:${d.res}`).join('|');
    if (key !== this.dishKey) {
      this.dishKey = key;
      el.replaceChildren(...game.dishes.map((d) => {
        const r = RECIPES[d.r];
        const row = document.createElement('div');
        row.className = 'drow';
        const img = document.createElement('img');
        img.src = icon(r.icon).url;
        const name = document.createElement('span');
        name.textContent = r.name;
        const pips = document.createElement('span');
        pips.className = 'dpips';
        // Um quadradinho por porção que está no balcão agora: verde = livre, amarelo = pedida
        for (let i = 0; i < d.n; i++) {
          const p = document.createElement('i');
          p.className = i < d.n - d.res ? 'free' : 'res';
          pips.appendChild(p);
        }
        const count = document.createElement('span');
        count.className = 'dcount';
        count.textContent = `${d.n}${d.res ? ` (${d.res} pedida${d.res > 1 ? 's' : ''})` : ''}`;
        row.append(img, name, pips, count);
        return row;
      }));
    }
    const p = this.project(c, 0.55);
    el.style.display = p.on ? 'grid' : 'none';
    el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
  }

  // s: { game, player, partner, npcs, machine, garden, current, coop, plates }
  update(dt, s) {
    const { game, player, machine, current } = s;

    if (current) {
      const p = this.project(current.it.pos, current.it.py);
      this.promptEl.style.display = 'block';
      this.promptEl.classList.toggle('off', !!current.l.off);
      if (this.promptEl.dataset.t !== current.l.text) {
        this.promptEl.dataset.t = current.l.text;
        this.promptEl.innerHTML = `${current.l.off ? '' : '<span class="key">E</span>'}${current.l.text}`;
      }
      this.promptEl.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
    } else this.promptEl.style.display = 'none';

    if (machine.brewing || machine.ready > 0) {
      const p = this.project(machine.pos, 2.1);
      this.machineBar.style.display = 'block';
      this.machineBar.firstElementChild.style.width = `${machine.brewing ? (machine.t / machine.dur) * 100 : 100}%`;
      this.machineBar.classList.toggle('done', !machine.brewing);
      this.machineBar.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
    } else this.machineBar.style.display = 'none';

    this.updateDishBoard(game, s.plates, player);

    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.t += dt;
      const p = this.project(f.pos, 2.4 + f.t * 1.2);
      f.el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      f.el.style.opacity = String(Math.min(1, 2.2 - f.t * 1.6));
      if (f.t > 1.4) {
        f.el.remove();
        this.floaters.splice(i, 1);
      }
    }

    // Parceiro (co-op): etiqueta sobre o personagem e linha no HUD
    if (s.coop) {
      const tag = this.$('partnerTag');
      if (s.partner && tag) {
        const p = this.project(s.partner.pos, 1.75);
        tag.style.display = p.on ? 'block' : 'none';
        tag.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, -100%)`;
      } else if (tag) tag.style.display = 'none';
      this.setText('partner', s.partner ? `${s.partner.carry}/${game.maxCarry}` : 'aguardando...');
    }

    const stars = game.stars;
    this.starEls.forEach((el, i) => {
      const src = icon(i < stars ? 'star' : 'starOff').url;
      if (el.dataset.src !== src) {
        el.src = src;
        el.dataset.src = src;
      }
    });
    const prog = stars >= 5 ? Math.min(1, (game.rep - 80) / 20) : (game.rep % 20) / 20;
    this.$('repFill').style.width = `${prog * 100}%`;
    this.setText('queueInfo', `Fila ${s.npcs.queueLength}/${game.queueCap}`);
    this.setText('money', `$${game.money}`);
    this.setText('beans', `${game.beans}`);
    this.setText('cups', `${player.carry}/${game.maxCarry}`);
    for (const k of ['tomato', 'lettuce', 'corn']) this.setText(`pantry_${k}`, `${game.pantry[k]}`);
    this.setText('dishes', `Porções ${game.dishes.reduce((s, d) => s + d.n, 0)}`);
    this.setText('served', `Atendidos ${game.served}`);
    this.setText('objective', this.objective(s));
  }
}
