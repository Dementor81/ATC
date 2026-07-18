import { Container, Graphics, Sprite, Text, Texture } from "pixi.js";
import { config } from "../config";
import type { Aircraft } from "../domain/Aircraft";

const SIZE = 26;
const TRACK_LENGTH = 55;
const LABEL_GAP = SIZE * 0.7;
const EDGE_LABEL_ZONE = 80;

/** Visual representation of one aircraft: icon, callsign, heading track and selection ring. */
export class AircraftView extends Container {
  private readonly sprite: Sprite;
  private readonly track = new Graphics();
  private readonly ring = new Graphics();
  private readonly callsignLabel: Text;

  constructor(
    public readonly aircraft: Aircraft,
    texture: Texture,
  ) {
    super();

    this.sprite = new Sprite(texture);
    this.sprite.anchor.set(0.5);
    this.sprite.setSize(SIZE);
    this.sprite.tint = 0x8fd6ff;

    this.ring.circle(0, 0, SIZE).stroke({ width: 2, color: 0xffd166 });
    this.ring.visible = false;

    this.callsignLabel = new Text({
      text: `${aircraft.callsign}\n${aircraft.destination.name}`,
      style: {
        fill: 0xdfeaf2,
        fontSize: 13,
        fontFamily: "monospace",
        align: "left",
        lineHeight: 16,
      },
    });

    this.addChild(this.track, this.ring, this.sprite, this.callsignLabel);
    this.sync();
  }

  setSelected(selected: boolean): void {
    this.ring.visible = selected;
  }

  /** Pull the latest state from the domain aircraft into the display. */
  sync(): void {
    const { position, heading } = this.aircraft;
    this.position.set(position.x, position.y);
    this.sprite.rotation = (heading * Math.PI) / 180;

    const rad = (heading * Math.PI) / 180;
    this.track
      .clear()
      .moveTo(0, 0)
      .lineTo(Math.sin(rad) * TRACK_LENGTH, -Math.cos(rad) * TRACK_LENGTH)
      .stroke({ width: 1.5, color: 0x3a5a6a });

    this.placeLabel(position.x, position.y);
  }

  /** Prefer the default offset; flip inward when near a world edge. */
  private placeLabel(x: number, y: number): void {
    const { width, height } = config.world;
    let offsetX = LABEL_GAP;
    let offsetY = -LABEL_GAP;
    this.callsignLabel.anchor.set(0, 1);

    if (x > width - EDGE_LABEL_ZONE) {
      offsetX = -LABEL_GAP;
      this.callsignLabel.anchor.x = 1;
    } else if (x < EDGE_LABEL_ZONE) {
      offsetX = LABEL_GAP;
      this.callsignLabel.anchor.x = 0;
    }

    if (y < EDGE_LABEL_ZONE) {
      offsetY = LABEL_GAP;
      this.callsignLabel.anchor.y = 0;
    } else if (y > height - EDGE_LABEL_ZONE) {
      offsetY = -LABEL_GAP;
      this.callsignLabel.anchor.y = 1;
    }

    this.callsignLabel.position.set(offsetX, offsetY);
  }
}
