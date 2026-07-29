import { Container, Graphics } from "pixi.js";
import { config, nmToWorld } from "../config";
import type { Airfield } from "../domain/Airfield";
import type { Runway } from "../domain/Runway";
import { headingToVector, normalizeDeg } from "../domain/math/angles";
import { Vector2 } from "../domain/math/Vector2";

const RUNWAY_COLOR = 0x6b7280;
const SELECTED_RUNWAY_COLOR = 0x4ade80;
const CENTRELINE_COLOR = 0xc4c9d1;
const HIGHLIGHT_COLOR = 0xffd166;
const LANDING_ARROW_COLOR = 0x93c5fd;
const LANDING_ARROW_SIZE = 14;
const INTERCEPT_TICK_LENGTH = 22;
const DASH = 8;
const GAP = 6;

/** Static map drawing for one airfield: runway strips and extended centrelines. */
export class AirfieldView extends Container {
  private readonly highlight = new Graphics();
  private readonly runwayGraphics: ReadonlyMap<Runway, Graphics>;
  private readonly landingHeading: number;

  constructor(public readonly airfield: Airfield, landingHeading: number) {
    super();
    this.landingHeading = landingHeading;

    const { x, y } = airfield.position;
    this.highlight
      .circle(x, y, config.airfield.clearanceMouseDistance)
      .fill({ color: HIGHLIGHT_COLOR, alpha: 0.12 })
      .stroke({ width: 1, color: HIGHLIGHT_COLOR, alpha: 0.4 });
    this.highlight.visible = false;
    this.addChild(this.highlight);

    const runwayGraphics = new Map<Runway, Graphics>();
    for (const runway of airfield.runways) {
      const graphics = new Graphics();
      runwayGraphics.set(runway, graphics);
      this.addChild(graphics);
    }
    this.runwayGraphics = runwayGraphics;
    this.redraw(null);
    this.addChild(this.drawLandingArrow(airfield.position, landingHeading));
  }

  /** Small filled chevron at the airfield, pointing in the active landing direction. */
  private drawLandingArrow(at: Vector2, heading: number): Graphics {
    const dir = headingToVector(heading);
    const tip = at.add(dir.scale(LANDING_ARROW_SIZE));
    const base = at.sub(dir.scale(LANDING_ARROW_SIZE * 0.35));
    const wing = new Vector2(-dir.y, dir.x).scale(LANDING_ARROW_SIZE * 0.5);
    return new Graphics()
      .poly(
        [tip.x, tip.y, base.x + wing.x, base.y + wing.y, base.x - wing.x, base.y - wing.y],
        true,
      )
      .fill({ color: LANDING_ARROW_COLOR, alpha: 0.95 });
  }

  /** Toggle the "close enough to clear a landing" glow, and colour the selected runway. */
  setHover(runway: Runway | null): void {
    this.highlight.visible = runway !== null;
    this.redraw(runway);
  }

  private redraw(selected: Runway | null): void {
    for (const [runway, graphics] of this.runwayGraphics) {
      graphics.clear();
      this.drawRunway(graphics, runway, runway === selected);
    }
  }

  private drawRunway(g: Graphics, runway: Runway, selected: boolean): void {
    const [a, b] = runway.ends(this.airfield.position);
    const extension = headingToVector(runway.orientation).scale(
      nmToWorld(config.airfield.centrelineExtensionNm),
    );
    const beyondA = a.sub(extension);
    const beyondB = b.add(extension);

    g.moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({
        width: config.airfield.runwayWidth,
        color: selected ? SELECTED_RUNWAY_COLOR : RUNWAY_COLOR,
        cap: "butt",
      });

    g.moveTo(a.x, a.y)
      .lineTo(b.x, b.y)
      .stroke({ width: 1, color: CENTRELINE_COLOR, cap: "butt" });

    this.drawDashed(g, beyondA, a);
    this.drawDashed(g, b, beyondB);
    this.drawInterceptTicks(g, runway);
  }

  /** Short ±interceptConeDeg ticks at the final-approach point (outer sides for parallels). */
  private drawInterceptTicks(g: Graphics, runway: Runway): void {
    const side = this.airfield.parallelSide(runway, this.landingHeading);
    if (side === "C") return;

    const threshold = runway.threshold(this.airfield.position, this.landingHeading);
    const inbound = headingToVector(this.landingHeading);
    const fa = threshold.sub(inbound.scale(nmToWorld(config.aircraft.finalApproachNm)));
    const cone = config.aircraft.interceptConeDeg;
    // Outbound from FA: left of inbound course is +cone from reciprocal, right is −cone.
    if (side === null || side === "L") {
      this.drawTick(g, fa, normalizeDeg(this.landingHeading + 180 + cone));
    }
    if (side === null || side === "R") {
      this.drawTick(g, fa, normalizeDeg(this.landingHeading + 180 - cone));
    }
  }

  private drawTick(g: Graphics, from: Vector2, heading: number): void {
    const tip = from.add(headingToVector(heading).scale(INTERCEPT_TICK_LENGTH));
    g.moveTo(from.x, from.y)
      .lineTo(tip.x, tip.y)
      .stroke({ width: 1, color: CENTRELINE_COLOR, cap: "butt" });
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
