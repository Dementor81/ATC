import type { Airspace } from "./Airspace";
import type { GameEventBus } from "./events/GameEvents";

/** Owns the game clock and speed multiplier, and steps the airspace. */
export class Simulation {
  private _elapsedSeconds = 0;
  private _speed = 1;

  constructor(
    private readonly airspace: Airspace,
    private readonly bus: GameEventBus,
  ) {}

  get elapsedSeconds(): number {
    return this._elapsedSeconds;
  }

  get speed(): number {
    return this._speed;
  }

  setSpeed(speed: number): void {
    if (speed === this._speed) return;
    this._speed = speed;
    this.bus.emit("simulationSpeedChanged", { speed });
  }

  /** Advance the world by real elapsed time scaled by the current speed. */
  advance(realDtSeconds: number): void {
    if (this._speed === 0) return;
    const dt = realDtSeconds * this._speed;
    this._elapsedSeconds += dt;
    this.airspace.update(dt);
  }
}
