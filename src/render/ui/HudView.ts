import { Container, Text } from "pixi.js";
import type { GameEventBus } from "../../domain/events/GameEvents";

/** Top-left heads-up display: time and traffic outcome counters. */
export class HudView extends Container {
  private readonly clock: Text;
  private readonly handled: Text;
  private readonly misled: Text;
  private readonly closeCalls: Text;
  private readonly collisions: Text;

  private handledCount = 0;
  private misledCount = 0;
  private closeCallCount = 0;
  private collisionCount = 0;

  constructor(bus: GameEventBus) {
    super();

    this.clock = this.makeText(0);
    this.handled = this.makeText(28);
    this.misled = this.makeText(52);
    this.closeCalls = this.makeText(76);
    this.collisions = this.makeText(100);
    this.addChild(this.clock, this.handled, this.misled, this.closeCalls, this.collisions);
    this.position.set(16, 14);
    this.refresh();

    bus.on("aircraftReachedDestination", () => {
      this.handledCount++;
      this.refresh();
    });
    bus.on("aircraftLanded", () => {
      this.handledCount++;
      this.refresh();
    });
    bus.on("aircraftMisled", () => {
      this.misledCount++;
      this.refresh();
    });
    bus.on("closeCallDetected", () => {
      this.closeCallCount++;
      this.refresh();
    });
    bus.on("collisionDetected", () => {
      this.collisionCount++;
      this.refresh();
    });
  }

  setElapsed(seconds: number): void {
    const total = Math.floor(seconds);
    const mm = String(Math.floor(total / 60)).padStart(2, "0");
    const ss = String(total % 60).padStart(2, "0");
    this.clock.text = `TIME  ${mm}:${ss}`;
  }

  private refresh(): void {
    this.handled.text = `HANDLED     ${this.handledCount}`;
    this.misled.text = `MISLED      ${this.misledCount}`;
    this.closeCalls.text = `CLOSE CALLS ${this.closeCallCount}`;
    this.collisions.text = `COLLISIONS  ${this.collisionCount}`;
  }

  private makeText(y: number): Text {
    const text = new Text({
      text: "",
      style: { fill: 0xdfeaf2, fontSize: 16, fontFamily: "monospace" },
    });
    text.position.set(0, y);
    return text;
  }
}
