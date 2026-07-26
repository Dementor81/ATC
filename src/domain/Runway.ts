import { nmToWorld } from "../config";
import { headingToVector, normalizeDeg, shortestDelta } from "./math/angles";
import { Vector2 } from "./math/Vector2";

/** One runway: orientation, length, and offset from its airfield. */
export class Runway {
  constructor(
    /** Aviation heading of the runway axis (degrees). */
    public readonly orientation: number,
    public readonly lengthNm: number,
    /** Offset from the airfield reference point, in nautical miles. */
    public readonly offsetNm: Vector2,
  ) {}

  /** Runway center in world units. */
  center(airfieldPosition: Vector2): Vector2 {
    return airfieldPosition.add(
      new Vector2(nmToWorld(this.offsetNm.x), nmToWorld(this.offsetNm.y)),
    );
  }

  /** Runway endpoints in world units. */
  ends(airfieldPosition: Vector2): readonly [Vector2, Vector2] {
    const center = this.center(airfieldPosition);
    const half = headingToVector(this.orientation).scale(nmToWorld(this.lengthNm) / 2);
    return [center.sub(half), center.add(half)];
  }

  /** Takeoff heading into the wind (closest of the two runway directions). */
  takeoffHeading(windFromDeg: number): number {
    return this.closestHeading(windFromDeg);
  }

  /** Whichever of the two runway directions is closer to an arbitrary reference heading. */
  closestHeading(referenceDeg: number): number {
    const a = normalizeDeg(this.orientation);
    const b = normalizeDeg(this.orientation + 180);
    const reference = normalizeDeg(referenceDeg);
    return Math.abs(shortestDelta(a, reference)) <= Math.abs(shortestDelta(b, reference)) ? a : b;
  }

  /**
   * Signed perpendicular distance from a point to the infinite line through the runway,
   * for an aircraft flying `heading`. Positive when the point is to the right of course.
   */
  centrelineOffset(airfieldPosition: Vector2, heading: number, point: Vector2): number {
    const direction = headingToVector(heading);
    const v = point.sub(this.center(airfieldPosition));
    return direction.x * v.y - direction.y * v.x;
  }

  /** Upwind threshold: start of the takeoff roll for the given takeoff heading. */
  threshold(airfieldPosition: Vector2, takeoffHeading: number): Vector2 {
    const [endA, endB] = this.ends(airfieldPosition);
    const axis = normalizeDeg(this.orientation);
    // endB is at center + headingToVector(orientation); takeoff along orientation starts at endA.
    return Math.abs(shortestDelta(takeoffHeading, axis)) < 90 ? endA : endB;
  }

  /** Shortest distance from a world point to the runway centreline segment. */
  distanceToPoint(airfieldPosition: Vector2, point: Vector2): number {
    const [a, b] = this.ends(airfieldPosition);
    return pointToSegmentDistance(point, a, b);
  }
}

function pointToSegmentDistance(p: Vector2, a: Vector2, b: Vector2): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq < 1e-9) return p.distanceTo(a);
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return p.distanceTo(new Vector2(a.x + abx * t, a.y + aby * t));
}
