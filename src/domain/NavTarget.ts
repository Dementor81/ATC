import type { Vector2 } from "./math/Vector2";

/** Anything an aircraft can be assigned as a destination: a VOR or an airfield. */
export interface NavTarget {
  readonly name: string;
  readonly position: Vector2;
}
