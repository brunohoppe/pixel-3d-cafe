// Cozinha: culturas da horta, receitas do fogão e a lógica do fogão.
// Ingredientes ficam em game.pantry (tomate, alface, milho); grãos de café continuam em game.beans.
// Prato pronto vai para o balcão (sem limite; mesma receita soma porções): game.dishes = [{ r, n, res }]
// (r = índice em RECIPES, n = porções restantes, res = porções já pedidas por clientes na fila).
// Ao entrar na fila, o cliente pode pedir uma porção livre (reserva); paga ao receber o café
// (ver chargeCustomer). Se desistir, a reserva volta.

// Culturas que podem ser plantadas num canteiro (o índice viaja pela rede)
export const CROPS = [
  { id: 'coffee', name: 'Café', icon: 'bean', note: 'grãos para a cafeteira' },
  { id: 'tomato', name: 'Tomate', icon: 'tomato', note: 'ingrediente do fogão', color: 0xe8424f },
  { id: 'lettuce', name: 'Alface', icon: 'lettuce', note: 'ingrediente do fogão', color: 0x7fd65a },
  { id: 'corn', name: 'Milho', icon: 'corn', note: 'ingrediente do fogão', color: 0xffd34e },
];
export const HARVEST = 2; // unidades por colheita
export const PANTRY = ['tomato', 'lettuce', 'corn'];

const NAMES = { beans: 'grão', tomato: 'tomate', lettuce: 'alface', corn: 'milho' };

// time em segundos; portions = porções que uma panela rende; price = preço de cada porção
export const RECIPES = [
  { id: 'salad', name: 'Salada da horta', icon: 'salad', needs: { lettuce: 2, tomato: 1 }, portions: 3, price: 5, time: 5, color: 0x7fd65a, top: 0xe8424f },
  { id: 'soup', name: 'Sopa de tomate', icon: 'soup', needs: { tomato: 3 }, portions: 4, price: 4, time: 7, color: 0xd8322a, top: 0xf4ead8 },
  { id: 'pamonha', name: 'Pamonha', icon: 'pamonha', needs: { corn: 3 }, portions: 3, price: 5, time: 7, color: 0x6aa84f, top: 0xf3d26b },
  { id: 'cake', name: 'Bolo de milho com café', icon: 'cake', needs: { corn: 2, beans: 1 }, portions: 6, price: 3, time: 9, color: 0xf3d26b, top: 0x6b3e22 },
];
export const ORDER_CHANCE = 0.55; // chance de um cliente da fila pedir prato, se houver porção livre

// Porções no balcão (total) e livres (não pedidas)
export const portionsLeft = (game) => game.dishes.reduce((s, d) => s + d.n, 0);
export const portionsFree = (game) => game.dishes.reduce((s, d) => s + d.n - d.res, 0);

// Cliente entrando na fila: talvez peça uma porção livre. Devolve o índice da receita ou -1
export function orderDish(game) {
  const free = game.dishes.filter((d) => d.n - d.res > 0);
  if (!free.length || Math.random() >= ORDER_CHANCE) return -1;
  const d = free[Math.floor(Math.random() * free.length)];
  d.res++;
  return d.r;
}

// Cliente desistiu: libera a porção reservada
export function releaseDish(game, r) {
  const d = game.dishes.find((x) => x.r === r && x.res > 0);
  if (d) d.res--;
}

// Entrega a porção reservada; prato vazio sai do balcão. Devolve a receita vendida ou null
export function sellDish(game, r) {
  const i = game.dishes.findIndex((x) => x.r === r && x.res > 0);
  if (i < 0) return null;
  const d = game.dishes[i];
  d.res--;
  d.n--;
  if (d.n <= 0) game.dishes.splice(i, 1);
  return RECIPES[r];
}

export const have = (game, k) => (k === 'beans' ? game.beans : game.pantry[k] || 0);
export const canAfford = (game, r) => Object.entries(r.needs).every(([k, n]) => have(game, k) >= n);
export const needsText = (game, r) =>
  Object.entries(r.needs).map(([k, n]) => `${n} ${NAMES[k]} (tem ${have(game, k)})`).join(' · ');

function consume(game, r) {
  for (const [k, n] of Object.entries(r.needs)) {
    if (k === 'beans') game.beans -= n;
    else game.pantry[k] -= n;
  }
}

export class Stove {
  constructor(world, particles) {
    this.world = world;
    this.particles = particles;
    this.recipe = -1; // receita no fogo (-1 = apagado)
    this.t = 0;
    this.pos = { x: -3.85, y: 0.12, z: -10.4 };
    this.steamT = 0;
  }

  get cooking() {
    return this.recipe >= 0;
  }

  get dur() {
    return RECIPES[this.recipe]?.time || 1;
  }

  // Por que não dá para cozinhar agora (null = pode)
  // O balcão não tem limite de porções: só o fogão ocupado impede
  blocked() {
    return this.cooking ? 'busy' : null;
  }

  start(game, i) {
    const r = RECIPES[i];
    if (!r || this.blocked(game) || !canAfford(game, r)) return false;
    consume(game, r);
    this.recipe = i;
    this.t = 0;
    return true;
  }

  // Lógica (só quem simula)
  tick(dt, game, fx) {
    if (!this.cooking) return;
    this.t += dt;
    if (this.t < this.dur) return;
    const r = RECIPES[this.recipe];
    // Mesma receita já no balcão: soma as porções no mesmo prato (no máx. 1 prato por receita)
    const same = game.dishes.find((d) => d.r === this.recipe);
    if (same) same.n += r.portions;
    else game.dishes.push({ r: this.recipe, n: r.portions, res: 0 });
    this.recipe = -1;
    this.t = 0;
    fx.sfx('ready');
    fx.float(this.pos, `${r.name} (${r.portions} porções) no balcão!`, '#ffd34e');
  }

  // Visual (todos): chama, panela, vapor e pratos no balcão
  render(dt, time, game) {
    const s = this.world.stove;
    s.pot.visible = this.cooking;
    const col = this.cooking ? (Math.floor(time * 6) % 2 ? 0xff7a2a : 0xffb84e) : 0x6a6e7c;
    s.flameMat.color.setHex(col);
    s.flameMat.emissive.setHex(this.cooking ? 0xff5a10 : 0x000000);
    if (this.cooking) {
      this.steamT -= dt;
      if (this.steamT <= 0) {
        this.steamT = 0.12;
        const p = s.steamPos;
        this.particles.spawn(p.x + (Math.random() - 0.5) * 0.2, p.y, p.z, 0, 1.0, 0, 0.8, 0.11, 0xf4f4f4, -0.3);
      }
    }
    this.world.dishPlates.forEach((d, i) => {
      const dish = game.dishes[i];
      const r = RECIPES[dish?.r];
      d.group.visible = !!r;
      if (!r) return;
      d.foodMat.color.setHex(r.color);
      d.topMat.color.setHex(r.top);
      // A comida baixa conforme as porções acabam (caixa de 0,1 de altura sobre o prato)
      const f = Math.min(1, Math.max(0.25, dish.n / r.portions));
      d.food.scale.y = f;
      d.food.position.y = 0.03 + 0.05 * f;
      d.top.position.y = 0.03 + 0.1 * f + 0.02;
    });
  }

  toNet() {
    return [this.recipe, Math.round(this.t * 100) / 100];
  }

  fromNet(a) {
    [this.recipe, this.t] = a;
  }
}
