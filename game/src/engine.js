// The physics core: a small verlet engine. Every moving thing is a particle
// (a point with a radius and a mass); shapes are particles joined by distance
// constraints. Balls are one particle, crates are four particles with edge and
// diagonal constraints, planks are two particles with one breakable constraint,
// wheels are a hub with a ring of rim particles, ropes are chains of pull-only
// constraints. Static segments (ground, walls, ramps, platforms) collide with
// particles. Nothing here knows about tools or the screen: it only steps.
import { BREAK_STRAIN, FIELD, GRAVITY, MAX_PARTICLES, SOLVER_ITERATIONS, SUBSTEPS } from './config.js';

/** How much velocity survives each step (air drag). */
const DAMPING = 0.999;
/** Bounce kept after a particle hits a segment. */
const RESTITUTION = 0.22;
/** Tangential velocity kept after a particle slides on a segment. */
const FRICTION = 0.92;
/** Cell size of the broad-phase grid for particle-particle collisions. */
const GRID_CELL = 64;
/** A star is collected when it flies faster than this, or reaches the floor. */
const STAR_FLY_SPEED = 210;

let nextBodyId = 1;

export function createEngine(random) {
  const particles = [];
  const constraints = [];
  const bodies = [];
  const segments = [];
  const dust = [];
  const sparks = [];
  let gravityOn = true;
  let windTime = 0;
  let windStrength = 0;
  let quakeTime = 0;
  let grab = null;
  let bodyCount = 0;

  function addParticle(x, y, r, mass, kind, color) {
    const p = {
      x, y, px: x, py: y, r,
      invMass: mass > 0 ? 1 / mass : 0,
      pinned: mass <= 0,
      kind, color, bodyId: 0, dead: false,
    };
    particles.push(p);
    return p;
  }

  function addConstraint(a, b, type, stiffness, breakable, color, width) {
    const c = {
      a, b,
      rest: Math.hypot(b.x - a.x, b.y - a.y) || 1,
      type, stiffness, breakable: !!breakable,
      color: color ?? '#8a5a26', width: width ?? 6,
      bodyId: 0, dead: false,
    };
    constraints.push(c);
    return c;
  }

  function addBody(kind, parts, links, extra) {
    const body = { id: nextBodyId, kind, particles: parts, constraints: links, ...extra };
    nextBodyId += 1;
    for (const p of parts) p.bodyId = body.id;
    for (const c of links) c.bodyId = body.id;
    bodies.push(body);
    bodyCount += 1;
    return body;
  }

  function addSegment(x1, y1, x2, y2, inward) {
    // `inward` is a unit normal pointing to the side things belong on (the
    // yard side of a wall or floor). A segment with one is one-sided: a
    // particle past its line is snapped back to the surface however deep it
    // got, so nothing can ever be pushed out of the world. Segments without
    // one (ledges, ramps) are thin beams a part can sit on or roll under.
    segments.push({ x1, y1, x2, y2, inward: inward ?? null });
  }

  /** The nearest live particle within `radius` of (x, y), or null. */
  function findParticleNear(x, y, radius, skipBodyId) {
    let best = null;
    let bestDist = radius;
    for (const p of particles) {
      if (p.dead || p.kind === 'star') continue;
      if (skipBodyId && p.bodyId === skipBodyId) continue;
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  function removeBody(body) {
    const set = new Set(body.particles);
    for (const p of body.particles) p.dead = true;
    // Also kill constraints welded to this body's particles (a plank welded
    // between two bodies belongs to neither body on its own).
    for (const c of constraints) {
      if (set.has(c.a) || set.has(c.b)) c.dead = true;
    }
    for (const c of body.constraints) c.dead = true;
    body.dead = true;
    bodyCount -= 1;
    compact();
  }

  function removeParticle(p) {
    p.dead = true;
    for (const c of constraints) if (c.a === p || c.b === p) c.dead = true;
    const body = bodies.find((b) => b.id === p.bodyId);
    if (body) body.dead = true;
    compact();
  }

  function compact() {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      if (particles[i].dead) particles.splice(i, 1);
    }
    for (let i = constraints.length - 1; i >= 0; i -= 1) {
      if (constraints[i].dead) constraints.splice(i, 1);
    }
    for (let i = bodies.length - 1; i >= 0; i -= 1) {
      if (bodies[i].dead) bodies.splice(i, 1);
    }
  }

  function clearDynamic() {
    for (const p of particles) p.dead = true;
    for (const c of constraints) c.dead = true;
    for (const b of bodies) b.dead = true;
    bodyCount = 0;
    dust.length = 0;
    sparks.length = 0;
    grab = null;
    // Scene ledges go away too; only the floor and walls stay.
    segments.length = baseSegments;
    compact();
  }

  function addDust(x, y, count, color) {
    for (let i = 0; i < count; i += 1) {
      dust.push({
        x, y,
        vx: (random() - 0.5) * 160,
        vy: -random() * 140 - 20,
        life: 0.5 + random() * 0.5,
        max: 1,
        size: 2 + random() * 4,
        color: color ?? 'rgba(190, 160, 120, 0.6)',
      });
      dust[dust.length - 1].max = dust[dust.length - 1].life;
    }
    if (dust.length > 240) dust.splice(0, dust.length - 240);
  }

  function addSparks(x, y, count, color) {
    for (let i = 0; i < count; i += 1) {
      const a = random() * Math.PI * 2;
      const sp = 120 + random() * 260;
      sparks.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.4 + random() * 0.4,
        max: 0.8,
        size: 2 + random() * 3,
        color: color ?? '#ffd94a',
      });
      sparks[sparks.length - 1].max = sparks[sparks.length - 1].life;
    }
    if (sparks.length > 240) sparks.splice(0, sparks.length - 240);
  }

  /** A radial explosion: throws every particle near (x, y) away from it. */
  function blast(x, y, power, radius) {
    const r = radius ?? 260;
    const p = power ?? 900;
    for (const pt of particles) {
      if (pt.dead || pt.pinned) continue;
      const dx = pt.x - x;
      const dy = pt.y - y;
      const d = Math.hypot(dx, dy);
      if (d > r || d < 1) continue;
      const f = (1 - d / r) * p;
      const nx = dx / d;
      const ny = dy / d;
      // Verlet velocity is x - px: shift px the other way to add velocity.
      pt.px -= nx * f * (1 / 60);
      pt.py -= ny * f * (1 / 60);
    }
    addDust(x, y, 26, 'rgba(120, 110, 100, 0.7)');
    addSparks(x, y, 18, '#ffb347');
  }

  /** A tremor: every loose particle gets a random horizontal shove. */
  function quake() {
    quakeTime = 0.6;
    for (const pt of particles) {
      if (pt.dead || pt.pinned) continue;
      pt.px -= (random() - 0.5) * 260 * (1 / 60) * 2;
      pt.py -= random() * 90 * (1 / 60);
    }
  }

  function setWind(seconds, strength) {
    windTime = seconds;
    windStrength = strength;
  }

  function solveConstraints() {
    for (let iter = 0; iter < SOLVER_ITERATIONS; iter += 1) {
      for (const c of constraints) {
        if (c.dead) continue;
        const { a, b } = c;
        if (a.dead || b.dead) continue;
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        if (dist === 0) continue;
        // A rope only pulls: slack rope does nothing.
        if (c.type === 'rope' && dist <= c.rest) continue;
        const diff = ((dist - c.rest) / dist) * c.stiffness;
        const w = a.invMass + b.invMass;
        if (w === 0) continue;
        const wa = a.invMass / w;
        const wb = b.invMass / w;
        dx *= diff;
        dy *= diff;
        a.x += dx * wa;
        a.y += dy * wa;
        b.x -= dx * wb;
        b.y -= dy * wb;
        if (c.breakable && dist > c.rest * BREAK_STRAIN) {
          c.dead = true;
          addDust((a.x + b.x) / 2, (a.y + b.y) / 2, 6, 'rgba(160, 110, 60, 0.8)');
        }
      }
    }
    for (let i = constraints.length - 1; i >= 0; i -= 1) {
      if (constraints[i].dead) constraints.splice(i, 1);
    }
  }

  /** Solid edges: the flat sides of crates and planks, derived from the
   * bodies each call. Corner particles alone make a crate rest on four points
   * — tippy and full of gaps — but a flat edge is a real surface: crates stack
   * flat, balls roll on planks, and a bridge deck holds a car. An edge never
   * collides with its own endpoints (a welded plank end sits on its own line).
   */
  function solidEdges() {
    const edges = [];
    for (const body of bodies) {
      if (body.dead) continue;
      if (body.kind === 'box') {
        const c = body.particles;
        for (let i = 0; i < 4; i += 1) {
          edges.push({ a: c[i], b: c[(i + 1) % 4], half: 0, bodyId: body.id });
        }
      } else if (body.kind === 'plank') {
        const link = body.link ?? body.constraints[0];
        if (link) edges.push({ a: link.a, b: link.b, half: 5, bodyId: body.id });
      } else if (body.kind === 'rope') {
        for (const link of body.constraints) {
          edges.push({ a: link.a, b: link.b, half: 2, bodyId: body.id });
        }
      }
    }
    // Lone planks: welded between two bodies, belonging to neither.
    for (const c of constraints) {
      if (c.dead || c.bodyId !== 0 || c.type !== 'stick' || c.width < 9) continue;
      edges.push({ a: c.a, b: c.b, half: 5, bodyId: 0 });
    }
    return edges;
  }

  /** Particles against the solid edges (crate sides, plank decks). */
  function collideEdges(events) {
    const edges = solidEdges();
    for (const p of particles) {
      if (p.dead || p.pinned) continue;
      for (const e of edges) {
        if (p === e.a || p === e.b) continue;
        if (p.bodyId === e.bodyId && e.bodyId !== 0) continue;
        const sx = e.b.x - e.a.x;
        const sy = e.b.y - e.a.y;
        const len2 = sx * sx + sy * sy;
        let t = len2 === 0 ? 0 : ((p.x - e.a.x) * sx + (p.y - e.a.y) * sy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = e.a.x + sx * t;
        const cy = e.a.y + sy * t;
        let dx = p.x - cx;
        let dy = p.y - cy;
        let d = Math.hypot(dx, dy);
        const min = p.r + e.half;
        if (d >= min) continue;
        if (d === 0) {
          dx = 0;
          dy = -1;
          d = 1;
        }
        const nx = dx / d;
        const ny = dy / d;
        const push = min - d;
        p.x += nx * push;
        p.y += ny * push;
        const vx = p.x - p.px;
        const vy = p.y - p.py;
        const vn = vx * nx + vy * ny;
        if (vn < 0) {
          const tx = vx - vn * nx;
          const ty = vy - vn * ny;
          const nvx = tx * FRICTION - vn * nx * RESTITUTION;
          const nvy = ty * FRICTION - vn * ny * RESTITUTION;
          p.px = p.x - nvx;
          p.py = p.y - nvy;
          if (-vn > 170) events.push({ x: p.x, y: p.y, strength: -vn });
        } else {
          p.px = p.x - vx * FRICTION;
          p.py = p.y - vy * FRICTION;
        }
      }
    }
  }

  function collideSegments(events) {
    for (const p of particles) {
      if (p.dead || p.pinned) continue;
      for (const s of segments) {
        const sx = s.x2 - s.x1;
        const sy = s.y2 - s.y1;
        const len2 = sx * sx + sy * sy;
        let t = len2 === 0 ? 0 : ((p.x - s.x1) * sx + (p.y - s.y1) * sy) / len2;
        const tClamped = Math.max(0, Math.min(1, t));
        // One-sided boundary (floor, walls): snap the particle back to the
        // surface however deep past the line it got pushed.
        if (s.inward && t >= 0 && t <= 1) {
          const sd = (p.x - s.x1) * s.inward.x + (p.y - s.y1) * s.inward.y;
          if (sd < p.r) {
            const push = p.r - sd;
            p.x += s.inward.x * push;
            p.y += s.inward.y * push;
            const vx = p.x - p.px;
            const vy = p.y - p.py;
            const vn = vx * s.inward.x + vy * s.inward.y;
            if (vn < 0) {
              const tx = vx - vn * s.inward.x;
              const ty = vy - vn * s.inward.y;
              p.px = p.x - (tx * FRICTION - vn * s.inward.x * RESTITUTION);
              p.py = p.y - (ty * FRICTION - vn * s.inward.y * RESTITUTION);
              if (-vn > 170) events.push({ x: p.x, y: p.y, strength: -vn });
            } else {
              p.px = p.x - vx * FRICTION;
              p.py = p.y - vy * FRICTION;
            }
          }
          continue;
        }
        const cx = s.x1 + sx * tClamped;
        const cy = s.y1 + sy * tClamped;
        let dx = p.x - cx;
        let dy = p.y - cy;
        let d = Math.hypot(dx, dy);
        if (d < p.r) {
          if (d === 0) {
            dx = 0;
            dy = -1;
            d = 1;
          }
          const nx = dx / d;
          const ny = dy / d;
          const push = p.r - d;
          p.x += nx * push;
          p.y += ny * push;
          // Velocity along the normal, from the verlet difference.
          const vx = p.x - p.px;
          const vy = p.y - p.py;
          const vn = vx * nx + vy * ny;
          if (vn < 0) {
            const tx = vx - vn * nx;
            const ty = vy - vn * ny;
            const nvx = tx * FRICTION - vn * nx * RESTITUTION;
            const nvy = ty * FRICTION - vn * ny * RESTITUTION;
            p.px = p.x - nvx;
            p.py = p.y - nvy;
            if (-vn > 170) events.push({ x: p.x, y: p.y, strength: -vn });
          } else {
            // Sliding: damp the tangential part a little.
            p.px = p.x - vx * FRICTION;
            p.py = p.y - vy * FRICTION;
          }
          continue;
        }
        // Swept test: a fast particle (or one yanked by a stiff constraint)
        // can cross a segment's line in one substep and land further than its
        // radius away, where the overlap test above never sees it — the car
        // used to fall straight through the floor this way. If the particle
        // crossed the line since the substep began, snap it back to the side
        // it came from.
        const len = Math.sqrt(len2) || 1;
        const nx0 = -sy / len;
        const ny0 = sx / len;
        const sdNow = (p.x - s.x1) * nx0 + (p.y - s.y1) * ny0;
        const sdPrev = (p.px - s.x1) * nx0 + (p.py - s.y1) * ny0;
        if (sdNow * sdPrev < 0 && Math.abs(sdNow) < 300) {
          const u = sdPrev / (sdPrev - sdNow);
          const ix = p.px + (p.x - p.px) * u;
          const iy = p.py + (p.y - p.py) * u;
          const tt = len2 === 0 ? 0 : ((ix - s.x1) * sx + (iy - s.y1) * sy) / len2;
          if (tt >= 0 && tt <= 1) {
            const side = sdPrev > 0 ? 1 : -1;
            p.x = ix + nx0 * side * p.r;
            p.y = iy + ny0 * side * p.r;
            const vx = p.x - p.px;
            const vy = p.y - p.py;
            const vn = vx * nx0 + vy * ny0;
            const tx = vx - vn * nx0;
            const ty = vy - vn * ny0;
            p.px = p.x - (tx * FRICTION - vn * nx0 * RESTITUTION);
            p.py = p.y - (ty * FRICTION - vn * ny0 * RESTITUTION);
            if (Math.abs(vn) > 170) events.push({ x: p.x, y: p.y, strength: Math.abs(vn) });
          }
        }
      }
    }
  }

  function collideParticles() {
    // Bodies whose surface is an edge (crates, planks, ropes) do not collide
    // as particles: a corner resting on an edge would otherwise be resolved
    // twice — once as a point, once as a line — and the two resolutions fight
    // each other and pump energy into the stack until it bursts apart. The
    // edges in collideEdges are the whole contact surface for those bodies.
    // Balls, wheels and stars keep point collisions with each other.
    const edged = new Set();
    for (const b of bodies) {
      if (b.kind === 'box' || b.kind === 'plank' || b.kind === 'rope') edged.add(b.id);
    }
    const grid = new Map();
    for (let i = 0; i < particles.length; i += 1) {
      const p = particles[i];
      if (p.dead) continue;
      const key = `${Math.floor(p.x / GRID_CELL)},${Math.floor(p.y / GRID_CELL)}`;
      let cell = grid.get(key);
      if (!cell) {
        cell = [];
        grid.set(key, cell);
      }
      cell.push(i);
    }
    const seen = new Set();
    for (const [key, cell] of grid) {
      const [gx, gy] = key.split(',').map(Number);
      for (let ox = -1; ox <= 1; ox += 1) {
        for (let oy = -1; oy <= 1; oy += 1) {
          const other = grid.get(`${gx + ox},${gy + oy}`);
          if (!other) continue;
          for (const i of cell) {
            for (const j of other) {
              if (i >= j) continue;
              const pairKey = i * 100000 + j;
              if (seen.has(pairKey)) continue;
              seen.add(pairKey);
              const a = particles[i];
              const b = particles[j];
              if (a.dead || b.dead) continue;
              if (edged.has(a.bodyId) || edged.has(b.bodyId)) continue;
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const min = a.r + b.r;
              const d2 = dx * dx + dy * dy;
              if (d2 >= min * min || d2 === 0) continue;
              const d = Math.sqrt(d2);
              const nx = dx / d;
              const ny = dy / d;
              const overlap = min - d;
              const w = a.invMass + b.invMass;
              if (w === 0) continue;
              const wa = a.invMass / w;
              const wb = b.invMass / w;
              a.x -= nx * overlap * wa;
              a.y -= ny * overlap * wa;
              b.x += nx * overlap * wb;
              b.y += ny * overlap * wb;
              // Friction: damp the relative tangential velocity, so stacked
              // crates grip instead of sliding off each other frictionlessly.
              const rvx = (b.x - b.px) - (a.x - a.px);
              const rvy = (b.y - b.py) - (a.y - a.py);
              const rvn = rvx * nx + rvy * ny;
              const tvx = rvx - rvn * nx;
              const tvy = rvy - rvn * ny;
              const f = 0.25;
              a.px -= tvx * f * wa;
              a.py -= tvy * f * wa;
              b.px += tvx * f * wb;
              b.py += tvy * f * wb;
            }
          }
        }
      }
    }
  }

  function integrate(dt) {
    const dt2 = dt * dt;
    const g = gravityOn ? GRAVITY : 0;
    const wind = windTime > 0 ? windStrength : 0;
    for (const p of particles) {
      if (p.dead || p.pinned) continue;
      let vx = (p.x - p.px) * DAMPING;
      let vy = (p.y - p.py) * DAMPING;
      // Rest threshold: a particle barely moving is put to sleep. Without it,
      // the solver and the edge contacts trade micro-corrections forever and
      // a settled stack jitters at tens of px/s instead of standing still.
      // 0.35 px a substep is about 42 px/s; anything slower stops dead.
      if (vx * vx + vy * vy < 0.12) {
        vx = 0;
        vy = 0;
      }
      p.px = p.x;
      p.py = p.y;
      p.x += vx + wind * dt2;
      p.y += vy + g * dt2;
    }
    if (windTime > 0) windTime -= dt;
    if (quakeTime > 0) quakeTime -= dt;
  }

  function applyGrab() {
    if (!grab || !grab.particle || grab.particle.dead) return;
    const p = grab.particle;
    if (p.pinned) return;
    // A stiff spring toward the pointer: move the particle most of the way,
    // and drag its previous position so it keeps the fling velocity.
    const nx = p.x + (grab.x - p.x) * 0.45;
    const ny = p.y + (grab.y - p.y) * 0.45;
    p.px += nx - p.x;
    p.py += ny - p.y;
    p.x = nx;
    p.y = ny;
  }

  function stepDust(dt) {
    for (let i = dust.length - 1; i >= 0; i -= 1) {
      const d = dust[i];
      d.life -= dt;
      if (d.life <= 0) {
        dust.splice(i, 1);
        continue;
      }
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.vy += 300 * dt;
      d.vx *= 0.98;
    }
    for (let i = sparks.length - 1; i >= 0; i -= 1) {
      const s = sparks[i];
      s.life -= dt;
      if (s.life <= 0) {
        sparks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 500 * dt;
    }
  }

  /** Advance the world one fixed step. Returns events for sound and score. */
  function step(dt) {
    const events = { impacts: [], stars: 0, breaks: 0 };
    const beforeConstraints = constraints.length;
    const h = dt / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s += 1) {
      integrate(h);
      applyGrab();
      solveConstraints();
      collideParticles();
      collideSegments(events.impacts);
      collideEdges(events.impacts);
    }
    // Stars: a star particle is collected when knocked flying or dropped to the floor.
    for (const p of particles) {
      if (p.dead || p.kind !== 'star') continue;
      const speed = Math.hypot(p.x - p.px, p.y - p.py) / h;
      if (speed > STAR_FLY_SPEED || p.y > FIELD.groundY - 24) {
        p.dead = true;
        // The whole star body goes: a collected star must not keep drawing
        // as a frozen star floating where it was knocked from.
        const body = bodies.find((b) => b.id === p.bodyId);
        if (body) body.dead = true;
        events.stars += 1;
        addSparks(p.x, p.y, 22, '#ffd94a');
        addDust(p.x, p.y, 8, 'rgba(255, 217, 74, 0.7)');
      }
    }
    if (constraints.length < beforeConstraints) events.breaks = beforeConstraints - constraints.length;
    if (events.impacts.length > 6) events.impacts.length = 6;
    compact();
    stepDust(dt);
    return events;
  }

  // The yard's static geometry: floor, walls and a couple of ledges.
  addSegment(0, FIELD.groundY, FIELD.width, FIELD.groundY, { x: 0, y: -1 });
  addSegment(0, 0, 0, FIELD.height, { x: 1, y: 0 });
  addSegment(FIELD.width, 0, FIELD.width, FIELD.height, { x: -1, y: 0 });
  /** Segments below this count are the permanent floor and walls. */
  const baseSegments = segments.length;

  return {
    particles,
    constraints,
    bodies,
    segments,
    dust,
    sparks,
    addParticle,
    addConstraint,
    addBody,
    addSegment,
    findParticleNear,
    removeBody,
    removeParticle,
    clearDynamic,
    blast,
    quake,
    setWind,
    step,
    addDust,
    addSparks,
    get bodyCount() { return bodyCount; },
    get particleCount() { return particles.length; },
    get gravityOn() { return gravityOn; },
    setGravity(on) { gravityOn = !!on; },
    get windTime() { return windTime; },
    get quakeTime() { return quakeTime; },
    get grab() { return grab; },
    setGrab(g) { grab = g; },
  };
}
