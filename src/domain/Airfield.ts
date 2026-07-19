import type { Runway } from "./Runway";
import type { Vector2 } from "./math/Vector2";

/** A named airfield with one or more runways. */
export class Airfield {
  constructor(
    public readonly id: string,
    public readonly name: string,
    /** Reference point in world units. */
    public readonly position: Vector2,
    public readonly runways: readonly Runway[],
  ) {}
}
