// Emberwood world: one state object, stepped in fixed 1/60 s ticks.
// Player gathers wood/stone/berries/fiber, crafts at the C menu, survives
// nights of wolves, and wins by lighting a Signal Fire on day 5 (or any
// day, once a campfire stands) — rescued at dawn.
import { ALPHA, COOK_MEAT_HUNGER, DAY, EAT_BERRY_HUNGER, GATHER, PLAYER, RECIPES, WOLF, WORLD } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_GATHER = 1;
export const EVENT_CRAFT = 2;
export const EVENT_HURT = 4;
export const EVENT_WOLF_DOWN = 8;
export const EVENT_DAY = 16;
export const EVENT_NIGHT = 32;
export const EVENT_WIN = 64;
export const EVENT_OVER = 128;
export const EVENT_EAT = 256;
export const EVENT_TRAP = 512;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) { return Math.hypot(ax - bx, ay - by); }

export function createWorld(random) {
  const state = {
    time: 0, day: 1, phase: 'day', phaseTime: 0,
    player: {
      x: WORLD.width / 2, y: WORLD.height / 2, vx: 0, vy: 0,
      facing: 1, health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0 },
      hasTorch: false, hasSpear: false, hasShelter: false,
      attackTimer: 0, gatherTimer: 0, gatherTarget: null, hurtFlash: 0,
      swing: 0, // attack swing animation 0..1
    },
    nodes: [], wolves: [], fires: [], // fires: {x,y,kind:'camp'|'signal',lit}
    traps: [], // traps: {x,y} — snares that snap on the next wolf
    particles: [], floaters: [], // floaters: {x,y,text,life,color}
    kills: 0, gathered: 0, crafted: 0,
    won: false, over: false, overReason: '',
    message: '', messageTimer: 0,
    weather: 'clear', // 'clear' | 'rain' | 'fog' — re-rolled each dawn
    wolvesSpawnedTonight: 0, shelterUsedTonight: false,
  };

  function rollWeather() {
    const r = random.next();
    state.weather = r < 0.5 ? 'clear' : r < 0.8 ? 'rain' : 'fog';
  }

  function scatter(kind, count, minGap) {
    const placed = [];
    let guard = 0;
    while (placed.length < count && guard < count * 40) {
      guard += 1;
      const x = random.range(60, WORLD.width - 60);
      const y = random.range(60, WORLD.height - 60);
      if (dist(x, y, state.player.x, state.player.y) < 120) continue;
      if (placed.some((p) => dist(x, y, p.x, p.y) < minGap)) continue;
      placed.push({ kind, x, y, amount: kind === 'tree' ? 3 : kind === 'rock' ? 3 : kind === 'bush' ? 2 : 2, max: kind === 'tree' ? 3 : kind === 'rock' ? 3 : 2, wobble: random.range(0, TAU) });
    }
    return placed;
  }

  function reset() {
    state.time = 0; state.day = 1; state.phase = 'day'; state.phaseTime = 0;
    Object.assign(state.player, {
      x: WORLD.width / 2, y: WORLD.height / 2, vx: 0, vy: 0, facing: 1,
      health: PLAYER.maxHealth, hunger: PLAYER.maxHunger,
      inv: { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0 },
      hasTorch: false, hasSpear: false, hasShelter: false,
      attackTimer: 0, gatherTimer: 0, gatherTarget: null, hurtFlash: 0, swing: 0,
    });
    state.nodes = [
      ...scatter('tree', 26, 70), ...scatter('rock', 14, 80),
      ...scatter('bush', 12, 90), ...scatter('grass', 18, 60),
    ];
    state.wolves = []; state.fires = []; state.traps = []; state.particles = []; state.floaters = [];
    state.kills = 0; state.gathered = 0; state.crafted = 0;
    state.won = false; state.over = false; state.overReason = '';
    state.message = 'Gather wood, stone, berries and fiber — survive 5 days!'; state.messageTimer = 6;
    rollWeather();
    state.wolvesSpawnedTonight = 0; state.shelterUsedTonight = false;
  }

  function say(text, seconds = 3) { state.message = text; state.messageTimer = seconds; }

  function floater(x, y, text, color = '#ffe9a8') {
    state.floaters.push({ x, y, text, life: 1.2, color });
  }

  function burst(x, y, color, n = 10) {
    for (let i = 0; i < n; i += 1) {
      const a = random.range(0, TAU);
      const s = random.range(30, 130);
      state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: random.range(0.3, 0.7), color });
    }
  }

  function dropLoot(wolf) {
    // A beaten wolf leaves a pelt (fiber) and raw meat — food you cook.
    const p = state.player;
    const pelt = wolf.alpha ? 2 : 1;
    const meat = wolf.alpha ? 2 : 1;
    p.inv.fiber = Math.min(99, p.inv.fiber + pelt);
    p.inv.meat = Math.min(99, p.inv.meat + meat);
    floater(wolf.x, wolf.y - 20, wolf.alpha ? `Alpha down! +${pelt} fiber · +${meat} meat` : `+${pelt} fiber (pelt) · +${meat} meat`, '#e8d8a8');
  }

  function nearestNode(maxRange) {
    const p = state.player;
    let best = null; let bestD = maxRange;
    for (const n of state.nodes) {
      if (n.amount <= 0) continue;
      const d = dist(p.x, p.y, n.x, n.y);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  function nearestWolf(maxRange) {
    const p = state.player;
    let best = null; let bestD = maxRange;
    for (const w of state.wolves) {
      const d = dist(p.x, p.y, w.x, w.y);
      if (d < bestD) { bestD = d; best = w; }
    }
    return best;
  }

  function canAfford(recipe) {
    return Object.entries(recipe.cost).every(([k, v]) => state.player.inv[k] >= v);
  }

  function craft(id) {
    const recipe = RECIPES[id];
    if (!recipe || state.over || state.won) return false;
    if (!canAfford(recipe)) { say(`Not enough for ${recipe.name}`); return false; }
    const p = state.player;
    if (id === 'torch' && p.hasTorch) { say('You already carry a torch'); return false; }
    if (id === 'spear' && p.hasSpear) { say('You already carry a spear'); return false; }
    if (id === 'shelter' && p.hasShelter) { say('Shelter already built'); return false; }
    if (id === 'campfire' && state.fires.some((f) => f.kind === 'camp')) { say('A campfire already burns'); return false; }
    if (id === 'signal') {
      const camp = state.fires.find((f) => f.kind === 'camp');
      if (!camp) { say('Signal Fire needs a campfire first'); return false; }
      if (state.fires.some((f) => f.kind === 'signal')) { say('Signal Fire already lit'); return false; }
    }
    if (id === 'trap' && state.traps.length >= 3) { say('Three snares already set — that is the most'); return false; }
    if (id === 'remedy' && p.health >= PLAYER.maxHealth) { say('Already at full health — save the herbs'); return false; }
    for (const [k, v] of Object.entries(recipe.cost)) p.inv[k] -= v;
    state.crafted += 1;
    if (id === 'torch') { p.hasTorch = true; say('Torch crafted — the dark is less dark'); }
    if (id === 'spear') { p.hasSpear = true; say('Spear crafted — +14 damage, longer reach'); }
    if (id === 'shelter') { p.hasShelter = true; say('Shelter built — press Z at night to sleep through it'); }
    if (id === 'campfire') {
      state.fires.push({ x: p.x + p.facing * 44, y: p.y + 30, kind: 'camp', lit: true });
      say('Campfire lit — warmth, healing, wolves keep back');
      burst(p.x + p.facing * 44, p.y + 30, '#ff9d3c', 16);
    }
    if (id === 'signal') {
      const camp = state.fires.find((f) => f.kind === 'camp');
      state.fires.push({ x: camp.x, y: camp.y - 6, kind: 'signal', lit: true });
      say('SIGNAL FIRE LIT! Hold out until dawn — rescue is coming!');
      burst(camp.x, camp.y, '#ffd76a', 26);
    }
    if (id === 'trap') {
      state.traps.push({ x: p.x + p.facing * 30, y: p.y + 18 });
      say('Snare set — the next wolf that steps here will regret it');
    }
    if (id === 'remedy') {
      p.health = Math.min(PLAYER.maxHealth, p.health + 30);
      say('Herbal remedy — +30 health, brewed from forest herbs');
      burst(p.x, p.y, '#9be37a', 12);
    }
    return true;
  }

  function eat() {
    const p = state.player;
    if (p.inv.berry <= 0) { say('No berries — gather from bushes'); return false; }
    if (p.hunger >= PLAYER.maxHunger) { say('Already full'); return false; }
    p.inv.berry -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + EAT_BERRY_HUNGER);
    floater(p.x, p.y - 26, '+30 food', '#9be37a');
    return true;
  }

  // Cook a wolf's raw meat over the campfire: a hot meal beats raw berries.
  function cook() {
    const p = state.player;
    if (p.inv.meat <= 0) return false;
    const camp = state.fires.find((f) => f.kind === 'camp');
    if (!camp || dist(p.x, p.y, camp.x, camp.y) >= 130) { say('Cook at a campfire — stand close to the flames'); return false; }
    if (p.hunger >= PLAYER.maxHunger) { say('Already full'); return false; }
    p.inv.meat -= 1;
    p.hunger = Math.min(PLAYER.maxHunger, p.hunger + COOK_MEAT_HUNGER);
    floater(p.x, p.y - 26, `Cooked meat! +${COOK_MEAT_HUNGER} food`, '#ffb35c');
    burst(p.x, p.y, '#ff9d3c', 10);
    return true;
  }

  function sleepThroughNight() {
    const p = state.player;
    if (state.phase !== 'night' || !p.hasShelter || state.shelterUsedTonight) return false;
    state.shelterUsedTonight = true;
    // Dawn now: skip to next morning, small hunger cost, wolves leave.
    state.wolves = [];
    state.phase = 'day'; state.phaseTime = 0; state.day += 1;
    p.hunger = Math.max(1, p.hunger - 15);
    p.health = Math.min(PLAYER.maxHealth, p.health + 10);
    say(`You slept safely. Day ${state.day} — the forest wakes.`);
    return true;
  }

  function spawnWolf() {
    const p = state.player;
    const edge = random.int(0, 3);
    const x = edge === 0 ? 40 : edge === 1 ? WORLD.width - 40 : random.range(80, WORLD.width - 80);
    const y = edge === 2 ? 40 : edge === 3 ? WORLD.height - 40 : random.range(80, WORLD.height - 80);
    // Pack roles: the first wolf of the night charges head-on; the rest are
    // flankers that circle to the player's sides so the pack surrounds you.
    // From night 3, the first wolf is an ALPHA: bigger, tougher, harder hit.
    const idx = state.wolvesSpawnedTonight;
    const alpha = state.day >= 3 && idx === 0;
    state.wolves.push({
      x, y, health: alpha ? ALPHA.maxHealth : WOLF.maxHealth, maxHealth: alpha ? ALPHA.maxHealth : WOLF.maxHealth,
      speed: alpha ? ALPHA.speed : WOLF.speed, damage: alpha ? ALPHA.damage : WOLF.damage,
      radius: alpha ? ALPHA.radius : WOLF.radius, alpha,
      attackTimer: 0, howl: random.range(0, TAU),
      packRole: idx === 0 ? 'chaser' : 'flanker',
      flank: idx * 2.1 + random.range(-0.3, 0.3),
    });
    if (alpha) say('An ALPHA wolf leads the hunt tonight — bigger, faster, meaner!');
  }

  function step(dt, input, autopilot) {
    if (state.over || state.won) return EVENT_NONE;
    const p = state.player;
    let events = EVENT_NONE;
    state.time += dt;

    // --- day / night clock ---
    state.phaseTime += dt;
    const phaseLen = state.phase === 'day' ? DAY.dayLength : DAY.nightLength;
    if (state.phaseTime >= phaseLen) {
      state.phaseTime = 0;
      if (state.phase === 'day') {
        state.phase = 'night'; state.wolvesSpawnedTonight = 0; state.shelterUsedTonight = false;
        say('Night falls — wolves hunt in the dark. Stay near fire!');
        events |= EVENT_NIGHT;
      } else {
        state.phase = 'day'; state.day += 1;
        state.wolves = [];
        rollWeather();
        if (state.fires.some((f) => f.kind === 'signal')) {
          state.won = true;
          say('A rescue boat sees your signal fire!');
          return events | EVENT_WIN;
        }
        // Dawn regrowth: every depleted node grows back one unit, so the
        // forest never runs dry in the late game.
        let regrew = 0;
        for (const n of state.nodes) { if (n.amount < n.max) { n.amount += 1; regrew += 1; } }
        const regrowNote = regrew > 0 ? ' The forest regrows a little.' : '';
        if (state.weather === 'rain') say(`Day ${state.day} dawns — rain. Wolves slow down, but so does the fire's reach.${regrowNote}`);
        else if (state.weather === 'fog') say(`Day ${state.day} dawns — thick fog. Watch the tree line.${regrowNote}`);
        else say(`Day ${state.day} dawns. ${DAY.daysToWin - state.day + 1} day(s) left to survive.${regrowNote}`);
        events |= EVENT_DAY;
        if (state.day > DAY.daysToWin) {
          state.won = true;
          say('You survived 5 days in Emberwood!');
          return events | EVENT_WIN;
        }
      }
    }

    // --- night wolf spawns ---
    if (state.phase === 'night') {
      const want = Math.min(WOLF.spawnPerNight + state.day - 1, 6);
      if (state.wolvesSpawnedTonight < want && state.phaseTime > 2 + state.wolvesSpawnedTonight * 6) {
        spawnWolf();
        state.wolvesSpawnedTonight += 1;
      }
    }

    // --- movement ---
    const auto = autopilot ? autopilot(state) : null;
    let mx = auto ? auto.x : input.x; let my = auto ? auto.y : input.y;
    const len = Math.hypot(mx, my);
    if (len > 0) {
      p.x += (mx / len) * PLAYER.speed * dt;
      p.y += (my / len) * PLAYER.speed * dt;
      p.facing = mx !== 0 ? Math.sign(mx) : p.facing;
    }
    p.x = Math.max(24, Math.min(WORLD.width - 24, p.x));
    p.y = Math.max(24, Math.min(WORLD.height - 24, p.y));
    p.attackTimer = Math.max(0, p.attackTimer - dt);
    p.hurtFlash = Math.max(0, p.hurtFlash - dt);
    p.swing = Math.max(0, p.swing - dt * 3);

    // --- hunger / health ---
    p.hunger -= (DAY.hungerPerSecond + (state.phase === 'night' ? DAY.hungerNightExtra : 0)) * dt;
    if (p.hunger <= 0) {
      p.hunger = 0;
      p.health -= DAY.starveDamagePerSecond * dt;
      if (Math.random() < dt * 2) floater(p.x, p.y - 26, 'Starving!', '#ff7a6a');
    }
    const nearFire = state.fires.some((f) => f.kind === 'camp' && dist(p.x, p.y, f.x, f.y) < 130);
    if (nearFire && p.health < PLAYER.maxHealth) p.health = Math.min(PLAYER.maxHealth, p.health + DAY.healNearFirePerSecond * dt);
    if (p.health <= 0) {
      p.health = 0; state.over = true; state.overReason = p.hunger <= 0 ? 'starved' : 'slain by wolves';
      return events | EVENT_OVER;
    }

    // --- gather / attack ---
    const wantGather = input.gather || (auto && auto.gather);
    const wantAttack = input.attack || (auto && auto.attack);
    if (wantAttack && p.attackTimer <= 0) {
      const range = PLAYER.attackRange + (p.hasSpear ? 26 : 0);
      const wolf = nearestWolf(range + WOLF.radius);
      p.attackTimer = PLAYER.attackCooldown;
      p.swing = 1;
      if (wolf) {
        const dmg = PLAYER.attackDamage + (p.hasSpear ? 14 : 0);
        wolf.health -= dmg;
        burst(wolf.x, wolf.y, '#ff5a4a', 8);
        floater(wolf.x, wolf.y - 20, `-${dmg}`, '#ff8a7a');
        if (wolf.health <= 0) {
          state.wolves = state.wolves.filter((w) => w !== wolf);
          state.kills += 1;
          dropLoot(wolf);
          events |= EVENT_WOLF_DOWN;
        }
      }
    }
    if (wantGather) {
      const node = nearestNode(PLAYER.gatherRange);
      if (node) {
        if (p.gatherTarget !== node) { p.gatherTarget = node; p.gatherTimer = 0; }
        p.gatherTimer += dt;
        if (p.gatherTimer >= PLAYER.gatherTime) {
          p.gatherTimer = 0;
          node.amount -= 1;
          state.gathered += 1;
          const gain = node.kind === 'tree' ? GATHER.treeWood : node.kind === 'rock' ? GATHER.rockStone : node.kind === 'bush' ? GATHER.bushBerries : GATHER.grassFiber;
          const key = node.kind === 'tree' ? 'wood' : node.kind === 'rock' ? 'stone' : node.kind === 'bush' ? 'berry' : 'fiber';
          p.inv[key] = Math.min(99, p.inv[key] + gain);
          burst(node.x, node.y - 10, node.kind === 'tree' ? '#8fd07a' : node.kind === 'rock' ? '#b8b8c8' : node.kind === 'bush' ? '#e87ab8' : '#d8e88a', 7);
          floater(node.x, node.y - 24, `+${gain} ${key}`, '#ffe9a8');
          events |= EVENT_GATHER;
          if (node.amount <= 0) { p.gatherTarget = null; }
        }
      } else { p.gatherTarget = null; p.gatherTimer = 0; }
    } else { p.gatherTarget = null; p.gatherTimer = 0; }

    // --- wolves hunt ---
    for (const w of [...state.wolves]) {
      const d = dist(w.x, w.y, p.x, p.y);
      const camp = state.fires.find((f) => f.kind === 'camp');
      const fireD = camp ? dist(w.x, w.y, camp.x, camp.y) : Infinity;
      // Pack tactics: chasers run straight at you; flankers aim for a point
      // circling your sides, so the pack closes in from several directions.
      let tx = p.x; let ty = p.y;
      if (w.packRole === 'flanker') {
        const fa = (w.flank ?? 0) + state.time * 0.12;
        tx = p.x + Math.cos(fa) * 95;
        ty = p.y + Math.sin(fa) * 95;
      }
      if (fireD < WOLF.fireKeepAway) {
        // Circle the fire instead of charging through it.
        const a = Math.atan2(w.y - camp.y, w.x - camp.x) + dt * 0.5;
        tx = camp.x + Math.cos(a) * (WOLF.fireKeepAway + 10);
        ty = camp.y + Math.sin(a) * (WOLF.fireKeepAway + 10);
      }
      const dd = dist(w.x, w.y, tx, ty);
      if (dd > 1) {
        // Rain muddies the forest floor: wolves run a little slower.
        const speed = (w.speed ?? WOLF.speed) * (state.weather === 'rain' ? 0.88 : 1);
        w.x += ((tx - w.x) / dd) * speed * dt;
        w.y += ((ty - w.y) / dd) * speed * dt;
      }
      // Separation: pack mates don't stack on one spot.
      for (const o of state.wolves) {
        if (o === w) continue;
        const od = dist(w.x, w.y, o.x, o.y);
        if (od > 0 && od < 42) {
          const push = (42 - od) * 0.5 * dt * 4;
          w.x += ((w.x - o.x) / od) * push;
          w.y += ((w.y - o.y) / od) * push;
        }
      }
      // Snares: a wolf stepping on a set trap takes a heavy hit.
      for (const t of [...state.traps]) {
        if (dist(w.x, w.y, t.x, t.y) < 28) {
          state.traps = state.traps.filter((x) => x !== t);
          w.health -= 25;
          burst(w.x, w.y, '#e8d8a8', 12);
          floater(w.x, w.y - 20, 'SNAP! -25', '#e8d8a8');
          events |= EVENT_TRAP;
          if (w.health <= 0) {
            state.wolves = state.wolves.filter((x) => x !== w);
            state.kills += 1;
            dropLoot(w);
            events |= EVENT_WOLF_DOWN;
          }
          break;
        }
      }
      if (!state.wolves.includes(w)) continue;
      w.attackTimer = Math.max(0, w.attackTimer - dt);
      if (d < PLAYER.radius + (w.radius ?? WOLF.radius) + 4 && w.attackTimer <= 0) {
        w.attackTimer = WOLF.attackCooldown;
        const dmg = w.damage ?? WOLF.damage;
        p.health -= dmg;
        p.hurtFlash = 0.5;
        burst(p.x, p.y, '#ff5a4a', 10);
        floater(p.x, p.y - 26, `-${dmg}`, '#ff7a6a');
        events |= EVENT_HURT;
        if (p.health <= 0) {
          p.health = 0; state.over = true; state.overReason = 'slain by wolves';
          return events | EVENT_OVER;
        }
      }
    }

    // --- particles / floaters / message ---
    for (const pt of state.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt; }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    for (const f of state.floaters) { f.y -= 24 * dt; f.life -= dt; }
    state.floaters = state.floaters.filter((f) => f.life > 0);
    if (state.messageTimer > 0) state.messageTimer -= dt;

    return events;
  }

  function timeOfDay() {
    const len = state.phase === 'day' ? DAY.dayLength : DAY.nightLength;
    return state.phaseTime / len;
  }

  // What should the player do next? One line, always actionable.
  function objective() {
    const p = state.player;
    const camp = state.fires.some((f) => f.kind === 'camp');
    const signal = state.fires.some((f) => f.kind === 'signal');
    if (signal) return '★ Signal fire lit — survive until dawn!';
    if (!camp) {
      if (p.inv.wood >= 5 && p.inv.stone >= 3) return 'Press C — craft your Campfire (2)';
      return `Next: Campfire — wood ${Math.min(p.inv.wood, 5)}/5 · stone ${Math.min(p.inv.stone, 3)}/3`;
    }
    if (!p.hasSpear && p.inv.wood >= 3 && p.inv.stone >= 2) return 'Press C — craft a Spear (3) to fight wolves';
    if (p.inv.meat > 0 && camp) return 'Meat in your pack — cook it at the campfire (E) for +45 food';
    if (p.inv.wood >= 10 && p.inv.stone >= 5 && p.inv.fiber >= 3) return 'Press C — light the Signal Fire (5) to be rescued!';
    if (state.phase === 'night') return `Night ${state.day} — stay near the fire, survive until dawn`;
    return `Day ${state.day}/5 — Signal Fire needs wood ${p.inv.wood}/10 · stone ${p.inv.stone}/5 · fiber ${p.inv.fiber}/3`;
  }

  reset();
  return {
    state, reset, step, craft, eat, cook, sleepThroughNight, canAfford,
    nearestNode, nearestWolf, timeOfDay, say, objective,
  };
}
