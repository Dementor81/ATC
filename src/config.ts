/** Tunable game constants. Distances/speeds are in abstract world units. */
export const config = {
  world: { width: 1600, height: 900 },
  aircraft: {
    speed: 10,
    turnRate: 10,
    destinationRadius: 28,
    /** Loss of separation (close call). */
    separation: 70,
    /** Actual collision distance (must be < separation). */
    collision: 28,
    /** Delay before a commanded heading is acted on (pilot reaction). */
    reactionTimeSeconds: 1,
  },
  spawn: {
    intervalSeconds: 6,
    maxActive: 8,
    minSeparation: 220,
    edgeInset: 180,
    headingMarginDeg: 45,
  },
} as const;
