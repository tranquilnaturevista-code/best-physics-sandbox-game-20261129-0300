// Preset demo scenes: one call builds a whole yard the player can then break,
// extend, or rebuild. Each scene also places a golden star on top of something
// tall, so there is always a target to knock down.
import { FIELD } from './config.js';

/** The ground line every scene builds on. */
const GROUND = FIELD.groundY;

export function createScenes(engine, build) {
  /** A crate tower with a star balanced on top: two crates wide, so it stands
   * on its own until the player (or a blast) brings it down. */
  function tower() {
    engine.clearDynamic();
    const cx = 640;
    // Rows 50 apart for 48-tall crates: a 2 px settle gap, so no two corners
    // spawn exactly on top of each other and burst apart.
    for (let row = 0; row < 5; row += 1) {
      const y = GROUND - 24 - row * 50;
      build.spawnCrate(cx - 25, y, 1);
      build.spawnCrate(cx + 25, y, 1);
    }
    build.spawnPlank(cx - 60, GROUND - 24 - 5 * 50, cx + 60, GROUND - 24 - 5 * 50);
    build.spawnStar(cx, GROUND - 24 - 5 * 50 - 34);
    build.spawnBall(420, 200, 2);
    build.spawnBall(860, 140, 1);
    build.spawnBall(760, 90, 0);
  }

  /** A plank bridge across a gap, with a car waiting to cross it. */
  function bridge() {
    engine.clearDynamic();
    // Two ledges with a gap between them; the bridge spans it.
    engine.addSegment(180, 520, 480, 520);
    engine.addSegment(800, 520, 1100, 520);
    build.spawnCrate(300, 496, 1);
    build.spawnCrate(980, 496, 1);
    const y = 520;
    build.spawnPlank(470, y - 6, 640, y - 6);
    build.spawnPlank(640, y - 6, 810, y - 6);
    build.spawnPlank(470, y - 6, 810, y - 6);
    // Rope handrails above the deck.
    build.spawnRope(470, y - 70, 640, y - 46);
    build.spawnRope(640, y - 46, 810, y - 70);
    build.spawnStar(640, y - 90);
    build.spawnCar(330, 470);
    build.spawnBall(1040, 300, 1);
  }

  /** A car on a ramp, aimed at a crate pyramid with a star on top. */
  function car() {
    engine.clearDynamic();
    engine.addSegment(120, 560, 420, 560);
    engine.addSegment(420, 560, 620, GROUND);
    const px = 980;
    build.spawnCrate(px - 25, GROUND - 24, 1);
    build.spawnCrate(px + 25, GROUND - 24, 1);
    build.spawnCrate(px, GROUND - 74, 1);
    build.spawnCrate(px - 25, GROUND - 124, 0);
    build.spawnCrate(px + 25, GROUND - 124, 0);
    build.spawnStar(px, GROUND - 174);
    build.spawnCar(230, 510);
    build.spawnBall(700, 200, 1);
    build.spawnWheel(820, 300, 26);
  }

  /** A domino run that ends at a crate stack with a star. */
  function domino() {
    engine.clearDynamic();
    engine.addSegment(180, 560, 1100, 560);
    for (let i = 0; i < 9; i += 1) {
      build.spawnDomino(260 + i * 62, 560 - 34);
    }
    build.spawnCrate(950, 560 - 24, 1);
    build.spawnCrate(950, 560 - 72, 0);
    build.spawnStar(950, 560 - 118);
    build.spawnBall(210, 420, 0);
    build.spawnWheel(1150, 480, 24);
  }

  /** The yard a fresh visit opens on: a small tower, a plank, a ball or two. */
  function starter() {
    engine.clearDynamic();
    const cx = 700;
    build.spawnCrate(cx - 25, GROUND - 24, 1);
    build.spawnCrate(cx + 25, GROUND - 24, 1);
    build.spawnCrate(cx, GROUND - 74, 1);
    build.spawnPlank(cx - 58, GROUND - 98, cx + 58, GROUND - 98);
    build.spawnStar(cx, GROUND - 132);
    build.spawnBall(420, 180, 2);
    build.spawnBall(950, 120, 1);
    build.spawnWheel(1080, 560, 24);
    build.spawnRope(180, 300, 300, 330);
  }

  return { tower, bridge, car, domino, starter };
}
