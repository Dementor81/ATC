import { Container, FederatedPointerEvent, Graphics } from "pixi.js";
import { config } from "../config";
import type { Aircraft } from "../domain/Aircraft";
import type { Airspace } from "../domain/Airspace";
import { headingToVector, roundHeading, vectorToHeading } from "../domain/math/angles";
import type { Vector2 } from "../domain/math/Vector2";
import type { Camera } from "../render/Camera";

const MIN_DRAG = 12;
const PREVIEW_LENGTH = 120;

/** Translates pointer input into domain commands: select, heading drag, waiting drop. */
export class InputController {
  private headingDrag: Aircraft | null = null;
  private waitingDrag: Aircraft | null = null;
  private pendingHeading: number | null = null;
  private readonly preview = new Graphics();

  constructor(
    stage: Container,
    world: Container,
    private readonly camera: Camera,
    private readonly airspace: Airspace,
  ) {
    world.addChild(this.preview);

    stage.eventMode = "static";
    stage.on("pointerdown", this.onDown);
    stage.on("globalpointermove", this.onMove);
    stage.on("pointerup", this.onUp);
    stage.on("pointerupoutside", this.onUp);
  }

  private onDown = (event: FederatedPointerEvent): void => {
    const world = this.camera.screenToWorld(event.global.x, event.global.y);
    const waiting = this.pickWaiting(world);
    if (waiting) {
      this.airspace.deselect();
      this.waitingDrag = waiting;
      this.headingDrag = null;
      this.pendingHeading = null;
      return;
    }

    const aircraft = this.pickAirborne(world);
    if (aircraft) {
      this.airspace.select(aircraft);
      this.headingDrag = aircraft;
      this.waitingDrag = null;
      this.pendingHeading = null;
    } else {
      this.airspace.deselect();
    }
  };

  private onMove = (event: FederatedPointerEvent): void => {
    const world = this.camera.screenToWorld(event.global.x, event.global.y);
    const airfield = this.airspace.findAirfieldNear(world);
    const runway = airfield ? this.airspace.nearestRunway(airfield, world) : null;
    this.airspace.setClearanceHover(airfield && runway ? { airfield, runway } : null);

    if (this.waitingDrag) {
      this.waitingDrag.setPosition(world);
      return;
    }

    if (!this.headingDrag) return;
    const toPointer = world.sub(this.headingDrag.position);
    if (toPointer.length < MIN_DRAG) {
      this.pendingHeading = null;
      this.preview.clear();
      return;
    }
    this.pendingHeading = roundHeading(vectorToHeading(toPointer));
    this.drawPreview(this.headingDrag, this.pendingHeading);
  };

  private onUp = (event: FederatedPointerEvent): void => {
    if (this.waitingDrag) {
      const world = this.camera.screenToWorld(event.global.x, event.global.y);
      const hit = this.airspace.findRunwayAt(world);
      if (hit) {
        this.airspace.lineUp(this.waitingDrag, hit.airfield, hit.runway);
      } else {
        this.airspace.layoutHoldRow();
      }
      this.waitingDrag = null;
      return;
    }

    if (this.headingDrag && this.pendingHeading !== null) {
      const hover = this.airspace.clearanceHover;
      if (hover) {
        this.airspace.commandLandingClearance(
          this.headingDrag,
          hover.airfield,
          hover.runway,
          this.pendingHeading,
        );
      } else {
        this.airspace.commandHeading(this.headingDrag, this.pendingHeading);
      }
    }
    this.headingDrag = null;
    this.pendingHeading = null;
    this.preview.clear();
  };

  /** Keep the drag preview anchored to the moving aircraft. */
  update(): void {
    if (this.headingDrag && this.pendingHeading !== null) {
      this.drawPreview(this.headingDrag, this.pendingHeading);
    }
  }

  private drawPreview(aircraft: Aircraft, heading: number): void {
    const tip = headingToVector(heading).scale(PREVIEW_LENGTH);
    this.preview
      .clear()
      .moveTo(aircraft.position.x, aircraft.position.y)
      .lineTo(aircraft.position.x + tip.x, aircraft.position.y + tip.y)
      .stroke({ width: 2, color: 0xffd166 });
  }

  private pickWaiting(world: Vector2): Aircraft | null {
    let best: Aircraft | null = null;
    let bestDistance = config.aircraft.waitingSpriteSize * 1.4;
    for (const aircraft of this.airspace.all) {
      if (!aircraft.isWaiting) continue;
      const distance = aircraft.position.distanceTo(world);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = aircraft;
      }
    }
    return best;
  }

  private pickAirborne(world: Vector2): Aircraft | null {
    let best: Aircraft | null = null;
    let bestDistance = config.aircraft.size * 1.7;
    for (const aircraft of this.airspace.all) {
      if (!aircraft.isAirborne) continue;
      const distance = aircraft.position.distanceTo(world);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = aircraft;
      }
    }
    return best;
  }
}
