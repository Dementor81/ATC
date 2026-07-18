import { Container, FederatedPointerEvent, Graphics, Text } from "pixi.js";
import type { GameEventBus } from "../../domain/events/GameEvents";
import type { Simulation } from "../../domain/Simulation";

const BUTTON_WIDTH = 48;
const BUTTON_HEIGHT = 32;
const GAP = 8;

interface SpeedButton {
  speed: number;
  background: Graphics;
}

/** Top-right buttons to pause and change the simulation speed. */
export class SpeedControls extends Container {
  private readonly buttons: SpeedButton[] = [];
  private activeSpeed: number;

  constructor(
    private readonly simulation: Simulation,
    bus: GameEventBus,
  ) {
    super();
    this.activeSpeed = simulation.speed;

    const options: Array<{ label: string; speed: number }> = [
      { label: "II", speed: 0 },
      { label: "1x", speed: 1 },
      { label: "2x", speed: 2 },
      { label: "4x", speed: 4 },
    ];
    options.forEach((option, index) => this.addButton(option.label, option.speed, index));

    bus.on("simulationSpeedChanged", ({ speed }) => {
      this.activeSpeed = speed;
      this.redraw();
    });
    this.redraw();
  }

  layout(screenWidth: number): void {
    const totalWidth = this.buttons.length * BUTTON_WIDTH + (this.buttons.length - 1) * GAP;
    this.position.set(screenWidth - totalWidth - 16, 14);
  }

  private addButton(label: string, speed: number, index: number): void {
    const button = new Container();
    button.position.set(index * (BUTTON_WIDTH + GAP), 0);
    button.eventMode = "static";
    button.cursor = "pointer";

    const background = new Graphics();
    const text = new Text({
      text: label,
      style: { fill: 0xdfeaf2, fontSize: 15, fontFamily: "monospace" },
    });
    text.anchor.set(0.5);
    text.position.set(BUTTON_WIDTH / 2, BUTTON_HEIGHT / 2);

    button.on("pointerdown", (event: FederatedPointerEvent) => {
      event.stopPropagation();
      this.simulation.setSpeed(speed);
    });

    button.addChild(background, text);
    this.addChild(button);
    this.buttons.push({ speed, background });
  }

  private redraw(): void {
    for (const { speed, background } of this.buttons) {
      const active = speed === this.activeSpeed;
      background
        .clear()
        .roundRect(0, 0, BUTTON_WIDTH, BUTTON_HEIGHT, 6)
        .fill({ color: active ? 0x2a6f97 : 0x16232c })
        .stroke({ width: 1, color: 0x3a5a6a });
    }
  }
}
