import { config } from "../config";
import { Aircraft } from "./Aircraft";
import type { Destination } from "./Destination";
import { DESTINATIONS } from "./destinations";
import { Edge } from "./Edge";
import type { GameEventBus } from "./events/GameEvents";
import { normalizeDeg, shortestDelta, vectorToHeading } from "./math/angles";
import { Vector2 } from "./math/Vector2";

/** A pair of aircraft that are closer than the minimum separation. */
export type Conflict = readonly [Aircraft, Aircraft];

const SPAWN_ATTEMPTS = 24;

/** Holds all active aircraft and runs the world simulation and detection. */
export class Airspace {
  private readonly aircraft: Aircraft[] = [];
  private _selected: Aircraft | null = null;
  private _handledCount = 0;
  private _misledCount = 0;
  private _closeCallCount = 0;
  private _collisionCount = 0;
  private _conflicts: Conflict[] = [];
  private readonly closeCallPairs = new Set<string>();
  private readonly collisionPairs = new Set<string>();
  private spawnTimer = 0;
  private nextId = 1;

  constructor(private readonly bus: GameEventBus) {}

  get all(): readonly Aircraft[] {
    return this.aircraft;
  }

  get selected(): Aircraft | null {
    return this._selected;
  }

  get handledCount(): number {
    return this._handledCount;
  }

  get misledCount(): number {
    return this._misledCount;
  }

  get closeCallCount(): number {
    return this._closeCallCount;
  }

  get collisionCount(): number {
    return this._collisionCount;
  }

  get conflicts(): readonly Conflict[] {
    return this._conflicts;
  }

  select(aircraft: Aircraft): void {
    if (this._selected === aircraft) return;
    this.deselect();
    this._selected = aircraft;
    this.bus.emit("aircraftSelected", { aircraft });
  }

  deselect(): void {
    const aircraft = this._selected;
    if (!aircraft) return;
    this._selected = null;
    this.bus.emit("aircraftDeselected", { aircraft });
  }

  commandHeading(aircraft: Aircraft, heading: number): void {
    aircraft.setTargetHeading(heading);
    this.bus.emit("aircraftHeadingChanged", { aircraft });
  }

  update(dtSeconds: number): void {
    this.spawnTimer += dtSeconds;
    if (
      this.spawnTimer >= config.spawn.intervalSeconds &&
      this.aircraft.length < config.spawn.maxActive
    ) {
      this.spawnTimer = 0;
      this.spawn();
    }

    for (const aircraft of this.aircraft) aircraft.update(dtSeconds);

    this.removeArrivedAndStrayed();
    this.detectConflicts();
  }

  private spawn(): void {
    for (let attempt = 0; attempt < SPAWN_ATTEMPTS; attempt++) {
      const entryEdge = this.randomEdge();
      const position = this.pointOnEdge(entryEdge);
      if (!this.isClearSpawn(position)) continue;

      const destination = this.randomDestinationAwayFrom(entryEdge);
      const heading = this.inwardHeading(entryEdge, position, destination.position);

      const aircraft = new Aircraft(
        String(this.nextId++),
        this.randomCallsign(),
        position,
        heading,
        destination,
        config.aircraft.speed,
        config.aircraft.turnRate,
      );
      this.aircraft.push(aircraft);
      this.bus.emit("aircraftSpawned", { aircraft });
      return;
    }
    // Skip this tick if no clear spawn was found.
  }

  private removeArrivedAndStrayed(): void {
    const margin = 120;
    const { width, height } = config.world;
    for (let i = this.aircraft.length - 1; i >= 0; i--) {
      const aircraft = this.aircraft[i];
      const p = aircraft.position;
      const strayed =
        p.x < -margin || p.y < -margin || p.x > width + margin || p.y > height + margin;
      const arrived = aircraft.hasReachedDestination(config.aircraft.destinationRadius);
      if (!arrived && !strayed) continue;

      this.aircraft.splice(i, 1);
      if (this._selected === aircraft) this.deselect();
      if (arrived) {
        this._handledCount++;
        this.bus.emit("aircraftReachedDestination", { aircraft });
      } else {
        this._misledCount++;
        this.bus.emit("aircraftMisled", { aircraft });
      }
      this.bus.emit("aircraftRemoved", { aircraft });
    }
  }

  private detectConflicts(): void {
    const current: Conflict[] = [];
    const activeCloseCalls = new Set<string>();
    const activeCollisions = new Set<string>();

    for (let i = 0; i < this.aircraft.length; i++) {
      for (let j = i + 1; j < this.aircraft.length; j++) {
        const a = this.aircraft[i];
        const b = this.aircraft[j];
        const distance = a.position.distanceTo(b.position);
        if (distance > config.aircraft.separation) continue;

        current.push([a, b]);
        const key = this.pairKey(a, b);

        if (distance <= config.aircraft.collision) {
          activeCollisions.add(key);
          if (!this.collisionPairs.has(key)) {
            this.collisionPairs.add(key);
            this._collisionCount++;
            this.bus.emit("collisionDetected", { a, b });
          }
        } else {
          activeCloseCalls.add(key);
          if (!this.closeCallPairs.has(key)) {
            this.closeCallPairs.add(key);
            this._closeCallCount++;
            this.bus.emit("closeCallDetected", { a, b });
          }
        }
      }
    }

    // Allow the same pair to count again after they separate.
    for (const key of this.closeCallPairs) {
      if (!activeCloseCalls.has(key) && !activeCollisions.has(key)) this.closeCallPairs.delete(key);
    }
    for (const key of this.collisionPairs) {
      if (!activeCollisions.has(key)) this.collisionPairs.delete(key);
    }

    this._conflicts = current;
  }

  private pairKey(a: Aircraft, b: Aircraft): string {
    return a.id < b.id ? `${a.id}|${b.id}` : `${b.id}|${a.id}`;
  }

  private isClearSpawn(point: Vector2): boolean {
    const min = config.spawn.minSeparation;
    if (this.aircraft.some((a) => a.position.distanceTo(point) < min)) return false;
    return DESTINATIONS.every((d) => d.position.distanceTo(point) >= min);
  }

  private randomEdge(): Edge {
    return Math.floor(Math.random() * 4) as Edge;
  }

  private randomDestinationAwayFrom(entryEdge: Edge): Destination {
    const options = DESTINATIONS.filter((d) => d.edge !== entryEdge);
    return options[Math.floor(Math.random() * options.length)];
  }

  /** Point on an edge, inset from corners so traffic doesn't skim adjacent borders. */
  private pointOnEdge(edge: Edge): Vector2 {
    const { width, height } = config.world;
    const inset = config.spawn.edgeInset;
    const x = inset + Math.random() * (width - 2 * inset);
    const y = inset + Math.random() * (height - 2 * inset);
    switch (edge) {
      case Edge.Top:
        return new Vector2(x, 0);
      case Edge.Right:
        return new Vector2(width, y);
      case Edge.Bottom:
        return new Vector2(x, height);
      case Edge.Left:
        return new Vector2(0, y);
    }
  }

  /**
   * Prefer a heading toward the destination, then clamp into the inward cone
   * so the aircraft never starts flying along the entry edge.
   */
  private inwardHeading(edge: Edge, from: Vector2, to: Vector2): number {
    const towardDest = vectorToHeading(to.sub(from));
    const jittered = normalizeDeg(towardDest + (Math.random() - 0.5) * 40);
    return this.clampToInwardCone(edge, jittered);
  }

  private clampToInwardCone(edge: Edge, heading: number): number {
    const margin = config.spawn.headingMarginDeg;
    const [min, max] = this.inwardCone(edge, margin);
    if (min <= max) {
      if (heading >= min && heading <= max) return heading;
      return Math.abs(shortestDelta(heading, min)) <= Math.abs(shortestDelta(heading, max))
        ? min
        : max;
    }
    // Cone wraps across 0° (bottom edge).
    if (heading >= min || heading <= max) return heading;
    return Math.abs(shortestDelta(heading, min)) <= Math.abs(shortestDelta(heading, max))
      ? min
      : max;
  }

  /** Inclusive heading range pointing into the airspace for the given edge. */
  private inwardCone(edge: Edge, margin: number): readonly [number, number] {
    switch (edge) {
      case Edge.Top:
        return [90 + margin, 270 - margin];
      case Edge.Right:
        return [180 + margin, 360 - margin];
      case Edge.Bottom:
        return [270 + margin, 90 - margin];
      case Edge.Left:
        return [margin, 180 - margin];
    }
  }

  private randomCallsign(): string {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const a = letters[Math.floor(Math.random() * letters.length)];
    const b = letters[Math.floor(Math.random() * letters.length)];
    const number = 100 + Math.floor(Math.random() * 900);
    return `${a}${b}${number}`;
  }
}
