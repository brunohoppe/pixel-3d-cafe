import { addRep } from './state.js';
import { AFRAME_SPOTS } from '../world.js';
import { CROPS, HARVEST, RECIPES, sellDish } from './kitchen.js';

// Cobra o café entregue a um cliente (no balcão ou na retirada). frac = paciência restante 0..1
export function chargeCustomer(game, fx, npc, frac) {
  const tip = Math.round(4 * frac);
  game.money += 5 + tip;
  game.served++;
  addRep(game, 4 + Math.round(3 * frac), fx);
  fx.sfx('serve');
  fx.float(npc.pos, tip > 0 ? `+$${5 + tip} (gorjeta!)` : '+$5', '#ffd34e');
  // Cliente que pediu prato leva a porção reservada junto com o café
  const dish = npc.food >= 0 ? sellDish(game, npc.food) : null;
  npc.food = -1;
  if (dish) {
    game.money += dish.price;
    // Uma linha acima do valor do café (os dois sobem juntos sem se sobrepor)
    const above = { x: npc.pos.x, y: npc.pos.y + 0.45, z: npc.pos.z };
    fx.float(above, `+$${dish.price} ${dish.name}`, '#7fd65a');
  }
}

// Objetos interativos. label(player) roda em todos; action(player, arg) só em quem simula.
// Cada um tem um `id` estável para o pedido de interação viajar pela rede.
// `ui`: em vez de agir direto, abre uma tela local (ex.: menu de pedidos), que depois
// manda action(player, arg) com a escolha.
export function buildInteractables({ game, machine, stove, garden, npcs, fx }) {
  const list = [];

  list.push({
    id: 'machine', pos: machine.pos, r: 2.0, py: 2.6,
    label(pl) {
      const { canPick, canBrew } = machine.options(pl, game);
      if (canPick && canBrew) return { text: 'Pegar café + preparar mais' };
      if (canPick) return { text: `Pegar café (${machine.ready})` };
      if (canBrew) return { text: 'Fazer café (1 grão = 2)' };
      if (machine.brewing) return { text: `Preparando... ${Math.floor((machine.t / machine.dur) * 100)}%`, off: true };
      if (machine.ready > 0) return { text: 'Mãos cheias!', off: true };
      return { text: 'Sem grãos — colha na horta', off: true };
    },
    action(pl) {
      const { canPick, canBrew } = machine.options(pl, game);
      if (canPick) {
        const n = Math.min(machine.ready, game.maxCarry - pl.carry);
        machine.ready -= n;
        pl.carry += n;
        fx.sfx('pick', pl.id);
        fx.float(pl.pos, `+${n} café`, '#f4ead8');
      }
      if (canBrew) {
        game.beans--;
        machine.brewing = true;
        machine.t = 0;
        fx.sfx('brew');
      }
      if (!canPick && !canBrew) fx.sfx('deny', pl.id);
    },
  });

  list.push({
    id: 'counter', pos: { x: -4.5, y: 0.12, z: -7 }, r: 2.0, py: 1.6,
    label(pl) {
      if (!npcs.front()) return null;
      if (pl.carry <= 0) return { text: 'Cliente esperando — pegue café', off: true };
      return { text: 'Servir café' };
    },
    action(pl) {
      if (!npcs.front() || pl.carry <= 0) return fx.sfx('deny', pl.id);
      const { npc, frac } = npcs.serve();
      pl.carry--;
      chargeCustomer(game, fx, npc, frac);
    },
  });

  // Caixa registradora: menu de pedidos para indicar quem retira no balcão (sem fila)
  list.push({
    id: 'orders', pos: { x: -2.4, y: 0.12, z: -7 }, r: 1.3, py: 1.6, ui: 'orders',
    remote: true, // também pelo app do celular, de qualquer lugar
    label() {
      return { text: `Pedidos (${npcs.queueLength} na fila)` };
    },
    action(pl, npcId) {
      const n = typeof npcId === 'number' && npcs.sendToPickup?.(npcId) && npcs.list.find((m) => m.id === npcId);
      if (!n) return fx.sfx('deny', pl.id);
      fx.sfx('join');
      fx.float(n.pos, 'vai retirar no balcão', '#9fd6f0');
    },
  });

  // Cavalete "ABERTO": levar para a calçada abre a cafeteria; guardar lá dentro fecha
  list.push({
    id: 'sign', r: 1.2, py: 1.8,
    get pos() {
      return AFRAME_SPOTS[game.open ? 'out' : 'in'];
    },
    label() {
      return { text: game.open ? 'Guardar cavalete (fechar)' : 'Pôr cavalete na calçada (abrir)' };
    },
    action() {
      game.open = !game.open;
      fx.sfx('pick');
      fx.toast(game.open ? 'Cafeteria ABERTA!' : 'Cafeteria FECHADA — novos clientes não entram', game.open ? 'gold' : 'orange');
    },
  });

  // Bandeja no balcão: mãos com café → deixa tudo; mãos vazias → pega
  list.push({
    id: 'stash', pos: { x: -7.5, y: 0.12, z: -7 }, r: 1.4, py: 1.4,
    label(pl) {
      const n = game.counterCups, space = game.counterMax - n;
      if (pl.carry > 0 && space > 0) return { text: `Deixar café no balcão (${n}/${game.counterMax})` };
      if (pl.carry > 0) return { text: 'Bandeja do balcão cheia', off: true };
      if (n > 0) return { text: `Pegar café do balcão (${n})` };
      return null; // vazio e mãos vazias: não atrapalha o "Servir" ao lado
    },
    action(pl) {
      const space = game.counterMax - game.counterCups;
      if (pl.carry > 0 && space > 0) {
        const k = Math.min(pl.carry, space);
        pl.carry -= k;
        game.counterCups += k;
        fx.sfx('pick', pl.id);
        fx.float(pl.pos, `-${k} café`, '#f4ead8');
      } else if (pl.carry === 0 && game.counterCups > 0) {
        const k = Math.min(game.counterCups, game.maxCarry);
        game.counterCups -= k;
        pl.carry += k;
        fx.sfx('pick', pl.id);
        fx.float(pl.pos, `+${k} café`, '#f4ead8');
      } else fx.sfx('deny', pl.id);
    },
  });

  // Fogão: abre o popup de receitas; action(player, índice da receita)
  list.push({
    id: 'stove', pos: stove.pos, r: 1.5, py: 2.0, ui: 'stove',
    label() {
      if (stove.cooking) {
        const pct = Math.floor((stove.t / stove.dur) * 100);
        return { text: `Cozinhando ${RECIPES[stove.recipe].name}... ${pct}%`, off: true };
      }
      return { text: 'Fogão: cozinhar' };
    },
    action(pl, i) {
      if (!stove.start(game, i)) return fx.sfx('deny', pl.id);
      fx.sfx('brew');
      fx.float(stove.pos, `Cozinhando ${RECIPES[i].name}`, '#f4ead8');
    },
  });

  garden.plots.forEach((p, i) => {
    list.push({
      id: `plot${i}`, pos: p.pos, r: 2.1, py: 1.4,
      // Canteiro vazio: abre o popup para escolher o que plantar
      get ui() {
        return p.state === 'empty' ? 'plant' : null;
      },
      label() {
        const pct = Math.floor(p.g * 100);
        const c = CROPS[p.crop] || CROPS[0];
        if (p.state === 'empty') return { text: 'Plantar...' };
        if (p.state === 'ready') return { text: `Colher (+${HARVEST} ${c.name.toLowerCase()})` };
        if (!p.watered) return { text: `Regar ${c.name.toLowerCase()} (${pct}%)` };
        return { text: `${c.name} crescendo... ${pct}%`, off: true };
      },
      action(pl, cropIdx) {
        if (p.state === 'empty') {
          garden.plant(p, CROPS[cropIdx] ? cropIdx : 0);
          fx.sfx('plant');
          fx.burst(p.pos, 0x5c3820, 10, { y: 0.3 });
        } else if (p.state === 'ready') {
          const c = CROPS[p.crop] || CROPS[0];
          garden.harvest(p);
          if (c.id === 'coffee') game.beans += HARVEST;
          else game.pantry[c.id] += HARVEST;
          fx.sfx('harvest');
          fx.burst(p.pos, c.color ?? 0xd8322a, 12, { y: 0.6 });
          fx.float(p.pos, `+${HARVEST} ${c.id === 'coffee' ? 'grãos' : c.name.toLowerCase()}`, '#f4ead8');
        } else if (!p.watered) {
          garden.water(p);
          fx.sfx('water');
          fx.burst(p.pos, 0x5b9be8, 14, { y: 1.4, up: 1, grav: 9 });
        } else fx.sfx('deny', pl.id);
      },
    });
  });

  return list;
}

// Interativo mais próximo dentro do raio, com rótulo
export function findInteractable(list, player) {
  const pp = player.pos;
  let best = null, bestD = Infinity;
  for (const it of list) {
    const d = Math.hypot(it.pos.x - pp.x, it.pos.z - pp.z);
    if (d > it.r || d >= bestD) continue;
    const l = it.label(player);
    if (!l) continue;
    best = { it, l };
    bestD = d;
  }
  return best;
}
