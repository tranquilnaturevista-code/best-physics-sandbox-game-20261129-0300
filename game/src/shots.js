// The screenshot scenes behind ?shot=cover|motion|collapse|build. Each one
// plays the real rules forward from a fresh world for a fixed number of steps,
// so the frame is what a short game really looks like and the same seed always
// gives the same frame. The toolbar is DOM, so it is visible in every shot.
import { FIELD, STEP } from './config.js';

/** Fixed step count each scene simulates before the frame is taken. */
const SCENES = {
  // A busy yard: tower, bridge, car and balls all mid-motion.
  cover: { seconds: 2.6, blastAt: null },
  // Balls and crates tumbling down the ramp run.
  motion: { seconds: 3.4, blastAt: null },
  // The tall tower, blown apart at its base mid-frame.
  collapse: { seconds: 2.2, blastAt: { at: 1.1, x: 640, y: 620, power: 1100, radius: 320 } },
  // A player's bridge, built from planks and rope, with a car crossing it.
  build: { seconds: 3.0, blastAt: null },
};

function buildCover(world) {
  world.scenes.tower();
  // A plank bridge piece and a car on the right, so the cover shows building
  // as well as tumbling.
  world.engine.addSegment(880, 520, 1180, 520);
  world.build.spawnPlank(880, 514, 1030, 514);
  world.build.spawnPlank(1030, 514, 1150, 514);
  // A support leg under the bridge's far end, welded to the deck plank.
  world.build.spawnPlank(1150, 514, 1150, 648);
  world.build.spawnCar(240, 480);
  world.build.spawnBall(900, 120, 2);
  world.build.spawnBall(1020, 80, 0);
}

function buildMotion(world) {
  world.engine.clearDynamic();
  world.engine.addSegment(120, 480, 560, 480);
  world.engine.addSegment(560, 480, 900, FIELD.groundY);
  for (let i = 0; i < 4; i += 1) {
    world.build.spawnBall(200 + i * 90, 300 - i * 60, i % 3);
  }
  world.build.spawnCrate(300, 430, 1);
  world.build.spawnCrate(380, 430, 0);
  world.build.spawnWheel(480, 420, 26);
  world.build.spawnCrate(700, 300, 1);
  world.build.spawnStar(760, FIELD.groundY - 130);
  world.build.spawnPlank(700, FIELD.groundY - 100, 820, FIELD.groundY - 100);
}

function buildCollapse(world) {
  world.scenes.tower();
  // Extra crates stacked high so the blast has plenty to throw.
  world.build.spawnCrate(640, FIELD.groundY - 24 - 6 * 50, 1);
  world.build.spawnCrate(640, FIELD.groundY - 24 - 7 * 50, 0);
  world.build.spawnStar(640, FIELD.groundY - 24 - 8 * 50 - 20);
  world.build.spawnBall(420, 160, 2);
  world.build.spawnBall(880, 120, 1);
}

function buildBuild(world) {
  world.scenes.bridge();
  // The car is already on the bridge scene; nudge it onto the deck and add a
  // second plank layer so the construction reads clearly.
  world.build.spawnPlank(470, 520 - 22, 640, 520 - 22);
  world.build.spawnPlank(640, 520 - 22, 810, 520 - 22);
  world.build.spawnBall(1120, 200, 1);
  world.build.spawnCrate(120, FIELD.groundY - 24, 1);
}

const BUILDERS = { cover: buildCover, motion: buildMotion, collapse: buildCollapse, build: buildBuild };

/**
 * Set `world` to the named scene (cover, motion, collapse or build; any other
 * name is cover) and step it forward. Returns nothing; the caller paints.
 */
export function stageShot(name, world) {
  const scene = SCENES[name] ?? SCENES.cover;
  const buildScene = BUILDERS[name] ?? BUILDERS.cover;
  buildScene(world);
  const totalSteps = Math.round(scene.seconds / STEP);
  const blastStep = scene.blastAt ? Math.round(scene.blastAt.at / STEP) : -1;
  for (let i = 0; i < totalSteps; i += 1) {
    if (i === blastStep) {
      world.engine.blast(scene.blastAt.x, scene.blastAt.y, scene.blastAt.power, scene.blastAt.radius);
    }
    world.engine.step(STEP);
  }
}
