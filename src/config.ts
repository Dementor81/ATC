/** Tunable game constants. Distances/speeds are in abstract world units. */
export const config = {
  world: {
    width: 1600,
    height: 900,
    /** World units per nautical mile. 1600×900 ≈ 40×22.5 nm. */
    unitsPerNm: 40,
  },
  airfield: {
    /** Visual strip width in world units (exaggerated for readability). */
    runwayWidth: 10,
    centrelineExtensionNm: 3,
    /** World-space hold row south of the airfield reference point. */
    holdRowOffsetY: 50,
    holdRowSpacing: 22,
    /** Hit half-width when dropping onto a runway. */
    runwayDropSlop: 18,
    /** Mouse-to-airfield distance that turns a heading drag into a landing clearance. */
    clearanceMouseDistance: 90,
  },
  aircraft: {
    /** Sprite size in world units. */
    size: 40,
    /** Miniature size while waiting / starting departure. */
    waitingSpriteSize: 20,
    speed: 3,
    turnRate: 3,
    destinationRadius: 28,
    /** Loss of separation (close call). */
    separation: 70,
    /** Actual collision distance (must be < separation). */
    collision: 28,
    /** Delay before a commanded heading is acted on (pilot reaction). */
    reactionTimeSeconds: 1,
    /** Seconds on the runway before climb begins. */
    departureHoldSeconds: 3,
    /** Distance after liftoff before full altitude / ATC control. */
    climbDistanceNm: 3,
    /** Also the minimum distance to grant landing clearance, and where descent may begin. */
    finalApproachNm: 3,
    /** Maximum distance from the runway threshold to grant landing clearance. */
    maxClearanceNm: 12,
    /** Landing clearance requires the aircraft's heading to be within this angle of the runway. */
    interceptConeDeg: 30,
    /** Steepest heading correction while converging onto the centreline. */
    maxInterceptAngleDeg: 45,
    /** Distance from the threshold counted as touchdown. */
    landingToleranceNm: 0.05,
  },
  spawn: {
    intervalSeconds: 10,
    /** Keep at least this many airborne aircraft; also used for the opening traffic. */
    minActive: 3,
    maxActive: 16,
    minSeparation: 220,
    edgeInset: 180,
    headingMarginDeg: 45,
    /** Ground aircraft waiting at the airfield on start. */
    waitingAtAirfield: 2,
    /** Chance a periodic spawn is a departure at the airport (else in-flight). */
    airportChance: 0.4,
    /** Chance a new in-flight aircraft is inbound to the airport rather than a VOR. */
    airportDestinationChance: 0.5,
    /** Cap on aircraft waiting in the hold row. */
    maxWaiting: 6,
  },
  speech: {
    rate: { min: 1.1, max: 1.3 },
    pitch: { min: 0.6, max: 1.6 },
  },
} as const;

/** Convert nautical miles to world units. */
export function nmToWorld(nm: number): number {
  return nm * config.world.unitsPerNm;
}
