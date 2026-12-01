// Screenshot scenes behind ?shot=day|night|craft|win. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (walk to the nearest resource and gather it, stand
// by the campfire at night and swing at wolves), so the frame is what a
// short game really looks like and the same seed always gives the same frame.
import { DAY, PLAYER, STEP } from './config.js';
import { EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_CRAFT, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const SAMPLE = STEP;

function autopilot(state) {
  const p = state.player;
  const camp = state.fires.find((f) => f.kind === 'camp');
  // Fight a wolf that gets close.
  let wolf = null; let wolfD = 240;
  for (const w of state.wolves) {
    const d = Math.hypot(w.x - p.x, w.y - p.y);
    if (d < wolfD) { wolfD = d; wolf = w; }
  }
  if (wolf && wolfD < 200) {
    const d = Math.max(1, wolfD);
    const inRange = wolfD < PLAYER.attackRange + (p.hasSpear ? 26 : 0) + 15;
    return { x: (wolf.x - p.x) / d, y: (wolf.y - p.y) / d, gather: false, attack: inRange };
  }
  // At night, hold by the campfire.
  if (state.phase === 'night' && camp) {
    const d = Math.hypot(camp.x - p.x, camp.y - p.y);
    if (d > 70) return { x: (camp.x - p.x) / d, y: (camp.y - p.y) / d, gather: false, attack: false };
    return { x: 0, y: 0, gather: false, attack: false };
  }
  // Gather: prefer what the campfire still needs, then anything.
  const needWood = !camp && p.inv.wood < 6;
  const needStone = !camp && p.inv.stone < 4;
  let node = null; let nodeD = Infinity;
  for (const n of state.nodes) {
    if (n.amount <= 0) continue;
    if (needWood && n.kind !== 'tree' && n.kind !== 'rock') continue;
    if (needStone && n.kind === 'bush') continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    const want = (needWood && n.kind === 'tree') || (needStone && n.kind === 'rock') ? d * 0.5 : d;
    if (want < nodeD) { nodeD = want; node = n; }
  }
  if (!node) return { x: 0, y: 0, gather: false, attack: false };
  const d = Math.hypot(node.x - p.x, node.y - p.y);
  if (d < PLAYER.gatherRange - 6) return { x: 0, y: 0, gather: true, attack: false };
  return { x: (node.x - p.x) / d, y: (node.y - p.y) / d, gather: false, attack: false };
}

function simulate(world, seconds, pilot) {
  for (let i = 0; i < seconds / SAMPLE; i += 1) {
    const events = world.step(SAMPLE, { x: 0, y: 0, gather: false, attack: false }, pilot ? autopilot : null);
    // The staged player eats when hungry, like a real player would — and
    // cooks wolf meat at the campfire when it has some.
    const s = world.state;
    if (s.player.hunger < 50 && s.player.inv.berry > 0) world.eat();
    if (s.player.hunger < 60 && s.player.inv.meat > 0) world.cook();
    if (events & (EVENT_OVER | EVENT_WIN)) break;
  }
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  world.reset();
  const state = world.state;
  if (name === 'cook') {
    simulate(world, 55, true);
    world.craft('campfire');
    world.craft('spear');
    // Into the night: the autopilot fights the wolves and earns meat.
    simulate(world, DAY.dayLength - 55 + 20, true);
    // Stand by the fire and cook the night's meat.
    const camp = state.fires.find((f) => f.kind === 'camp');
    if (camp) { state.player.x = camp.x + 60; state.player.y = camp.y + 40; }
    if (state.player.inv.meat <= 0) state.player.inv.meat = 1; // staged fallback: the shot must show the cook
    state.player.hunger = 55;
    const cooked = world.cook();
    state.message = cooked ? 'Cooked meat over the fire — +45 food. Hunt, cook, survive.' : 'Meat in your pack — cook it at the campfire (E).';
    state.messageTimer = 99;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'alpha') {
    simulate(world, 55, true);
    world.craft('campfire');
    world.craft('spear');
    // Fast-forward to night 3, when the alpha leads the hunt.
    simulate(world, DAY.dayLength - 55 + DAY.nightLength + DAY.dayLength + DAY.nightLength + DAY.dayLength + 20, true);
    state.message = 'Night 3 — an ALPHA wolf leads the hunt…';
    state.messageTimer = 99;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'dusk') {
    simulate(world, 68, true);
    state.message = 'Dusk — the light goes gold. Get to the fire before dark.';
    state.messageTimer = 99;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'day') {
    simulate(world, 42, true);
    state.message = 'Day 1 — gather wood, stone, berries and fiber!';
    state.messageTimer = 99;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'craft') {
    simulate(world, 30, true);
    state.message = 'Press C to craft — a campfire keeps the wolves back.';
    state.messageTimer = 99;
    return { screen: SCREEN_CRAFT };
  }
  if (name === 'night') {
    simulate(world, 55, true);
    world.craft('campfire');
    // Into the night: wolves come, the fire holds them at the edge of light.
    simulate(world, DAY.dayLength - 55 + 14, true);
    state.message = 'Night 1 — wolves circle the firelight…';
    state.messageTimer = 99;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'win') {
    simulate(world, 55, true);
    world.craft('campfire');
    world.craft('spear');
    // Fast-forward to the dawn of day 5 with the signal fire lit: step once
    // across the night boundary, the same path a real game takes to win.
    state.day = DAY.daysToWin;
    state.phase = 'night';
    state.phaseTime = DAY.nightLength - 0.01;
    state.fires.push({ x: state.fires[0]?.x ?? state.player.x + 44, y: (state.fires[0]?.y ?? state.player.y + 30) - 6, kind: 'signal', lit: true });
    state.player.inv.wood = 12; state.player.inv.stone = 6; state.player.inv.berry = 4;
    world.step(0.05, { x: 0, y: 0, gather: false, attack: false }, null);
    return { screen: state.won ? SCREEN_WIN : SCREEN_PLAY };
  }
  // default: title scene
  simulate(world, 5, false);
  return { screen: SCREEN_TITLE };
}
