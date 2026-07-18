import { Container, Graphics, Text } from "pixi.js";
import { config } from "../config";
import type { Destination } from "../domain/Destination";

/** Always-visible marker for one fixed VOR destination. */
export class DestinationView extends Container {
  constructor(public readonly destination: Destination) {
    super();

    const radius = config.aircraft.destinationRadius;
    const marker = new Graphics();
    marker.circle(0, 0, radius).stroke({ width: 2, color: 0x51d88a });
    marker.circle(0, 0, 3).fill({ color: 0x51d88a });

    const label = new Text({
      text: destination.name,
      style: { fill: 0x51d88a, fontSize: 12, fontFamily: "monospace" },
    });
    this.placeLabelInward(label, radius + 4);

    this.addChild(marker, label);
    this.position.set(destination.position.x, destination.position.y);
  }

  /** Keep the VOR ID on the inward side of the marker so it stays on-screen. */
  private placeLabelInward(label: Text, gap: number): void {
    const { width, height } = config.world;
    const { x, y } = this.destination.position;
    const toTop = y;
    const toBottom = height - y;
    const toLeft = x;
    const toRight = width - x;
    const nearest = Math.min(toTop, toBottom, toLeft, toRight);

    if (nearest === toTop) {
      label.anchor.set(0.5, 0);
      label.position.set(0, gap);
    } else if (nearest === toBottom) {
      label.anchor.set(0.5, 1);
      label.position.set(0, -gap);
    } else if (nearest === toLeft) {
      label.anchor.set(0, 0.5);
      label.position.set(gap, 0);
    } else {
      label.anchor.set(1, 0.5);
      label.position.set(-gap, 0);
    }
  }
}
