// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game has one screen — the yard — with a
// DOM toolbar and top bar over the canvas.
//
// ?seed=N fixes the random colours and jitter. ?shot=cover|motion|collapse|build
// (with &seed=N) stages that scene instead of running the loop, paints it twice
// and sets window.__shotReady for a screenshot.
import { BEST_KEY, DEMO_LABELS, DEMOS, FIELD, MAX_PARTICLES, STEP, STAR_POINTS, TOOL_ORDER, TOOLS } from './config.js';
import { createRandom } from './random.js';
import { createEngine } from './engine.js';
import { createBuilders } from './build.js';
import { createScenes } from './scenes.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
/** Points for knocking a star down. */

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const random = createRandom(seed);
const engine = createEngine(random);
const build = createBuilders(engine, random);
const scenes = createScenes(engine, build);
const renderer = createRenderer(canvas);
const sound = createSound();
const world = { engine, build, scenes };

const $ = (id) => document.getElementById(id);
const statScore = $('stat-score');
const statStars = $('stat-stars');
const statParts = $('stat-parts');
const statBest = $('stat-best');
const toastEl = $('toast');
const helpEl = $('help');

let tool = TOOLS.BALL;
let sizeIndex = 1;
let score = 0;
let stars = 0;
let best = readBest();
let paused = false;
let demoIndex = 0;
let time = 0;
let toastTimer = 0;

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function announce(message) {
  status.textContent = message;
}

function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('show');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), 2200);
}

function refreshStats() {
  statScore.textContent = String(score);
  statStars.textContent = String(stars);
  statParts.textContent = String(engine.bodyCount);
  statBest.textContent = String(best);
}

function setTool(next) {
  tool = next;
  for (const b of document.querySelectorAll('#toolbar .tool')) {
    b.classList.toggle('active', b.dataset.tool === next);
  }
  announce(`Tool: ${next}.`);
}

function setSize(next) {
  sizeIndex = next;
  for (const b of document.querySelectorAll('#toolbar .sizes button')) {
    b.classList.toggle('active', Number(b.dataset.size) === next);
  }
}

/** Spawn the current tool's part, unless the yard is full. */
function spawnAt(current, x, y) {
  if (engine.particleCount >= MAX_PARTICLES - 12) {
    toast('The yard is full — erase something first.');
    return;
  }
  let made = null;
  if (current === TOOLS.BALL) made = build.spawnBall(x, y, sizeIndex);
  else if (current === TOOLS.BOX) made = build.spawnCrate(x, y, sizeIndex);
  else if (current === TOOLS.WHEEL) made = build.spawnWheel(x, y, 26 + sizeIndex * 8);
  else return;
  if (made) {
    sound.pop();
    refreshStats();
  }
}

function endLine(current, x1, y1, x2, y2) {
  if (engine.particleCount >= MAX_PARTICLES - 12) {
    toast('The yard is full — erase something first.');
    return;
  }
  let made = null;
  if (current === TOOLS.PLANK) made = build.spawnPlank(x1, y1, x2, y2);
  else if (current === TOOLS.ROPE) made = build.spawnRope(x1, y1, x2, y2);
  if (made) {
    sound.pop();
    refreshStats();
  } else {
    toast('Too short — drag a longer line.');
  }
}

function grabStart(x, y) {
  const p = engine.findParticleNear(x, y, 46);
  if (p) engine.setGrab({ particle: p, x, y });
}

function grabMove(x, y) {
  const g = engine.grab;
  if (g) {
    g.x = x;
    g.y = y;
  }
}

function grabEnd() {
  engine.setGrab(null);
}

/** Pin (or unpin) the nearest particle: a nailed point for hanging builds. */
function pinAt(x, y) {
  const p = engine.findParticleNear(x, y, 40);
  if (!p) return;
  if (!p.pinned) {
    p.savedInvMass = p.invMass;
    p.pinned = true;
    p.invMass = 0;
    toast('Pinned — it will not move.');
  } else {
    p.pinned = false;
    p.invMass = p.savedInvMass ?? 1;
    toast('Unpinned.');
  }
  sound.click();
}

/** Erase the body under the pointer (a whole car goes at once). */
function eraseAt(x, y) {
  const p = engine.findParticleNear(x, y, 44);
  if (!p) return;
  const body = engine.bodies.find((b) => b.id === p.bodyId);
  if (!body) return;
  if (body.kind === 'car') {
    engine.removeBody(body.wheelL);
    engine.removeBody(body.wheelR);
    engine.removeBody(body.chassis);
    engine.removeBody(body);
  } else if (body.carId) {
    const car = engine.bodies.find((b) => b.id === body.carId);
    if (car) {
      engine.removeBody(car.wheelL);
      engine.removeBody(car.wheelR);
      engine.removeBody(car.chassis);
      engine.removeBody(car);
    } else {
      engine.removeBody(body);
    }
  } else {
    engine.removeBody(body);
  }
  sound.click();
  refreshStats();
}

function blastAtPointer() {
  const p = input.getLastPointer();
  engine.blast(p.x, p.y, 950, 280);
  sound.boom();
  toast('Boom!');
}

function cycleDemo() {
  const name = DEMOS[demoIndex % DEMOS.length];
  demoIndex += 1;
  scenes[name]();
  refreshStats();
  announce(`${DEMO_LABELS[name]} scene.`);
  toast(`${DEMO_LABELS[name]} scene — knock it down!`);
}

function runDemo(name) {
  scenes[name]();
  refreshStats();
  announce(`${DEMO_LABELS[name]} scene.`);
  toast(`${DEMO_LABELS[name]} scene — knock it down!`);
}

function togglePause() {
  paused = !paused;
  $('btn-pause').textContent = paused ? 'Resume' : 'Pause';
  announce(paused ? 'Paused.' : 'Playing.');
}

function toggleGravity() {
  engine.setGravity(!engine.gravityOn);
  $('btn-gravity').textContent = engine.gravityOn ? 'Gravity: On' : 'Gravity: Off';
  announce(engine.gravityOn ? 'Gravity on.' : 'Gravity off — build in zero-g, then drop it.');
  if (!engine.gravityOn) toast('Zero gravity — build, then press G to drop it!');
}

function toggleMute() {
  const muted = sound.toggleMute();
  $('btn-sound').textContent = muted ? 'Sound: Off' : 'Sound: On';
}

function toggleHelp() {
  helpEl.classList.toggle('open');
}

function handleActions() {
  for (const action of input.takeActions()) {
    if (action === 'pause') togglePause();
    else if (action === 'gravity') toggleGravity();
    else if (action === 'blast') blastAtPointer();
    else if (action === 'wind') {
      engine.setWind(2.5, 340);
      toast('Wind gust!');
    } else if (action === 'quake') {
      engine.quake();
      sound.boom();
      toast('Earthquake!');
    } else if (action === 'clear') {
      engine.clearDynamic();
      refreshStats();
      toast('Yard cleared.');
    } else if (action === 'reset') {
      scenes.starter();
      refreshStats();
      toast('Starter yard rebuilt.');
    } else if (action === 'demo') cycleDemo();
    else if (action === 'help') toggleHelp();
    else if (action === 'mute') toggleMute();
  }
}

function handleEvents(events) {
  if (events.stars > 0) {
    stars += events.stars;
    score += events.stars * STAR_POINTS;
    if (score > best) {
      best = score;
      saveBest(best);
    }
    sound.ding();
    announce(`Star! ${STAR_POINTS} points. Score ${score}.`);
    toast(`Star! +${events.stars * STAR_POINTS} points`);
    refreshStats();
  }
  if (events.breaks > 0) sound.snap();
  for (const hit of events.impacts) sound.thud(hit.strength);
}

// Wire the DOM: toolbar tools, size buttons, top-bar actions, demo buttons.
for (const b of document.querySelectorAll('#toolbar .tool')) {
  b.addEventListener('click', () => setTool(b.dataset.tool));
}
for (const b of document.querySelectorAll('#toolbar .sizes button')) {
  b.addEventListener('click', () => setSize(Number(b.dataset.size)));
}
$('btn-pause').addEventListener('click', togglePause);
$('btn-gravity').addEventListener('click', toggleGravity);
$('btn-wind').addEventListener('click', () => {
  engine.setWind(2.5, 340);
  toast('Wind gust!');
});
$('btn-quake').addEventListener('click', () => {
  engine.quake();
  sound.boom();
  toast('Earthquake!');
});
$('btn-blast').addEventListener('click', blastAtPointer);
$('btn-clear').addEventListener('click', () => {
  engine.clearDynamic();
  refreshStats();
  toast('Yard cleared.');
});
$('btn-sound').addEventListener('click', toggleMute);
$('btn-help').addEventListener('click', toggleHelp);
$('btn-help-close').addEventListener('click', toggleHelp);
for (const b of document.querySelectorAll('#demos button')) {
  b.addEventListener('click', () => runDemo(b.dataset.demo));
}

const input = createInput(canvas, (x, y) => renderer.toWorld(x, y), {
  tool: () => tool,
  setTool,
  spawn: spawnAt,
  endLine,
  grabStart,
  grabMove,
  grabEnd,
  erase: eraseAt,
  pin: pinAt,
});

function runShot(name) {
  stageShot(name, world);
  refreshStats();
  let painted = 0;
  function paint() {
    renderer.draw({ engine, time, paused: false, linePreview: null });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  scenes.starter();
  setTool(TOOLS.BALL);
  setSize(1);
  refreshStats();
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (!paused) {
      while (accumulator >= STEP) {
        const events = engine.step(STEP);
        handleEvents(events);
        time += STEP;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw({ engine, time, paused, linePreview: input.getLinePreview() });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && !paused) togglePause();
  });

  announce('Topple Yard. Pick a tool and click to build. Knock the gold stars down for points.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
