import { config } from "../config";
import type { Destination } from "./Destination";
import { headingToVector, normalizeDeg, turnToward } from "./math/angles";
import { Vector2 } from "./math/Vector2";

/** A single aeroplane. Flies its current heading, turning slowly toward its target. */
export class Aircraft {
  private _position: Vector2;
  private _heading: number;
  private _targetHeading: number;
  private pendingHeading: number | null = null;
  private reactionTimer = 0;

  constructor(
    public readonly id: string,
    public readonly callsign: string,
    position: Vector2,
    heading: number,
    public readonly destination: Destination,
    public readonly speed: number,
    public readonly turnRate: number,
  ) {
    this._position = position;
    this._heading = normalizeDeg(heading);
    this._targetHeading = this._heading;
  }

  get position(): Vector2 {
    return this._position;
  }

  get heading(): number {
    return this._heading;
  }

  get targetHeading(): number {
    return this._targetHeading;
  }

  /** Queue a new heading; the turn starts after the pilot reaction delay. */
  setTargetHeading(heading: number): void {
    this.pendingHeading = normalizeDeg(heading);
    this.reactionTimer = config.aircraft.reactionTimeSeconds;
  }

  /** Advance one step: apply pending heading after delay, turn, then move. */
  update(dtSeconds: number): void {
    if (this.pendingHeading !== null) {
      this.reactionTimer -= dtSeconds;
      if (this.reactionTimer <= 0) {
        this._targetHeading = this.pendingHeading;
        this.pendingHeading = null;
      }
    }

    this._heading = turnToward(this._heading, this._targetHeading, this.turnRate * dtSeconds);
    const step = headingToVector(this._heading).scale(this.speed * dtSeconds);
    this._position = this._position.add(step);
  }

  hasReachedDestination(radius: number): boolean {
    return this._position.distanceTo(this.destination.position) <= radius;
  }
}
