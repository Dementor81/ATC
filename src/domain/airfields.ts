import { Airfield } from "./Airfield";
import { Runway } from "./Runway";
import { Vector2 } from "./math/Vector2";

/** Fixed airfields in the sector. */
export const AIRFIELDS: readonly Airfield[] = [
  new Airfield("MID", "MID", new Vector2(800, 450), [
    new Runway(90, 1.5, new Vector2(0, -0.50)),
    new Runway(90, 1.5, new Vector2(0, 0.50)),
  ]),
];
