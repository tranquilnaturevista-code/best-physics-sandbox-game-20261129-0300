// The renderer: paints the yard on a canvas. The world is a fixed 1280x720
// logical area, scaled to fit the window and letterboxed, so a screenshot at
// 1280x720 shows exactly the designed scene. Bodies are drawn from their
// particles, so a collapsing tower, a rolling wheel and a sagging rope all draw
// themselves; planks welded between two bodies are lone constraints and are
// drawn from the constraint list.
import { FIELD, PALETTE } from './config.js';

const CLOUDS = [
  { x: 120, y: 90, s: 1.2, v: 6 },
  { x: 480, y: 60, s: 0.9, v: 9 },
  { x: 820, y: 110, s: 1.4, v: 5 },
  { x: 1120, y: 70, s: 0.8, v: 11 },
];

function starPath(ctx, x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = rot + (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawBall(ctx, p) {
  const g = ctx.createRadialGradient(p.x - p.r * 0.35, p.y - p.r * 0.4, p.r * 0.1, p.x, p.y, p.r);
  g.addColorStop(0, 'rgba(255,255,255,0.55)');
  g.addColorStop(0.35, p.color);
  g.addColorStop(1, 'rgba(0,0,0,0.25)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawCrate(ctx, corners, color, domino) {
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i += 1) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 3;
  ctx.stroke();
  // Cross planks, like a nailed crate.
  ctx.strokeStyle = 'rgba(0,0,0,0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  ctx.lineTo(corners[2].x, corners[2].y);
  ctx.moveTo(corners[1].x, corners[1].y);
  ctx.lineTo(corners[3].x, corners[3].y);
  ctx.stroke();
  if (domino) {
    const cx = (corners[0].x + corners[2].x) / 2;
    const cy = (corners[0].y + corners[2].y) / 2;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlankLine(ctx, a, b, width, color) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (width / 2);
  const ny = (dx / len) * (width / 2);
  ctx.beginPath();
  ctx.moveTo(a.x + nx, a.y + ny);
  ctx.lineTo(b.x + nx, b.y + ny);
  ctx.lineTo(b.x - nx, b.y - ny);
  ctx.lineTo(a.x - nx, a.y - ny);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.3)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Wood grain down the middle.
  ctx.strokeStyle = 'rgba(120, 70, 20, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
  // Bolt dots at the ends.
  ctx.fillStyle = 'rgba(60, 35, 10, 0.7)';
  ctx.beginPath();
  ctx.arc(a.x, a.y, 2.5, 0, Math.PI * 2);
  ctx.arc(b.x, b.y, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

function drawWheel(ctx, body) {
  const hub = body.hub;
  const r = body.radius;
  ctx.fillStyle = '#2e3138';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#17191d';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#7d8aa0';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, r * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#b9c4d6';
  ctx.lineWidth = 2;
  for (let i = 1; i < body.particles.length; i += 1) {
    const p = body.particles[i];
    ctx.beginPath();
    ctx.moveTo(hub.x, hub.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  ctx.fillStyle = '#2e3138';
  ctx.beginPath();
  ctx.arc(hub.x, hub.y, 5, 0, Math.PI * 2);
  ctx.fill();
}

function drawRope(ctx, body) {
  const links = body.constraints;
  if (links.length === 0) return;
  ctx.strokeStyle = PALETTE.rope;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(links[0].a.x, links[0].a.y);
  for (const c of links) ctx.lineTo(c.b.x, c.b.y);
  ctx.stroke();
}

function drawStar(ctx, p, time) {
  const pulse = 1 + Math.sin(time * 4 + p.x) * 0.06;
  ctx.save();
  ctx.shadowColor = PALETTE.starGlow;
  ctx.shadowBlur = 18;
  ctx.fillStyle = PALETTE.star;
  starPath(ctx, p.x, p.y, p.r * pulse, Math.sin(time * 1.5) * 0.2);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(160, 110, 0, 0.6)';
  ctx.lineWidth = 2;
  starPath(ctx, p.x, p.y, p.r * pulse, Math.sin(time * 1.5) * 0.2);
  ctx.stroke();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let view = { scale: 1, ox: 0, oy: 0 };

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));
    const scale = Math.min(w / FIELD.width, h / FIELD.height);
    view = {
      scale,
      ox: (w - FIELD.width * scale) / 2,
      oy: (h - FIELD.height * scale) / 2,
      dpr,
    };
  }

  function toWorld(cssX, cssY) {
    return { x: (cssX - view.ox) / view.scale, y: (cssY - view.oy) / view.scale };
  }

  function drawSky(time) {
    const g = ctx.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(1, PALETTE.skyBottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    // Sun.
    const sg = ctx.createRadialGradient(1120, 80, 8, 1120, 80, 70);
    sg.addColorStop(0, 'rgba(255, 240, 170, 0.95)');
    sg.addColorStop(1, 'rgba(255, 240, 170, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(1030, 0, 180, 160);
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath();
    ctx.arc(1120, 80, 34, 0, Math.PI * 2);
    ctx.fill();
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    for (const c of CLOUDS) {
      const x = ((c.x + time * c.v) % (FIELD.width + 240)) - 120;
      ctx.beginPath();
      ctx.ellipse(x, c.y, 46 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 30 * c.s, c.y + 6, 34 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 32 * c.s, c.y + 7, 30 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // Hills.
    ctx.fillStyle = PALETTE.hillFar;
    ctx.beginPath();
    ctx.moveTo(0, FIELD.groundY);
    ctx.quadraticCurveTo(320, 480, 640, FIELD.groundY);
    ctx.quadraticCurveTo(960, 520, 1280, FIELD.groundY);
    ctx.closePath();
    ctx.fill();
  }

  function drawGround(engine) {
    ctx.fillStyle = PALETTE.ground;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, FIELD.height - FIELD.groundY);
    ctx.fillStyle = PALETTE.groundTop;
    ctx.fillRect(0, FIELD.groundY, FIELD.width, 12);
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let x = 24; x < FIELD.width; x += 72) {
      ctx.fillRect(x, FIELD.groundY + 26, 10, 6);
    }
    // Ledges (non-ground segments) as wooden beams.
    for (const s of engine.segments) {
      if (s.y1 === FIELD.groundY) continue;
      if (s.x1 === 0 || s.x2 === FIELD.width) continue;
      const dx = s.x2 - s.x1;
      const dy = s.y2 - s.y1;
      const len = Math.hypot(dx, dy);
      const nx = (-dy / len) * 7;
      const ny = (dx / len) * 7;
      ctx.beginPath();
      ctx.moveTo(s.x1 + nx, s.y1 + ny);
      ctx.lineTo(s.x2 + nx, s.y2 + ny);
      ctx.lineTo(s.x2 - nx, s.y2 - ny);
      ctx.lineTo(s.x1 - nx, s.y1 - ny);
      ctx.closePath();
      ctx.fillStyle = PALETTE.wood;
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.3)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }

  function drawBodies(engine, time) {
    // Lone planks: constraints welded between two bodies belong to no body.
    for (const c of engine.constraints) {
      if (c.bodyId === 0 && c.type === 'stick' && c.width >= 9) {
        drawPlankLine(ctx, c.a, c.b, c.width, c.color);
      }
    }
    for (const body of engine.bodies) {
      if (body.dead || body.carId) continue;
      if (body.kind === 'ball') drawBall(ctx, body.particles[0]);
      else if (body.kind === 'box') drawCrate(ctx, body.particles, body.color, body.domino);
      else if (body.kind === 'plank') {
        const link = body.link ?? body.constraints[0];
        if (link) drawPlankLine(ctx, link.a, link.b, 10, PALETTE.wood);
      } else if (body.kind === 'wheel') drawWheel(ctx, body);
      else if (body.kind === 'rope') drawRope(ctx, body);
      else if (body.kind === 'star') drawStar(ctx, body.particles[0], time);
      else if (body.kind === 'car') {
        drawCrate(ctx, body.chassis.particles, '#3f8efc', false);
        drawWheel(ctx, body.wheelL);
        drawWheel(ctx, body.wheelR);
      }
    }
    // Pinned particles get a nail dot.
    ctx.fillStyle = '#20242c';
    for (const p of engine.particles) {
      if (p.pinned && p.kind !== 'star') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
  }

  function drawEffects(engine, time) {
    for (const d of engine.dust) {
      ctx.globalAlpha = Math.max(0, d.life / d.max) * 0.8;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const s of engine.sparks) {
      ctx.globalAlpha = Math.max(0, s.life / s.max);
      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Wind streaks while the wind blows.
    if (engine.windTime > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i += 1) {
        const y = 120 + ((i * 67 + Math.floor(time * 900)) % 480);
        const x = ((i * 173 + Math.floor(time * 1400)) % 1400) - 60;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 70, y);
        ctx.stroke();
      }
    }
  }

  function drawOverlays(state, time) {
    // In-progress plank/rope line.
    const line = state.linePreview;
    if (line) {
      ctx.strokeStyle = line.tool === 'rope' ? PALETTE.rope : PALETTE.woodLight;
      ctx.lineWidth = line.tool === 'rope' ? 3 : 10;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.moveTo(line.x1, line.y1);
      ctx.lineTo(line.x2, line.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath();
      ctx.arc(line.x1, line.y1, 6, 0, Math.PI * 2);
      ctx.arc(line.x2, line.y2, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Grab line from the pointer to the held particle.
    const grab = state.engine.grab;
    if (grab && grab.particle && !grab.particle.dead) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(grab.x, grab.y);
      ctx.lineTo(grab.particle.x, grab.particle.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (state.paused) {
      ctx.fillStyle = 'rgba(10, 16, 28, 0.45)';
      ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 44px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 8);
      ctx.font = '20px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText('Space or click Resume to keep playing', FIELD.width / 2, FIELD.height / 2 + 30);
    }
  }

  function draw(state) {
    resize();
    const { dpr } = view;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const shake = state.engine.quakeTime > 0 ? 4 : 0;
    const sx = shake ? (Math.random() - 0.5) * shake : 0;
    const sy = shake ? (Math.random() - 0.5) * shake : 0;
    ctx.setTransform(
      dpr * view.scale, 0, 0, dpr * view.scale,
      dpr * (view.ox + sx * view.scale), dpr * (view.oy + sy * view.scale),
    );
    drawSky(state.time);
    drawGround(state.engine);
    drawBodies(state.engine, state.time);
    drawEffects(state.engine, state.time);
    drawOverlays(state, state.time);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  return { draw, toWorld, resize };
}
