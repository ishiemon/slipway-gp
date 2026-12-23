// Core tuning constants, palette, kart roster, and item drop table for Slipway GP.

export const STEP = 1 / 60;
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const LAPS = 3;
export const KART_COUNT = 8;
export const SECTORS = 8;
export const SAMPLE_COUNT = 320;
export const BEST_KEY = 'slipway_gp_best_v1';

// Kart movement & collision
export const KART_RADIUS = 17;
export const TOP_SPEED = 460;
export const ACCEL = 360;
export const BRAKE = 300;
export const REVERSE_MAX = 150;
export const FRICTION = 140;
export const GRAVEL_CAP = 295;
export const TURN_RATE = 2.45;
export const WALL_RESTITUTION = 0.25;

// Start countdown & launch boost
export const COUNTDOWN_STAGE = 0.8;
export const COUNTDOWN_TOTAL = 2.4;
export const LAUNCH_WIN_START = 2.05;
export const LAUNCH_BONUS = 92; // +20% of 460
export const LAUNCH_DUR = 0.6;
export const OVER_REV_LIMIT = 0.9;
export const STALL_DUR = 0.35;

// Drift & 2-stage mini-turbo
export const DRIFT_MIN_SPEED = 240;
export const DRIFT_MIN_STEER = 0.15;
export const HOP_DURATION = 0.12;
export const DRIFT_INSIDE_MULT = 1.55;
export const DRIFT_NEUTRAL_MULT = 1.35;
export const DRIFT_COUNTER_MULT = 1.2;
export const DRIFT_T1_TIME = 0.75;
export const DRIFT_T1_BONUS = 105;
export const DRIFT_T1_DUR = 0.65;
export const DRIFT_T2_TIME = 1.65;
export const DRIFT_T2_BONUS = 160;
export const DRIFT_T2_DUR = 1.15;
export const TETHER_CHARGE_MULT = 1.8;

// Apex Whip-Pylons
export const PYLON_RADIUS = 145;
export const PYLON_RELEASE_RADIUS = 170;
export const PYLON_ARC_RADIUS = 85;
export const PYLON_PULL_K = 4.2;
export const PYLON_RING_BOOST = 0.25;
export const PYLON_MAX_RINGS = 3;
export const PYLON_DECAY_TIME = 12.0;
export const PYLON_PASS_RADIUS = 155;
export const PYLON_PASS_COOLDOWN = 3.5;

// Slipstream draft
export const DRAFT_DIST = 160;
export const DRAFT_BONUS_MULT = 0.04;

// Items
export const PAD_RADIUS = 26;
export const PAD_RESPAWN = 4.0;
export const NITRO_BONUS = 185;
export const NITRO_DUR = 1.35;
export const DISC_SPEED = 760;
export const DISC_RADIUS = 11;
export const DISC_MAX_BOUNCES = 2;
export const DISC_TTL = 5.5;
export const DISC_WARN_DIST = 180;
export const DISC_WARN_TIME = 0.6;
export const MINE_RADIUS = 22;
export const MINE_TTL = 18.0;
export const MINE_MAX_ACTIVE = 12;
export const MINE_ARM_TIME = 0.25;
export const AEGIS_DUR = 4.5;
export const AEGIS_COUNTER_BONUS = 90;
export const AEGIS_COUNTER_DUR = 0.45;

// Single-spin hit contract
export const SPIN_DUR = 0.65;
export const INVULN_DUR = 1.25;
export const SPIN_SPEED = 140;

// Screens
export const SCREEN_TITLE = 0;
export const SCREEN_COUNTDOWN = 1;
export const SCREEN_RACING = 2;
export const SCREEN_PAUSED = 3;
export const SCREEN_FINISH = 4;

// Items IDs & metadata
export const ITEM_NITRO = 'nitro';
export const ITEM_DISC = 'disc';
export const ITEM_MINE = 'mine';
export const ITEM_AEGIS = 'aegis';
export const ITEM_LIST = [ITEM_NITRO, ITEM_DISC, ITEM_MINE, ITEM_AEGIS];
export const ITEM_META = {
  nitro: { name: 'NITRO SURGE', short: 'NITRO', color: '#ff9224', rim: '#ffe082' },
  disc: { name: 'RICOCHET DISC', short: 'DISC', color: '#ef3340', rim: '#ffb3b8' },
  mine: { name: 'BARNACLE MINE', short: 'MINE', color: '#8ee024', rim: '#d9ff99' },
  aegis: { name: 'AEGIS BUBBLE', short: 'AEGIS', color: '#26e6ff', rim: '#c4fbff' },
};

// Position-weighted deterministic drop table (exact percentages from DEBATE.md)
// Order: [nitro, disc, mine, aegis]
export function weightsForRank(rank) {
  if (rank <= 1) return [0, 0, 50, 50];
  if (rank <= 3) return [20, 35, 25, 20];
  if (rank <= 5) return [40, 35, 10, 15];
  return [60, 30, 0, 10];
}

// Coastal harbor color palette (flat-shaded crisp surfaces for high contrast + compact PNG)
export const PALETTE = {
  waterDeep: '#0f3b63',
  waterMid: '#175080',
  waterWave: '#2972a6',
  foam: '#8dd4f2',
  foamSoft: '#4994c2',
  land: '#d9ceb8',
  landEdge: '#b8aa90',
  seawallTop: '#dfd4be',
  seawallSide: '#8c7e6a',
  seawallDark: '#695d4c',
  asphalt: '#39414d',
  asphaltAlt: '#434c5a',
  asphaltLine: '#e8e2d3',
  gravel: '#c7b287',
  gravelDot: '#ad9669',
  woodDeck: '#a96e3d',
  woodPlank: '#855229',
  woodRail: '#e4c39c',
  kerbRed: '#d93829',
  kerbCream: '#f5ecd9',
  brass: '#e2a935',
  brassDark: '#9e6e18',
  brassLight: '#ffd978',
  cyan: '#26f0ff',
  cyanGlow: 'rgba(38, 240, 255, 0.35)',
  orangeSpark: '#ff9d24',
  shadow: 'rgba(10, 22, 36, 0.38)',
  uiBg: 'rgba(10, 24, 42, 0.80)',
  uiBorder: 'rgba(170, 215, 245, 0.35)',
  uiText: '#f4f8fc',
  uiMuted: '#a6c1d9',
  gold: '#ffd147',
  danger: '#ff4757',
};

// 8 distinct colorblind-safe kart liveries (id 0 is player)
export const KARTS = [
  { id: 0, name: 'YOU', full: 'Vance (You)', body: '#f7b71d', side: '#00a896', helmet: '#ffffff', visor: '#0b2540', stripe: '#0d2638', baseSpeed: 1.0, driftSkill: 1.0, shortcutBias: 0.9, aggression: 0.7 },
  { id: 1, name: 'CRIMSON', full: 'K. Mercer', body: '#e03a3e', side: '#4f1215', helmet: '#ffd6d6', visor: '#222831', stripe: '#ffffff', baseSpeed: 0.992, driftSkill: 0.92, shortcutBias: 0.8, aggression: 0.85 },
  { id: 2, name: 'COBALT', full: 'T. Sato', body: '#2c74e8', side: '#112f66', helmet: '#cfe2ff', visor: '#132030', stripe: '#ffdd57', baseSpeed: 0.985, driftSkill: 0.88, shortcutBias: 0.75, aggression: 0.65 },
  { id: 3, name: 'TANGER', full: 'R. Delgado', body: '#f2741f', side: '#592507', helmet: '#ffe5cc', visor: '#1a202c', stripe: '#fff3e0', baseSpeed: 0.976, driftSkill: 0.82, shortcutBias: 0.65, aggression: 0.72 },
  { id: 4, name: 'EMERALD', full: 'M. Lind', body: '#20a862', side: '#0b4227', helmet: '#d3f9e5', visor: '#0d2318', stripe: '#f4f7f5', baseSpeed: 0.966, driftSkill: 0.78, shortcutBias: 0.4, aggression: 0.5 },
  { id: 5, name: 'VIOLET', full: 'N. Kova', body: '#8c4ee0', side: '#32145e', helmet: '#e8d8ff', visor: '#1f1033', stripe: '#ffdc73', baseSpeed: 0.956, driftSkill: 0.72, shortcutBias: 0.35, aggression: 0.55 },
  { id: 6, name: 'PEARL', full: 'H. Brooks', body: '#e8eff7', side: '#4a5a6e', helmet: '#2a3645', visor: '#44d7f5', stripe: '#ff5252', baseSpeed: 0.946, driftSkill: 0.68, shortcutBias: 0.25, aggression: 0.4 },
  { id: 7, name: 'MAGENTA', full: 'S. Park', body: '#d9389a', side: '#52113a', helmet: '#ffd6ef', visor: '#260b1c', stripe: '#70f8ff', baseSpeed: 0.935, driftSkill: 0.64, shortcutBias: 0.2, aggression: 0.45 },
];
