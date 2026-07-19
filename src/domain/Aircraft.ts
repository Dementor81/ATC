import { config, nmToWorld } from "../config";
import type { Destination } from "./Destination";
import { headingToVector, normalizeDeg, turnToward } from "./math/angles";
import { Vector2 } from "./math/Vector2";

/** Flight phase. Landing is not modeled yet. */
export type AircraftPhase = "waiting" | "linedUp" | "climbing" | "airborne";

/** A single aeroplane. Flies its current heading, turning slowly toward its target. */
export class Aircraft {
  private _position: Vector2;
  private _heading: number;
  private _targetHeading: number;
  private _phase: AircraftPhase;
  private pendingHeading: number | null = null;
  private reactionTimer = 0;
  private departureTimer = 0;
  private climbDistance = 0;
  private _currentSpeed = 0;

  constructor(
    public readonly id: string,
    public readonly callsign: string,
    public readonly spokenCallsign: string,
    public readonly language: string,
    position: Vector2,
    heading: number,
    public readonly destination: Destination,
    public readonly speed: number,
    public readonly turnRate: number,
    phase: AircraftPhase = "airborne",
  ) {
    this._position = position;
    this._heading = normalizeDeg(heading);
    this._targetHeading = this._heading;
    this._phase = phase;
    this._currentSpeed = phase === "airborne" ? speed : 0;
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

  get phase(): AircraftPhase {
    return this._phase;
  }

  get isAirborne(): boolean {
    return this._phase === "airborne";
  }

  get isWaiting(): boolean {
    return this._phase === "waiting";
  }

  /** 0 at liftoff, 1 at full climb distance (also 0 while waiting / lined up). */
  get altitudeProgress(): number {
    if (this._phase === "airborne") return 1;
    if (this._phase !== "climbing") return 0;
    return Math.min(1, this.climbDistance / nmToWorld(config.aircraft.climbDistanceNm));
  }

  setPosition(position: Vector2): void {
    this._position = position;
  }

  /** Place on a runway threshold for departure. */
  lineUp(position: Vector2, takeoffHeading: number): void {
    if (this._phase !== "waiting") return;
    this._position = position;
    this._heading = normalizeDeg(takeoffHeading);
    this._targetHeading = this._heading;
    this._phase = "linedUp";
    this.departureTimer = config.aircraft.departureHoldSeconds;
    this._currentSpeed = 0;
    this.climbDistance = 0;
    this.pendingHeading = null;
  }

  /** Queue a new heading; the turn starts after the pilot reaction delay. */
  setTargetHeading(heading: number): void {
    if (!this.isAirborne) return;
    this.pendingHeading = normalizeDeg(heading);
    this.reactionTimer = config.aircraft.reactionTimeSeconds;
  }

  /** Advance one step according to phase. */
  update(dtSeconds: number): void {
    switch (this._phase) {
      case "waiting":
        return;
      case "linedUp":
        this.updateLinedUp(dtSeconds);
        return;
      case "climbing":
        this.updateClimbing(dtSeconds);
        return;
      case "airborne":
        this.updateAirborne(dtSeconds);
        return;
    }
  }

  private updateLinedUp(dtSeconds: number): void {
    const hold = config.aircraft.departureHoldSeconds;
    this.departureTimer -= dtSeconds;
    const elapsed = hold - Math.max(0, this.departureTimer);
    this._currentSpeed = this.speed * Math.min(1, elapsed / hold);

    const step = headingToVector(this._heading).scale(this._currentSpeed * dtSeconds);
    this._position = this._position.add(step);

    if (this.departureTimer <= 0) {
      this._phase = "climbing";
      this._currentSpeed = this.speed;
      this.climbDistance = 0;
    }
  }

  private updateClimbing(dtSeconds: number): void {
    const step = headingToVector(this._heading).scale(this.speed * dtSeconds);
    this._position = this._position.add(step);
    this.climbDistance += step.length;
    if (this.climbDistance >= nmToWorld(config.aircraft.climbDistanceNm)) {
      this._phase = "airborne";
      this._targetHeading = this._heading;
    }
  }

  private updateAirborne(dtSeconds: number): void {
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
    if (!this.isAirborne) return false;
    return this._position.distanceTo(this.destination.position) <= radius;
  }
}
