import { Container, FederatedPointerEvent, Graphics, Rectangle, Text } from "pixi.js";

const PANEL_WIDTH = 360;
const PANEL_HEIGHT = 220;
const BUTTON_WIDTH = 180;
const BUTTON_HEIGHT = 44;
const CORNER = 18;
const ACCENT = 0x2a6f97;
const PANEL_FILL = 0x0e161c;
const PANEL_STROKE = 0x3a5a6a;
const TEXT = 0xdfeaf2;
const MUTED = 0x7a9aaa;

/** Full-screen technical overlay with a hard-corner Start button. */
export class MainMenuView extends Container {
  private readonly backdrop = new Graphics();
  private readonly panel = new Graphics();
  private readonly corners = new Graphics();
  private readonly buttonBg = new Graphics();
  private readonly button: Container;
  private readonly title: Text;
  private readonly subtitle: Text;
  private readonly status: Text;
  private readonly onStart: () => void;

  constructor(onStart: () => void) {
    super();
    this.onStart = onStart;
    this.eventMode = "static";
    this.cursor = "default";

    this.title = new Text({
      text: "ATC",
      style: {
        fill: TEXT,
        fontSize: 42,
        fontFamily: "monospace",
        fontWeight: "700",
        letterSpacing: 8,
      },
    });
    this.title.anchor.set(0.5);

    this.subtitle = new Text({
      text: "AIR TRAFFIC CONTROL",
      style: { fill: MUTED, fontSize: 12, fontFamily: "monospace", letterSpacing: 3 },
    });
    this.subtitle.anchor.set(0.5);

    this.status = new Text({
      text: "// AWAITING CLEARANCE",
      style: { fill: ACCENT, fontSize: 11, fontFamily: "monospace", letterSpacing: 1 },
    });
    this.status.anchor.set(0.5);

    this.button = this.buildButton();
    this.addChild(
      this.backdrop,
      this.panel,
      this.corners,
      this.title,
      this.subtitle,
      this.status,
      this.button,
    );
  }

  layout(screenWidth: number, screenHeight: number): void {
    this.hitArea = new Rectangle(0, 0, screenWidth, screenHeight);

    this.backdrop
      .clear()
      .rect(0, 0, screenWidth, screenHeight)
      .fill({ color: 0x05080c, alpha: 0.82 });

    const x = (screenWidth - PANEL_WIDTH) / 2;
    const y = (screenHeight - PANEL_HEIGHT) / 2;
    const cx = screenWidth / 2;
    const cy = screenHeight / 2;

    this.panel
      .clear()
      .rect(x, y, PANEL_WIDTH, PANEL_HEIGHT)
      .fill({ color: PANEL_FILL, alpha: 0.96 })
      .stroke({ width: 1, color: PANEL_STROKE });

    this.drawCorners(x, y);

    this.title.position.set(cx, cy - 48);
    this.subtitle.position.set(cx, cy - 10);
    this.status.position.set(cx, cy + 18);
    this.button.position.set(cx, cy + 62);
  }

  hide(): void {
    this.visible = false;
    this.eventMode = "none";
  }

  private buildButton(): Container {
    const button = new Container();
    button.eventMode = "static";
    button.cursor = "pointer";

    const label = new Text({
      text: "START",
      style: {
        fill: TEXT,
        fontSize: 16,
        fontFamily: "monospace",
        fontWeight: "700",
        letterSpacing: 4,
      },
    });
    label.anchor.set(0.5);

    this.drawButton(false);
    button.addChild(this.buttonBg, label);

    button.on("pointerover", () => this.drawButton(true));
    button.on("pointerout", () => this.drawButton(false));
    button.on("pointerdown", (event: FederatedPointerEvent) => {
      event.stopPropagation();
      this.hide();
      this.onStart();
    });

    return button;
  }

  private drawButton(hover: boolean): void {
    const x = -BUTTON_WIDTH / 2;
    const y = -BUTTON_HEIGHT / 2;
    this.buttonBg
      .clear()
      .rect(x, y, BUTTON_WIDTH, BUTTON_HEIGHT)
      .fill({ color: hover ? ACCENT : 0x16232c })
      .stroke({ width: 1, color: hover ? 0x5aa0c8 : PANEL_STROKE });
  }

  private drawCorners(x: number, y: number): void {
    const g = this.corners;
    g.clear();
    const positions: Array<[number, number, number, number]> = [
      [x, y, 1, 1],
      [x + PANEL_WIDTH, y, -1, 1],
      [x, y + PANEL_HEIGHT, 1, -1],
      [x + PANEL_WIDTH, y + PANEL_HEIGHT, -1, -1],
    ];
    for (const [cx, cy, sx, sy] of positions) {
      g.moveTo(cx, cy + sy * CORNER)
        .lineTo(cx, cy)
        .lineTo(cx + sx * CORNER, cy)
        .stroke({ width: 2, color: ACCENT });
    }
  }
}
