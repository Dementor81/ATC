import { Container, FederatedPointerEvent, Graphics } from "pixi.js";
import type { Aircraft } from "../domain/Aircraft";
import type { Airspace } from "../domain/Airspace";
import { headingToVector, vectorToHeading } from "../domain/math/angles";
import type { Vector2 } from "../domain/math/Vector2";
import type { Camera } from "../render/Camera";

const PICK_RADIUS = 45;
const MIN_DRAG = 12;
const PREVIEW_LENGTH = 120;

/** Translates pointer input into domain commands: select and drag-to-set-heading. */
export class InputController {
  private dragging: Aircraft | null = null;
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
    const aircraft = this.pick(world);
    if (aircraft) {
      this.airspace.select(aircraft);
      this.dragging = aircraft;
      this.pendingHeading = null;
    } else {
      this.airspace.deselect();
    }
  };

  private onMove = (event: FederatedPointerEvent): void => {
    if (!this.dragging) return;
    const world = this.camera.screenToWorld(event.global.x, event.global.y);
    const toPointer = world.sub(this.dragging.position);
    if (toPointer.length < MIN_DRAG) {
      this.pendingHeading = null;
      this.preview.clear();
      return;
    }
    this.pendingHeading = vectorToHeading(toPointer);
    this.drawPreview(this.dragging, this.pendingHeading);
  };

  private onUp = (): void => {
    if (this.dragging && this.pendingHeading !== null) {
      this.airspace.commandHeading(this.dragging, this.pendingHeading);
    }
    this.dragging = null;
    this.pendingHeading = null;
    this.preview.clear();
  };

  /** Keep the drag preview anchored to the moving aircraft. */
  update(): void {
    if (this.dragging && this.pendingHeading !== null) {
      this.drawPreview(this.dragging, this.pendingHeading);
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

  private pick(world: Vector2): Aircraft | null {
    let best: Aircraft | null = null;
    let bestDistance = PICK_RADIUS;
    for (const aircraft of this.airspace.all) {
      const distance = aircraft.position.distanceTo(world);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = aircraft;
      }
    }
    return best;
  }
}
