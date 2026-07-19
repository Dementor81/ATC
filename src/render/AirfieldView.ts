import { Container, Graphics } from "pixi.js";
import { config, nmToWorld } from "../config";
import type { Airfield } from "../domain/Airfield";
import type { Runway } from "../domain/Runway";
import { headingToVector } from "../domain/math/angles";
import type { Vector2 } from "../domain/math/Vector2";

const RUNWAY_COLOR = 0x6b7280;
const CENTRELINE_COLOR = 0xc4c9d1;
const DASH = 8;
const GAP = 6;

/** Static map drawing for one airfield: runway strips and extended centrelines. */
export class AirfieldView extends Container {
  constructor(public readonly airfield: Airfield) {
    super();

    const graphics = new Graphics();
    for (const runway of airfield.runways) {
      this.drawRunway(graphics, runway);
    }
    this.addChild(graphics);
  }

  private drawRunway(g: Graphics, runway: Runway): void {
    const [a, b] = runway.ends(this.airfield.position);
    const extension = headingToVector(runway.orientation).scale(
      nmToWorld(config.airfield.centrelineExtensionNm),
    );
    const beyondA = a.sub(extension);
    const beyondB = b.add(extension);

    g.moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: config.airfield.runwayWidth, color: RUNWAY_COLOR, cap: "butt" });

    g.moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: 1, color: CENTRELINE_COLOR, cap: "butt" });

    this.drawDashed(g, beyondA, a);
    this.drawDashed(g, b, beyondB);
  }

  private drawDashed(g: Graphics, from: Vector2, to: Vector2): void {
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy);
    if (length < 1e-6) return;

    const ux = dx / length;
    const uy = dy / length;
    let t = 0;
    let draw = true;
    while (t < length) {
      const step = draw ? DASH : GAP;
      const next = Math.min(length, t + step);
      if (draw) {
        g.moveTo(from.x + ux * t, from.y + uy * t)
          .lineTo(from.x + ux * next, from.y + uy * next)
          .stroke({ width: 1, color: CENTRELINE_COLOR, cap: "butt" });
      }
      t = next;
      draw = !draw;
    }
  }
}
