import { headingToVector, normalizeDeg, shortestDelta } from "./math/angles";
import type { Runway } from "./Runway";
import type { Vector2 } from "./math/Vector2";

/** A runway's spoken designators for its two directions, e.g. ["09L", "27R"]. */
type Designators = readonly [string, string];

/** A named airfield with one or more runways. */
export class Airfield {
  private readonly designators: ReadonlyMap<Runway, Designators>;

  constructor(
    public readonly id: string,
    public readonly name: string,
    /** Reference point in world units. */
    public readonly position: Vector2,
    public readonly runways: readonly Runway[],
  ) {
    this.designators = computeDesignators(this.position, this.runways);
  }

  /** Spoken/printed runway designator (e.g. "09L") for a landing or departure on `heading`. */
  runwayDesignator(runway: Runway, heading: number): string {
    const [forward, reciprocal] = this.designators.get(runway) ?? ["", ""];
    return Math.abs(shortestDelta(runway.orientation, heading)) < 90 ? forward : reciprocal;
  }

  /**
   * Parallel role for `runway` as seen flying `heading`: L/C/R among parallels,
   * or null when it is the only runway for that number (draw both cone sides).
   */
  parallelSide(runway: Runway, heading: number): "L" | "C" | "R" | null {
    const number = runwayNumber(heading);
    const parallel = this.runways.filter(
      (r) => runwayNumber(r.closestHeading(heading)) === number,
    );
    return parallelSideOf(runway, heading, this.position, parallel);
  }
}

/** Precompute both-direction designators for every runway, once, at startup. */
function computeDesignators(
  airfieldPosition: Vector2,
  runways: readonly Runway[],
): ReadonlyMap<Runway, Designators> {
  const map = new Map<Runway, Designators>();
  for (const runway of runways) {
    map.set(runway, [
      designatorFor(runway, runway.orientation, airfieldPosition, runways),
      designatorFor(runway, normalizeDeg(runway.orientation + 180), airfieldPosition, runways),
    ]);
  }
  return map;
}

function designatorFor(
  runway: Runway,
  heading: number,
  airfieldPosition: Vector2,
  runways: readonly Runway[],
): string {
  const number = runwayNumber(heading);
  const parallel = runways.filter((r) => runwayNumber(r.closestHeading(heading)) === number);
  return number + (parallelSideOf(runway, heading, airfieldPosition, parallel) ?? "");
}

/** Two-digit runway number for a heading, e.g. 87° -> "09", 0°/360° -> "36". */
function runwayNumber(heading: number): string {
  const rounded = Math.round(normalizeDeg(heading) / 10) % 36;
  return String(rounded === 0 ? 36 : rounded).padStart(2, "0");
}

/** L/C/R among parallels ordered left-to-right as seen flying `heading`; null if alone. */
function parallelSideOf(
  runway: Runway,
  heading: number,
  airfieldPosition: Vector2,
  parallel: readonly Runway[],
): "L" | "C" | "R" | null {
  if (parallel.length <= 1) return null;
  const direction = headingToVector(heading);
  const lateral = (r: Runway): number => {
    const v = r.center(airfieldPosition).sub(airfieldPosition);
    return direction.x * v.y - direction.y * v.x;
  };
  const ordered = [...parallel].sort((a, b) => lateral(a) - lateral(b));
  const index = ordered.indexOf(runway);
  if (index === 0) return "L";
  if (index === ordered.length - 1) return "R";
  return "C";
}
