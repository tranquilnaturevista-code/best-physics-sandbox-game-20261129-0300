// Shape builders: turn a tool action into particles and constraints in the
// engine. Plank and rope ends weld to a nearby particle when one is close, so
// a player can actually build structures that hold together — a beam nailed
// between two crates, a rope tied between a plank and a wheel.
import { BALL_SIZES, BOX_SIZES, PALETTE, TOOLS, WELD_RADIUS } from './config.js';
import { pick } from './random.js';

const BALL_COLORS = [
  PALETTE.ballRed, PALETTE.ballBlue, PALETTE.ballGreen,
  PALETTE.ballYellow, PALETTE.ballPurple, PALETTE.ballOrange,
];

/** A point mass: mass grows with the square of the radius. */
function massForRadius(r) {
  return (r * r) / 400;
}

export function createBuilders(engine, random) {
  function spawnBall(x, y, sizeIndex) {
    const r = BALL_SIZES[sizeIndex ?? 1];
    const color = pick(random, BALL_COLORS);
    const p = engine.addParticle(x, y, r, massForRadius(r), 'ball', color);
    const body = engine.addBody('ball', [p], [], { color, radius: r });
    return body;
  }

  function spawnCrate(x, y, sizeIndex) {
    const s = BOX_SIZES[sizeIndex ?? 1];
    const h = s / 2;
    const mass = (s * s) / 1600;
    const corners = [
      engine.addParticle(x - h, y - h, 3, mass, 'box', PALETTE.crate),
      engine.addParticle(x + h, y - h, 3, mass, 'box', PALETTE.crate),
      engine.addParticle(x + h, y + h, 3, mass, 'box', PALETTE.crate),
      engine.addParticle(x - h, y + h, 3, mass, 'box', PALETTE.crate),
    ];
    const links = [];
    const edge = (a, b, stiff) => links.push(engine.addConstraint(a, b, 'stick', stiff, false, PALETTE.crateDark, 5));
    edge(corners[0], corners[1], 1);
    edge(corners[1], corners[2], 1);
    edge(corners[2], corners[3], 1);
    edge(corners[3], corners[0], 1);
    // Diagonals at half stiffness: a quadrilateral with both diagonals is
    // over-constrained by one, and two full-stiffness diagonals fight each
    // other and inject jitter into a stack.
    edge(corners[0], corners[2], 0.5);
    edge(corners[1], corners[3], 0.5);
    return engine.addBody('box', corners, links, { color: PALETTE.crate, size: s });
  }

  function spawnDomino(x, y) {
    const w = 12;
    const h = 34;
    const mass = 0.9;
    const corners = [
      engine.addParticle(x - w, y - h, 5, mass, 'box', '#e8e0d0'),
      engine.addParticle(x + w, y - h, 5, mass, 'box', '#e8e0d0'),
      engine.addParticle(x + w, y + h, 5, mass, 'box', '#e8e0d0'),
      engine.addParticle(x - w, y + h, 5, mass, 'box', '#e8e0d0'),
    ];
    const links = [];
    const edge = (a, b) => links.push(engine.addConstraint(a, b, 'stick', 1, false, '#b9b0a0', 4));
    edge(corners[0], corners[1]);
    edge(corners[1], corners[2]);
    edge(corners[2], corners[3]);
    edge(corners[3], corners[0]);
    edge(corners[0], corners[2]);
    edge(corners[1], corners[3]);
    return engine.addBody('box', corners, links, { color: '#efe8d8', size: 0, domino: true });
  }

  /** A wheel: hub plus a ring of rim particles, spokes and a rim. Rolls. */
  function spawnWheel(x, y, radius) {
    const r = radius ?? 26;
    const hub = engine.addParticle(x, y, 8, 2.2, 'wheel', PALETTE.rubber);
    const rim = [];
    const links = [];
    const count = 8;
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2;
      rim.push(engine.addParticle(x + Math.cos(a) * r, y + Math.sin(a) * r, 7, 0.7, 'wheel', PALETTE.rubber));
    }
    for (let i = 0; i < count; i += 1) {
      links.push(engine.addConstraint(hub, rim[i], 'stick', 1, false, PALETTE.metalDark, 3));
      links.push(engine.addConstraint(rim[i], rim[(i + 1) % count], 'stick', 1, false, PALETTE.rubber, 6));
    }
    return engine.addBody('wheel', [hub, ...rim], links, { color: PALETTE.rubber, radius: r, hub });
  }

  /** A plank between two points. Each end welds to a nearby particle when close. */
  function spawnPlank(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 24) return null;
    const a = engine.findParticleNear(x1, y1, WELD_RADIUS)
      ?? engine.addParticle(x1, y1, 6, 1.2, 'plank', PALETTE.wood);
    const b = engine.findParticleNear(x2, y2, WELD_RADIUS)
      ?? engine.addParticle(x2, y2, 6, 1.2, 'plank', PALETTE.wood);
    if (a === b) return null;
    const link = engine.addConstraint(a, b, 'stick', 0.98, true, PALETTE.wood, 10);
    const parts = [];
    if (a.bodyId === 0) parts.push(a);
    if (b.bodyId === 0) parts.push(b);
    // A plank welded at both ends belongs to no new body; a free plank is its own body.
    if (parts.length === 0) return { welded: true, link };
    const body = engine.addBody('plank', parts, parts.length === 2 ? [link] : [], {
      color: PALETTE.wood, x1, y1, x2, y2, link,
    });
    if (parts.length === 1) {
      // One end welded to an existing body: keep the link on the plank's body too.
      body.constraints.push(link);
      link.bodyId = body.id;
    }
    return body;
  }

  /** A rope chain between two points, sagging a little. Welds at both ends. */
  function spawnRope(x1, y1, x2, y2) {
    const len = Math.hypot(x2 - x1, y2 - y1);
    if (len < 30) return null;
    const count = Math.max(3, Math.min(14, Math.round(len / 26)));
    const a = engine.findParticleNear(x1, y1, WELD_RADIUS)
      ?? engine.addParticle(x1, y1, 4, 0.6, 'rope', PALETTE.rope);
    const b = engine.findParticleNear(x2, y2, WELD_RADIUS)
      ?? engine.addParticle(x2, y2, 4, 0.6, 'rope', PALETTE.rope);
    if (a === b) return null;
    const parts = [a];
    const links = [];
    let prev = a;
    for (let i = 1; i < count; i += 1) {
      const t = i / count;
      // A little sag so the rope hangs instead of lying dead straight.
      const sag = Math.sin(t * Math.PI) * Math.min(26, len * 0.12);
      const p = engine.addParticle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + sag, 4, 0.5, 'rope', PALETTE.rope);
      parts.push(p);
      links.push(engine.addConstraint(prev, p, 'rope', 1, false, PALETTE.rope, 3));
      prev = p;
    }
    parts.push(b);
    links.push(engine.addConstraint(prev, b, 'rope', 1, false, PALETTE.rope, 3));
    const own = parts.filter((p) => p.bodyId === 0);
    const body = engine.addBody('rope', own, links, { color: PALETTE.rope });
    return body;
  }

  /** A little car: a crate chassis on two wheels, ready to roll off a ramp. */
  function spawnCar(x, y) {
    const chassis = spawnCrate(x, y - 18, 1);
    const wheelL = spawnWheel(x - 26, y + 22, 22);
    const wheelR = spawnWheel(x + 26, y + 22, 22);
    const links = [];
    const corners = chassis.particles;
    const attach = (wheel, c1, c2) => {
      links.push(engine.addConstraint(wheel.hub, c1, 'stick', 0.9, false, PALETTE.metalDark, 4));
      links.push(engine.addConstraint(wheel.hub, c2, 'stick', 0.9, false, PALETTE.metalDark, 4));
    };
    attach(wheelL, corners[3], corners[2]);
    attach(wheelR, corners[2], corners[3]);
    const car = engine.addBody('car', [], [...chassis.constraints, ...wheelL.constraints, ...wheelR.constraints, ...links], {
      color: PALETTE.ballBlue, chassis, wheelL, wheelR,
    });
    // The car is one body for the eraser; its parts keep their own bodies for drawing.
    chassis.carId = car.id;
    wheelL.carId = car.id;
    wheelR.carId = car.id;
    return car;
  }

  /** A golden star target: knock it flying or drop it to the floor to score. */
  function spawnStar(x, y) {
    const p = engine.addParticle(x, y, 14, 1.4, 'star', PALETTE.star);
    return engine.addBody('star', [p], [], { color: PALETTE.star });
  }

  return {
    spawnBall,
    spawnCrate,
    spawnDomino,
    spawnWheel,
    spawnPlank,
    spawnRope,
    spawnCar,
    spawnStar,
  };
}

export { TOOLS };
