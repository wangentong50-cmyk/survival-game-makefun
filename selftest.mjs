// Headless logic test: play Emberwood with the shots autopilot in Node.
// Prints day-by-day state; exits 1 on exception or if the player dies
// without the game reporting it.
import { createRandom } from './game/src/random.js';
import { createWorld, EVENT_OVER, EVENT_WIN } from './game/src/world.js';
import { DAY, PLAYER } from './game/src/config.js';

const world = createWorld(createRandom(7));
const s = world.state;

function autopilot(state) {
  const p = state.player;
  const camp = state.fires.find((f) => f.kind === 'camp');
  let wolf = null; let wolfD = 240;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < wolfD) { wolfD = d; wolf = w; }
  }
  if (wolf && wolfD < 200) {
    const d = Math.max(1, wolfD);
    return { x: (wolf.x - p.x) / d, y: (wolf.y - p.y) / d, gather: false, attack: wolfD < PLAYER.attackRange + 40 };
  }
  if (state.phase === 'night' && camp) {
    const d = Math.hypot(camp.x - p.x, camp.y - p.y);
    if (d > 70) return { x: (camp.x - p.x) / d, y: (camp.y - p.y) / d, gather: false, attack: false };
    return { x: 0, y: 0, gather: false, attack: false };
  }
  let node = null; let nodeD = Infinity;
  for (const n of state.nodes) {
    if (n.amount <= 0) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < nodeD) { nodeD = d; node = n; }
  }
  if (!node) return { x: 0, y: 0, gather: false, attack: false };
  const d = Math.hypot(node.x - p.x, node.y - p.y);
  if (d < PLAYER.gatherRange - 6) return { x: 0, y: 0, gather: true, attack: false };
  return { x: (node.x - p.x) / d, y: (node.y - p.y) / d, gather: false, attack: false };
}

const STEP = 1 / 60;
let lastDay = 1;
let craftedCamp = false, craftedSpear = false, craftedSignal = false;
for (let i = 0; i < (DAY.dayLength + DAY.nightLength) * DAY.daysToWin * 60 + 60 * 60; i += 1) {
  const events = world.step(STEP, { x: 0, y: 0, gather: false, attack: false }, autopilot);
  if (s.day !== lastDay) {
    lastDay = s.day;
    console.log(`dawn day ${s.day}: hp=${s.player.health.toFixed(0)} hunger=${s.player.hunger.toFixed(0)} inv=${JSON.stringify(s.player.inv)} kills=${s.kills} gathered=${s.gathered}`);
  }
  // Eat when hungry; cook wolf meat at the campfire when it has some.
  if (s.player.hunger < 40 && s.player.inv.berry > 0) world.eat();
  if (s.player.hunger < 60 && s.player.inv.meat > 0) world.cook();
  if (!craftedCamp && world.canAfford({ cost: { wood: 5, stone: 3 } })) { world.craft('campfire'); craftedCamp = true; console.log('crafted campfire day', s.day); }
  if (craftedCamp && !craftedSpear && world.canAfford({ cost: { wood: 3, stone: 2 } })) { world.craft('spear'); craftedSpear = true; console.log('crafted spear day', s.day); }
  if (craftedCamp && !craftedSignal && s.day >= 2 && world.canAfford({ cost: { wood: 10, stone: 5, fiber: 3 } })) { world.craft('signal'); craftedSignal = true; console.log('crafted SIGNAL day', s.day); }
  if (events & EVENT_WIN) { console.log(`WIN on day ${s.day}: gathered=${s.gathered} kills=${s.kills} crafted=${s.crafted}`); process.exit(0); }
  if (events & EVENT_OVER) { console.log(`GAME OVER day ${s.day} (${s.overReason}): hp=${s.player.health.toFixed(0)} hunger=${s.player.hunger.toFixed(0)} gathered=${s.gathered} kills=${s.kills}`); process.exit(1); }
}
console.log('TIMEOUT: still playing day', s.day, 'won=', s.won, 'over=', s.over);
process.exit(1);
