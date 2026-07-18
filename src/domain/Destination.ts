import type { Edge } from "./Edge";
import type { Vector2 } from "./math/Vector2";

/** A fixed named exit point (VOR) in the airspace. */
export class Destination {
  constructor(
    public readonly id: string,
    public readonly name: string,
    public readonly position: Vector2,
    public readonly edge: Edge,
  ) {}
}
