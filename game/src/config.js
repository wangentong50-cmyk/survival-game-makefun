// Emberwood — a top-down survival game. Tunables in one place.
export const STEP = 1 / 60;
export const WORLD = { width: 1600, height: 1200 };
export const VIEW = { width: 1280, height: 720 };

export const PLAYER = {
  radius: 16,
  speed: 170,
  maxHealth: 100,
  maxHunger: 100,
  gatherRange: 64,
  gatherTime: 0.9, // seconds of work per gather hit
  attackRange: 58,
  attackDamage: 12,
  attackCooldown: 0.45,
};

export const DAY = {
  dayLength: 75, // seconds of daylight
  nightLength: 45, // seconds of night
  daysToWin: 5,
  hungerPerSecond: 0.55, // drains ~100 over 3 minutes of play
  hungerNightExtra: 0.35,
  starveDamagePerSecond: 4,
  healNearFirePerSecond: 3,
};

export const WOLF = {
  radius: 15,
  speed: 118,
  damage: 12,
  attackCooldown: 0.9,
  maxHealth: 30,
  spawnPerNight: 3, // +1 each later night
  fireKeepAway: 150, // wolves will not enter this radius of a lit campfire
};

export const ALPHA = {
  radius: 19,
  speed: 132,
  damage: 16,
  maxHealth: 60,
};

export const GATHER = {
  treeWood: 3,
  rockStone: 2,
  bushBerries: 3,
  grassFiber: 2,
};

export const RECIPES = {
  torch: { name: 'Torch', cost: { wood: 2, fiber: 1 }, desc: 'Light that follows you at night' },
  campfire: { name: 'Campfire', cost: { wood: 5, stone: 3 }, desc: 'Warmth, healing, keeps wolves back' },
  spear: { name: 'Spear', cost: { wood: 3, stone: 2 }, desc: '+14 damage, longer reach' },
  shelter: { name: 'Shelter', cost: { wood: 8, fiber: 4 }, desc: 'Sleep safe: skip the night' },
  signal: { name: 'Signal Fire', cost: { wood: 10, stone: 5, fiber: 3 }, desc: 'Needs a campfire. Light it to be rescued — WIN' },
  trap: { name: 'Snare Trap', cost: { wood: 4, fiber: 2 }, desc: 'Snares the next wolf that steps in (max 3 set)' },
  remedy: { name: 'Herbal Remedy', cost: { berry: 3, fiber: 1 }, desc: 'Brewed herbs — restores 30 health at once' },
};

export const EAT_BERRY_HUNGER = 30;
export const COOK_MEAT_HUNGER = 45; // a wolf's meat, cooked over the campfire
export const BEST_KEY = 'emberwood-best-days';
