// Skybound Courier — tuning constants for the flight model, the field and the sortie.
// Everything the world and the renderer agree on lives here so the balance can be
// adjusted in one place: speeds are metres/second, altitudes metres, angles radians.

export const VIEW = { width: 1280, height: 800 };

/** Fixed simulation step (seconds). The world never advances by a frame time. */
export const STEP = 1 / 120;

/** Sea level is y = 0 in world space; the camera maps altitude to screen height. */
export const WORLD = {
  /** Total course length in metres: start runway, island chain, home runway. */
  length: 9200,
  /** Ground clearance the terrain keeps below the lowest ring. */
  seaLevel: 0,
  /** Highest island plateau on the course. */
  maxTerrain: 210,
};

export const PLANE = {
  /** Mass-independent arcade model: throttle sets a target thrust speed. */
  minSpeed: 24, // below this the wing stops holding the nose up (stall)
  cruiseSpeed: 46,
  maxSpeed: 88,
  /** Vertical speed the pitch can command at cruise, m/s. */
  climbRate: 13.5,
  /** How fast the nose follows the pilot's pitch input, per second. */
  pitchResponse: 2.6,
  /** Gravity sag applied when slow or when the throttle is chopped. */
  sinkRate: 5.2,
  /** Fuel burn per second at full throttle; idle burns a fifth of this. */
  fuelBurn: 0.30,
  fuelCapacity: 100,
  /** Hull points; a storm cell costs 34, a bird 18, a hard arrival the rest. */
  hull: 100,
};

export const COURSE = {
  rings: 7,
  villages: 3,
  storms: 4,
  birdFlocks: 5,
  /** Score values. */
  ringScore: 150,
  dropScore: 200,
  distancePerMetre: 0.06,
  landingBonus: 500,
};

export const CAMERA = {
  /** The plane sits this fraction across the screen; the world scrolls past it. */
  anchorX: 0.34,
  /** Vertical follow smoothing, per second. */
  follow: 3.2,
  /** Pixels per metre at the plane's depth. */
  scale: 2.05,
};
