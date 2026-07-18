import { Destination } from "./Destination";
import { Edge } from "./Edge";
import { Vector2 } from "./math/Vector2";

/** Fixed VOR exit points on the world borders (three-letter IDs from VOR List.csv). */
export const DESTINATIONS: readonly Destination[] = [
  new Destination("EDS", "EDS", new Vector2(320, 0), Edge.Top),
  new Destination("PLB", "PLB", new Vector2(1280, 0), Edge.Top),
  new Destination("ABB", "ABB", new Vector2(1600, 450), Edge.Right),
  new Destination("BTL", "BTL", new Vector2(1280, 900), Edge.Bottom),
  new Destination("AOO", "AOO", new Vector2(320, 900), Edge.Bottom),
  new Destination("HVN", "HVN", new Vector2(0, 450), Edge.Left),
];
