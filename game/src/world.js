// Skybound Courier — the sortie itself: terrain, weather, the flight model and every
// rule that can end the run. Pure simulation with a fixed step and a seeded course,
// no drawing and no DOM, so the same seed always flies the same sky.

import { COURSE, PLANE, STEP, WORLD } from './config.js';
import { makeRng, range } from './random.js';

export const EVENT_RING = 1;
export const EVENT_DROP = 2;
export const EVENT_DROP_HIT = 4;
export const EVENT_DAMAGE = 8;
export const EVENT_OVER = 16;
export const EVENT_TAKEOFF = 32;

/** Runway strips: the plane starts on the first and the sortie ends on the second. */
export const RUNWAYS = [
  { x0: 60, x1: 470, alt: 26, home: false },
  { x0: 7860, x1: 8780, alt: 26, home: true },
];
const RUNWAY_ALT = 26;
const TOUCHDOWN_CLEARANCE = 2.2;

function trapezoid(x, x0, x1, height, slope) {
  if (x < x0 - slope || x > x1 + slope) return 0;
  if (x < x0) return height * ((x - (x0 - slope)) / slope);
  if (x > x1) return height * (((x1 + slope) - x) / slope);
  return height;
}

export function createWorld(seed) {
  const rng = makeRng(seed);
  // The island chain is dealt once per seed: heights and village spots wander a
  // little, the runways and the shape of the course never do.
  const islands = [
    { x0: -260, x1: 980, h: RUNWAY_ALT },
    { x0: 1560, x1: 2680, h: 108 + range(rng, -8, 14) },
    { x0: 3380, x1: 4740, h: 158 + range(rng, -10, 18) },
    { x0: 5480, x1: 6680, h: 84 + range(rng, -6, 12) },
    { x0: 7260, x1: 9200, h: RUNWAY_ALT },
  ];
  const villages = islands.slice(1, 4).map((island, i) => ({
    x: (island.x0 + island.x1) / 2 + range(rng, -160, 160),
    alt: island.h,
    index: i,
    served: false,
  }));
  const rings = [];
  const ringXs = [1240, 2180, 3060, 4080, 5120, 6120, 7060];
  for (let i = 0; i < COURSE.rings; i += 1) {
    // A ring never hangs inside the hillside it stands over: it floats at least
    // 58 m above the local ground, however the seed dealt the island heights.
    const alt = Math.max(range(rng, 120, 252), groundAt(ringXs[i]) + 58);
    rings.push({ x: ringXs[i], alt, r: 27, passed: false, missed: false });
  }
  const storms = [];
  for (let i = 0; i < COURSE.storms; i += 1) {
    storms.push({ x: 1900 + i * 1450 + range(rng, -260, 260), alt: range(rng, 130, 235), r: 58, hit: false, drift: range(rng, -1.6, 1.6) });
  }
  const flocks = [];
  for (let i = 0; i < COURSE.birdFlocks; i += 1) {
    flocks.push({ x: 1500 + i * 1380 + range(rng, -240, 240), alt: range(rng, 95, 265), speed: range(rng, 5, 9), hit: false, flap: range(rng, 0, 6) });
  }
  // Decoration the renderer draws but the rules ignore: palms, houses, clouds.
  const decor = { palms: [], houses: [], clouds: [], lighthouse: { x: 6560, alt: islands[3].h } };
  for (const island of islands) {
    const count = Math.floor((island.x1 - island.x0) / 130);
    for (let i = 0; i < count; i += 1) {
      const x = island.x0 + 60 + rng() * (island.x1 - island.x0 - 120);
      if (RUNWAYS.some((r) => x > r.x0 - 40 && x < r.x1 + 40)) continue;
      decor.palms.push({ x, alt: island.h, s: range(rng, 0.75, 1.3) });
    }
  }
  for (const village of villages) {
    for (let i = -2; i <= 2; i += 1) decor.houses.push({ x: village.x + i * 34, alt: village.alt, w: range(rng, 16, 24) });
  }
  for (let i = 0; i < 46; i += 1) {
    decor.clouds.push({ x: rng() * WORLD.length, alt: range(rng, 285, 395), s: range(rng, 0.6, 1.7), layer: rng() });
  }

  function groundAt(x) {
    let h = 0;
    for (const island of islands) h = Math.max(h, trapezoid(x, island.x0, island.x1, island.h, 210));
    return h;
  }

  const state = {};
  function reset() {
    Object.assign(state, {
      time: 0,
      x: 130,
      alt: RUNWAY_ALT + TOUCHDOWN_CLEARANCE,
      speed: 0,
      pitch: 0,
      throttle: 0,
      vy: 0,
      onGround: true,
      airTime: 0,
      fuel: PLANE.fuelCapacity,
      hull: PLANE.hull,
      score: 0,
      ringsPassed: 0,
      dropsHit: 0,
      parcelsLeft: COURSE.villages,
      parcel: null,
      over: false,
      success: false,
      reason: '',
      landingRating: '',
      shake: 0,
    });
    for (const ring of rings) { ring.passed = false; ring.missed = false; }
    for (const village of villages) village.served = false;
    for (const storm of storms) storm.hit = false;
    for (const flock of flocks) flock.hit = false;
  }
  reset();

  /** The next thing the sortie asks for: an unpassed ring, else the home runway. */
  function nextTarget() {
    for (const ring of rings) if (!ring.passed && !ring.missed) return { kind: 'ring', x: ring.x, alt: ring.alt };
    const home = RUNWAYS[1];
    return { kind: 'runway', x: home.x0 + 190, alt: home.alt + TOUCHDOWN_CLEARANCE };
  }

  function finish(success, reason, rating) {
    state.over = true;
    state.success = success;
    state.reason = reason;
    state.landingRating = rating || '';
    if (success) state.score += COURSE.landingBonus + Math.round(state.fuel) * 3 + Math.round(state.hull);
    return EVENT_OVER;
  }

  function step(dt, input) {
    if (state.over) return 0;
    let events = 0;
    state.time += dt;
    // Throttle lever and nose follow the pilot at a fixed rate.
    const throttleTarget = Math.max(0, Math.min(1, input.throttle));
    state.throttle += Math.max(-dt * 0.9, Math.min(dt * 0.9, throttleTarget - state.throttle));
    if (state.fuel <= 0) state.throttle = 0;
    const pitchTarget = Math.max(-1, Math.min(1, input.pitch)) * 0.34;
    state.pitch += Math.max(-dt * PLANE.pitchResponse, Math.min(dt * PLANE.pitchResponse, pitchTarget - state.pitch));

    // Airspeed chases the throttle, traded against the climb as in any light plane.
    const desired = state.onGround && state.throttle < 0.15
      ? 0
      : PLANE.minSpeed + state.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    state.speed += Math.max(-dt * 11, Math.min(dt * 11, desired - state.speed));
    state.speed -= Math.sin(state.pitch) * 21 * dt;
    if (!state.onGround) state.speed = Math.max(9, state.speed);

    // Lift: the wing holds while there is speed; slow flight sags and stalls.
    let vy = Math.sin(state.pitch) * state.speed * 0.62;
    if (state.speed < 32) vy -= (32 - state.speed) * 0.30;
    vy -= (1 - state.throttle) * 1.1;
    state.vy = vy;

    const ground = groundAt(state.x);
    if (state.onGround) {
      state.airTime = 0;
      state.alt = ground + TOUCHDOWN_CLEARANCE;
      state.vy = 0;
      state.x += state.speed * dt;
      if (state.speed > 37 && state.pitch > 0.055) {
        state.onGround = false;
        events |= EVENT_TAKEOFF;
      } else if (state.x > RUNWAYS[0].x1 && ground < RUNWAY_ALT - 4) {
        state.onGround = false; // rolled off the end of the strip and stayed flying
        state.vy = -1;
      }
    } else {
      state.airTime += dt;
      state.x += Math.cos(state.pitch) * state.speed * dt;
      state.alt += state.vy * dt;
      if (state.alt > 430) { state.alt = 430; state.vy = Math.min(state.vy, 0); }
    }
    state.score += state.speed * dt * COURSE.distancePerMetre;
    state.fuel = Math.max(0, state.fuel - PLANE.fuelBurn * (0.2 + 0.8 * state.throttle) * dt * (state.onGround ? 0.4 : 1));
    state.shake = Math.max(0, state.shake - dt * 2.4);

    // Rings: crossing the ring's plane inside its hoop scores; outside marks it gone.
    for (const ring of rings) {
      if (ring.passed || ring.missed) continue;
      if (state.x >= ring.x) {
        if (Math.abs(state.alt - ring.alt) <= ring.r) {
          ring.passed = true;
          state.ringsPassed += 1;
          state.score += COURSE.ringScore;
          events |= EVENT_RING;
        } else {
          ring.missed = true;
        }
      }
    }

    // The parcel rides the slipstream, then settles under its parachute.
    if (input.drop && state.parcelsLeft > 0 && !state.parcel && !state.onGround) {
      state.parcelsLeft -= 1;
      state.parcel = { x: state.x, alt: state.alt - 3, vx: state.speed * 0.94, vy: -1 };
      events |= EVENT_DROP;
    }
    if (state.parcel) {
      const p = state.parcel;
      p.vy = Math.max(-11.5, p.vy - dt * 9);
      p.vx = Math.max(5, p.vx - dt * 7);
      p.x += p.vx * dt;
      p.alt += p.vy * dt;
      const floor = groundAt(p.x);
      if (p.alt <= floor + 1.2) {
        const village = villages.find((v) => Math.abs(v.x - p.x) < 58 && !v.served);
        if (village) {
          village.served = true;
          state.dropsHit += 1;
          state.score += COURSE.dropScore;
          events |= EVENT_DROP_HIT;
        }
        state.parcel = null;
      }
    }

    // Weather and wildlife.
    for (const storm of storms) {
      storm.x += storm.drift * dt;
      if (!storm.hit && Math.hypot(state.x - storm.x, (state.alt - storm.alt) * 1.6) < storm.r) {
        storm.hit = true;
        state.hull -= 34;
        state.shake = 1;
        events |= EVENT_DAMAGE;
      }
    }
    for (const flock of flocks) {
      flock.x -= flock.speed * dt;
      flock.flap += dt * 9;
      if (!flock.hit && Math.hypot(state.x - flock.x, (state.alt - flock.alt) * 1.6) < 13) {
        flock.hit = true;
        state.hull -= 18;
        state.shake = 0.7;
        events |= EVENT_DAMAGE;
      }
    }
    if (state.hull <= 0 && !state.over) events |= finish(false, 'The airframe gave out over the island chain.');

    // Arrival: the ground decides how the sortie ends — but only once the sortie
    // has truly been airborne and is coming down, never on the lift-off itself.
    if (!state.onGround && !state.over && state.airTime > 1.2 && state.vy <= 0.8) {
      const clearance = state.alt - groundAt(state.x);
      if (clearance <= TOUCHDOWN_CLEARANCE) {
        const runway = RUNWAYS.find((r) => state.x >= r.x0 && state.x <= r.x1 && Math.abs(groundAt(state.x) - r.alt) < 3);
        if (runway && state.vy >= -4.4 && state.speed <= 41) {
          state.alt = groundAt(state.x) + TOUCHDOWN_CLEARANCE;
          const rating = state.vy >= -2.2 && state.speed <= 34 ? 'Greased it on' : state.vy >= -3.4 ? 'Firm arrival' : 'Walked away from it';
          events |= finish(runway.home, runway.home ? 'Mail delivered — the island chain is served.' : 'Down safely, but the mail is still aboard.', rating);
        } else if (runway) {
          events |= finish(false, 'Too fast and too steep for the strip — the arrival broke the aeroplane.');
        } else {
          events |= finish(false, groundAt(state.x) > 2 ? 'The sortie ended against the island hillside.' : 'The sortie ended in the sea short of the next island.');
        }
      }
    }
    return events;
  }

  /** Advance by whole fixed steps; returns the OR of every step's events. */
  function advance(seconds, inputFor) {
    let events = 0;
    const steps = Math.round(seconds / STEP);
    for (let i = 0; i < steps; i += 1) {
      events |= step(STEP, inputFor(state));
      if (state.over) break;
    }
    return events;
  }

  return { state, rings, villages, storms, flocks, decor, groundAt, nextTarget, reset, step, advance };
}
