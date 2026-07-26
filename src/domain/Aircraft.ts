import { config, nmToWorld } from "../config";
import type { NavTarget } from "./NavTarget";
import { headingToVector, normalizeDeg, turnToward } from "./math/angles";
import { Vector2 } from "./math/Vector2";
import type { Runway } from "./Runway";

/** Flight phase. */
export type AircraftPhase = "waiting" | "linedUp" | "climbing" | "airborne" | "final";

/** How close to the centreline (nm) counts as "on the centreline" for descent. */
const CENTRELINE_CAPTURE_NM = 0.3;

/** State kept only while cleared to land and flying the approach. */
type FinalApproach = {
  runway: Runway;
  airfieldPosition: Vector2;
  inboundHeading: number;
  descending: boolean;
  distanceToThreshold: number;
};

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
  private finalApproach: FinalApproach | null = null;

  constructor(
    public readonly id: string,
    public readonly callsign: string,
    public readonly spokenCallsign: string,
    public readonly language: string,
    position: Vector2,
    heading: number,
    public readonly destination: NavTarget,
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

  /** 0 until descent begins, 1 at the runway threshold. */
  get landingProgress(): number {
    if (!this.finalApproach?.descending) return 0;
    const remaining = this.finalApproach.distanceToThreshold;
    return 1 - Math.max(0, Math.min(1, remaining / nmToWorld(config.aircraft.finalApproachNm)));
  }

  /** True once the aircraft has reached the runway threshold. */
  get hasLanded(): boolean {
    if (!this.finalApproach) return false;
    return this.finalApproach.distanceToThreshold <= nmToWorld(config.aircraft.landingToleranceNm);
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

  /** Accept a landing clearance; from now on the aircraft flies its own approach. */
  clearToLand(runway: Runway, airfieldPosition: Vector2, inboundHeading: number): void {
    if (!this.isAirborne) return;
    this._phase = "final";
    this.pendingHeading = null;
    this.finalApproach = {
      runway,
      airfieldPosition,
      inboundHeading: normalizeDeg(inboundHeading),
      descending: false,
      distanceToThreshold: this._position.distanceTo(
        runway.threshold(airfieldPosition, inboundHeading),
      ),
    };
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
      case "final":
        this.updateFinal(dtSeconds);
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

  /** Converge onto the centreline, then track it in to the threshold and descend. */
  private updateFinal(dtSeconds: number): void {
    const approach = this.finalApproach;
    if (!approach) return;

    const offset = approach.runway.centrelineOffset(
      approach.airfieldPosition,
      approach.inboundHeading,
      this._position,
    );
    const maxAngle = config.aircraft.maxInterceptAngleDeg;
    const correction = Math.max(
      -maxAngle,
      Math.min(maxAngle, -(offset / nmToWorld(1)) * maxAngle),
    );
    this._targetHeading = normalizeDeg(approach.inboundHeading + correction);
    this._heading = turnToward(this._heading, this._targetHeading, this.turnRate * dtSeconds);

    const step = headingToVector(this._heading).scale(this.speed * dtSeconds);
    this._position = this._position.add(step);

    const threshold = approach.runway.threshold(approach.airfieldPosition, approach.inboundHeading);
    approach.distanceToThreshold = this._position.distanceTo(threshold);

    if (!approach.descending) {
      const onCentreline = Math.abs(offset) <= nmToWorld(CENTRELINE_CAPTURE_NM);
      const closeEnough = approach.distanceToThreshold <= nmToWorld(config.aircraft.finalApproachNm);
      approach.descending = onCentreline && closeEnough;
    }
  }

  hasReachedDestination(radius: number): boolean {
    if (!this.isAirborne) return false;
    return this._position.distanceTo(this.destination.position) <= radius;
  }
}
