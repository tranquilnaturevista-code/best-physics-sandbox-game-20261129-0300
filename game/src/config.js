// Every tuning number and colour in one place. The playfield is a fixed 1280x720
// logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. Topple Yard is a verlet physics sandbox: particles joined by
// distance constraints, colliding with each other and with static segments.
export const FIELD = { width: 1280, height: 720, groundY: 648 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity in px/s^2, applied as acceleration in the verlet integrator. */
export const GRAVITY = 980;

/** How many constraint-relaxation passes each step runs (more = stiffer structures). */
export const SOLVER_ITERATIONS = 4;

/** Physics substeps per fixed step: halves the per-pass displacement, so fast
 * parts cannot tunnel through a segment between two collision checks. */
export const SUBSTEPS = 2;

/** Hard cap on live particles; spawning past it is refused with a toast. */
export const MAX_PARTICLES = 800;

/** A plank constraint snaps when stretched past this multiple of its rest length. */
export const BREAK_STRAIN = 1.9;

export const TOOLS = {
  BALL: 'ball',
  BOX: 'box',
  PLANK: 'plank',
  ROPE: 'rope',
  WHEEL: 'wheel',
  PIN: 'pin',
  GRAB: 'grab',
  ERASER: 'eraser',
};

/** Keys 1-8 pick tools; the rest are actions. */
export const TOOL_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8'];
export const TOOL_ORDER = [
  TOOLS.BALL,
  TOOLS.BOX,
  TOOLS.PLANK,
  TOOLS.ROPE,
  TOOLS.WHEEL,
  TOOLS.PIN,
  TOOLS.GRAB,
  TOOLS.ERASER,
];

export const TOOL_LABELS = {
  [TOOLS.BALL]: 'Ball',
  [TOOLS.BOX]: 'Crate',
  [TOOLS.PLANK]: 'Plank',
  [TOOLS.ROPE]: 'Rope',
  [TOOLS.WHEEL]: 'Wheel',
  [TOOLS.PIN]: 'Pin',
  [TOOLS.GRAB]: 'Grab',
  [TOOLS.ERASER]: 'Eraser',
};

/** How close a plank/rope end must be to an existing particle to weld to it. */
export const WELD_RADIUS = 26;

/** Ball radii the size control cycles through. */
export const BALL_SIZES = [14, 20, 28];
export const BOX_SIZES = [34, 48, 64];

/** Golden stars: knock one loose and it pays 100 points. */
export const STAR_POINTS = 100;

export const PALETTE = {
  skyTop: '#7ec8f7',
  skyBottom: '#dff3ff',
  hillFar: '#a8d8a0',
  hillNear: '#7ec47a',
  ground: '#8a5a33',
  groundTop: '#5da24a',
  wood: '#b07a3e',
  woodDark: '#8a5a26',
  woodLight: '#d9a55e',
  metal: '#7d8aa0',
  metalDark: '#55627a',
  metalLight: '#b9c4d6',
  rubber: '#2e3138',
  rope: '#e8d9a0',
  crate: '#c98f4a',
  crateDark: '#9c6a2e',
  ballRed: '#e5534b',
  ballBlue: '#3f8efc',
  ballGreen: '#3fbf5a',
  ballYellow: '#f2c94c',
  ballPurple: '#9b59d0',
  ballOrange: '#f28c28',
  star: '#ffd94a',
  starGlow: 'rgba(255, 217, 74, 0.45)',
  dust: 'rgba(190, 160, 120, 0.6)',
  panel: 'rgba(20, 28, 40, 0.82)',
  panelBorder: 'rgba(255, 255, 255, 0.18)',
  text: '#f4f7fa',
  muted: '#b9c4d0',
  accent: '#ffd94a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'topple-yard.best';

/** Demo scene buttons in the top bar. */
export const DEMOS = ['tower', 'bridge', 'car', 'domino'];
export const DEMO_LABELS = {
  tower: 'Tower',
  bridge: 'Bridge',
  car: 'Car',
  domino: 'Dominoes',
};
