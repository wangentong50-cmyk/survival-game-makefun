// Emberwood boot and main loop: input is read every frame, the world
// advances in fixed 1/60 s steps, and the renderer paints what is there.
// Screens: title, play, craft, paused, win, game over.
// ?seed=N fixes the forest. ?shot=day|night|craft|win (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_CRAFT, EVENT_DAY, EVENT_EAT, EVENT_GATHER, EVENT_HURT, EVENT_NIGHT, EVENT_OVER, EVENT_TRAP, EVENT_WIN, EVENT_WOLF_DOWN } from './world.js';
import { ACTION_CONFIRM, ACTION_CRAFT, ACTION_EAT, ACTION_PAUSE, ACTION_RESTART, ACTION_SLEEP, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_CRAFT, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const RECIPE_IDS = ['torch', 'campfire', 'spear', 'shelter', 'signal', 'trap', 'remedy'];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; } catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* storage off */ }
}

function runShot(name) {
  document.title = `shot:${name}`;
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    world.state.timeOfDayFrac = world.timeOfDay();
    world.state.objectiveText = world.objective();
    renderer.draw(world.state, scene.screen, 0);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audioUnlock = () => audio.unlock();
  window.addEventListener('keydown', audioUnlock, { once: true });
  canvas.addEventListener('mousedown', audioUnlock, { once: true });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce() {
    const s = world.state;
    status.textContent = screen === SCREEN_TITLE
      ? 'Emberwood survival game. Press Enter to begin.'
      : `Day ${s.day}, ${s.phase}. Health ${Math.ceil(s.player.health)}, hunger ${Math.ceil(s.player.hunger)}.`;
  }

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const held = input.poll();
    if (input.consume(ACTION_PAUSE) && (screen === SCREEN_PLAY || screen === SCREEN_CRAFT)) {
      screen = screen === SCREEN_PAUSED ? SCREEN_PLAY : SCREEN_PAUSED;
    }
    if (screen === SCREEN_TITLE) {
      if (input.consume(ACTION_CONFIRM) || held.attack) {
        screen = SCREEN_PLAY;
        world.state.message = 'Gather wood, stone, berries and fiber — survive 5 days!';
        world.state.messageTimer = 6;
      }
      world.state.timeOfDayFrac = world.timeOfDay();
      renderer.draw(world.state, screen, best);
      announce();
      requestAnimationFrame(frame);
      return;
    }
    if (screen === SCREEN_WIN || screen === SCREEN_OVER) {
      if (input.consume(ACTION_RESTART)) {
        world.reset();
        screen = SCREEN_TITLE;
      }
      world.state.timeOfDayFrac = world.timeOfDay();
      renderer.draw(world.state, screen, best);
      requestAnimationFrame(frame);
      return;
    }
    if (screen === SCREEN_PAUSED) {
      world.state.timeOfDayFrac = world.timeOfDay();
      renderer.draw(world.state, screen, best);
      requestAnimationFrame(frame);
      return;
    }
    // play or craft screens: advance the world
    if (screen === SCREEN_CRAFT) {
      for (let i = 0; i < RECIPE_IDS.length; i += 1) {
        if (input.consume(`craft${i + 1}`)) {
          if (world.craft(RECIPE_IDS[i])) audio.craft();
        }
      }
      if (input.consume(ACTION_CRAFT)) screen = SCREEN_PLAY;
    } else {
      if (input.consume(ACTION_CRAFT)) screen = SCREEN_CRAFT;
      // E by the campfire cooks wolf meat (+45 food); anywhere else it eats a berry.
      if (input.consume(ACTION_EAT)) { if (world.cook()) audio.eat(); else if (world.eat()) audio.eat(); }
      if (input.consume(ACTION_SLEEP) && world.sleepThroughNight()) audio.craft();
    }
    accumulator += dt;
    let guard = 0;
    while (accumulator >= STEP && guard < 40) {
      accumulator -= STEP;
      guard += 1;
      const events = world.step(STEP, held, null);
      if (events & EVENT_GATHER) audio.gather();
      if (events & EVENT_CRAFT) audio.craft();
      if (events & EVENT_HURT) audio.hurt();
      if (events & EVENT_WOLF_DOWN) audio.wolfDown();
      if (events & EVENT_TRAP) audio.trap();
      if (events & EVENT_NIGHT) audio.howl();
      if (events & EVENT_DAY && world.state.weather === 'rain') audio.thunder();
      if (events & EVENT_WIN) {
        screen = SCREEN_WIN;
        audio.win();
        best = Math.max(best, world.state.day);
        saveBest(best);
      }
      if (events & EVENT_OVER) {
        screen = SCREEN_OVER;
        audio.over();
        best = Math.max(best, world.state.day - 1);
        saveBest(best);
      }
    }
    world.state.timeOfDayFrac = world.timeOfDay();
    world.state.objectiveText = world.objective();
    renderer.draw(world.state, screen, best);
    announce();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
