// Skybound Courier — the staged scenes behind ?shot=start|play|drop|end. Each one
// flies the real sortie forward from a fresh world with a steady autopilot at the
// controls, so the frame is what an actual flight looks like and the same seed
// always stages the same frame.

import { RUNWAYS } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

/**
 * A careful company pilot: full throttle down the strip, a gentle chase of the
 * next ring's centre, mail away over the second village when asked, and a long,
 * slow final to the home strip — on speed, on the glidepath, wheels down.
 */
function makeAutopilot(world, dropVillageIndex) {
  let dropped = false;
  return function pilot(state) {
    const input = { pitch: 0, throttle: 0, drop: false };
    if (state.onGround) {
      input.throttle = 1;
      input.pitch = state.speed > 37 ? 0.6 : 0;
      return input;
    }
    const target = world.nextTarget();
    const home = RUNWAYS[1];
    const onFinal = target.kind === 'runway' && home.x0 - state.x < 1150;
    let targetAlt;
    let targetSpeed;
    if (onFinal) {
      const aimX = home.x0 + 150;
      targetAlt = home.alt + 2.2 + Math.max(0, aimX - state.x) * 0.052;
      targetSpeed = 35;
    } else {
      const terrainAhead = Math.max(
        world.groundAt(state.x + 200),
        world.groundAt(state.x + 380),
        world.groundAt(state.x + 540),
      );
      targetAlt = Math.max(target.alt, terrainAhead + 55);
      targetSpeed = 54;
      // Weather sense: give a storm cell a wide berth, over the top or underneath,
      // and hop over a bird flock rather than through it.
      for (const storm of world.storms) {
        const dx = storm.x - state.x;
        if (dx > -40 && dx < 330 && Math.abs(targetAlt - storm.alt) < 94) {
          targetAlt = storm.alt + (targetAlt >= storm.alt ? 100 : -100);
        }
      }
      for (const flock of world.flocks) {
        const dx = flock.x - state.x;
        if (dx > 0 && dx < 160 && Math.abs(targetAlt - flock.alt) < 24) {
          targetAlt += targetAlt >= flock.alt ? 32 : -32;
        }
      }
      targetAlt = clamp(targetAlt, 58, 335);
    }
    let desiredVy = clamp((targetAlt - state.alt) * 0.5, -7, 7.5);
    // Never dive at rising ground: if the hillside is close below, level off.
    if (!onFinal && state.alt - world.groundAt(state.x + 120) < 74) desiredVy = Math.max(desiredVy, -1.2);
    input.pitch = clamp(desiredVy / Math.max(6.5, state.speed * 0.207), -1, 1);
    const base = (targetSpeed - 24) / 64;
    input.throttle = clamp(base + (targetSpeed - state.speed) * 0.028, 0.04, 1);
    if (dropVillageIndex >= 0 && !dropped && !state.parcel && state.parcelsLeft > 0) {
      const village = world.villages[dropVillageIndex];
      // Lead the drop like a bombardier: fall time times slipstream drift.
      const fallTime = Math.max(1, (state.alt - village.alt) / 11.5);
      const drift = (state.speed * 0.94 - 3.5 * fallTime) * fallTime;
      if (state.x < village.x && state.x + drift > village.x - 18) {
        input.drop = true;
        dropped = true;
      }
    }
    return input;
  };
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Scenes: start (parked under the title), play (chasing the early rings),
 * drop (a parcel under its parachute above the village), end (the sortie flown
 * to its conclusion, landed if the autopilot did its job).
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    const pilot = makeAutopilot(world, -1);
    // Fly until a ring sits a few hundred metres ahead, square in the frame.
    let guard = 0;
    while (guard < 320 && !world.state.over) {
      world.advance(0.25, pilot);
      guard += 1;
      const target = world.nextTarget();
      if (!world.state.onGround && target.kind === 'ring' && target.x - world.state.x < 330 && target.x - world.state.x > 200) break;
    }
    return { screen: SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  if (name === 'drop') {
    const pilot = makeAutopilot(world, 1);
    const carriedAtStart = world.state.parcelsLeft;
    let guard = 0;
    // Fly until the parcel is away over the second village…
    while (guard < 400 && world.state.parcelsLeft === carriedAtStart && !world.state.over) {
      world.advance(0.5, pilot);
      guard += 1;
    }
    // …then hold the frame with it a moment under its canopy.
    world.advance(1.8, pilot);
    return { screen: SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  if (name === 'end') {
    world.advance(900, makeAutopilot(world, -1));
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: Math.floor(world.state.score) };
  }
  world.advance(4, () => ({ pitch: 0, throttle: 0, drop: false }));
  return { screen: SCREEN_TITLE, best: 0 };
}
