import { config, nmToWorld } from "../config";
import { Aircraft, type AircraftPhase } from "./Aircraft";
import { Airfield } from "./Airfield";
import { AIRFIELDS } from "./airfields";
import { makeFlightIdentity, pickAirline } from "./airlines";
import type { Destination } from "./Destination";
import { DESTINATIONS } from "./destinations";
import { Edge } from "./Edge";
import type { GameEventBus } from "./events/GameEvents";
import type { NavTarget } from "./NavTarget";
import type { Runway } from "./Runway";
import { normalizeDeg, shortestDelta, turnDirection } from "./math/angles";
import { Vector2 } from "./math/Vector2";

/** A pair of aircraft that are closer than the minimum separation. */
export type Conflict = readonly [Aircraft, Aircraft];

export type RunwayHit = { airfield: Airfield; runway: Runway };

/** Airfield and runway the mouse is currently close enough to for a landing clearance. */
export type ClearanceHover = { airfield: Airfield; runway: Runway };

const SPAWN_ATTEMPTS = 24;

type Segment = readonly [number, number];

/** Holds all active aircraft and runs the world simulation and detection. */
export class Airspace {
  private readonly aircraft: Aircraft[] = [];
  private _selected: Aircraft | null = null;
  private _clearanceHover: ClearanceHover | null = null;
  private _handledCount = 0;
  private _misledCount = 0;
  private _closeCallCount = 0;
  private _collisionCount = 0;
  private _conflicts: Conflict[] = [];
  private readonly closeCallPairs = new Set<string>();
  private readonly collisionPairs = new Set<string>();
  private spawnTimer = 0;
  private nextId = 1;
  /** Wind direction the wind is FROM, degrees. */
  readonly windFromDeg: number = Math.random() * 360;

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

  /** Airfield/runway currently highlighted because the mouse is close enough to clear a landing. */
  get clearanceHover(): ClearanceHover | null {
    return this._clearanceHover;
  }

  setClearanceHover(hover: ClearanceHover | null): void {
    this._clearanceHover = hover;
  }

  select(aircraft: Aircraft): void {
    if (!aircraft.isAirborne) return;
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
    if (!aircraft.isAirborne) return;
    const direction = turnDirection(aircraft.heading, heading);
    if (direction === null) return;
    const target = normalizeDeg(heading);
    aircraft.setTargetHeading(target);
    this.bus.emit("aircraftHeadingChanged", { aircraft, heading: target, direction });
  }

  /** Attempt a landing clearance onto `runway`, approaching in the player's drag direction. */
  commandLandingClearance(
    aircraft: Aircraft,
    airfield: Airfield,
    runway: Runway,
    dragHeading: number,
  ): void {
    if (!aircraft.isAirborne) return;
    const inboundHeading = runway.closestHeading(dragHeading);

    const threshold = runway.threshold(airfield.position, inboundHeading);
    const distance = aircraft.position.distanceTo(threshold);
    const headingOff = Math.abs(shortestDelta(aircraft.heading, inboundHeading));

    const withinCone = headingOff <= config.aircraft.interceptConeDeg;
    const withinRange =
      distance >= nmToWorld(config.aircraft.finalApproachNm) &&
      distance <= nmToWorld(config.aircraft.maxClearanceNm);
    const accepted = withinCone && withinRange;

    const runwayDesignator = airfield.runwayDesignator(runway, inboundHeading);
    this.bus.emit("aircraftLandingCleared", { aircraft, runwayDesignator, accepted });
    if (accepted) aircraft.clearToLand(runway, airfield.position, inboundHeading);
  }

  /** Nearest airfield within clearance-hover distance of a world point, or null. */
  findAirfieldNear(point: Vector2): Airfield | null {
    let best: Airfield | null = null;
    let bestDistance: number = config.airfield.clearanceMouseDistance;
    for (const airfield of AIRFIELDS) {
      const distance = airfield.position.distanceTo(point);
      if (distance <= bestDistance) {
        bestDistance = distance;
        best = airfield;
      }
    }
    return best;
  }

  /** Runway of an airfield physically closest to a world point. */
  nearestRunway(airfield: Airfield, point: Vector2): Runway | null {
    let best: Runway | null = null;
    let bestDistance = Infinity;
    for (const runway of airfield.runways) {
      const distance = runway.distanceToPoint(airfield.position, point);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = runway;
      }
    }
    return best;
  }

  /** Place opening traffic already en route (interior, spaced, clear of edges/VORs). */
  seedInitial(): void {
    this.seedWaitingAtAirfield();
    for (let i = 0; i < config.spawn.minActive; i++) {
      if (!this.spawnInterior()) break;
    }
    this.spawnTimer = 0;
  }

  /** Park departures in the hold row at the first airfield. */
  private seedWaitingAtAirfield(): void {
    const airfield = AIRFIELDS[0];
    if (!airfield) return;
    for (let i = 0; i < config.spawn.waitingAtAirfield; i++) {
      this.addAircraft(airfield.position, 0, this.randomDepartureDestination(), "waiting");
    }
    this.layoutHoldRow();
  }

  /** Arrange waiting aircraft in a row south of the primary airfield. */
  layoutHoldRow(): void {
    const airfield = AIRFIELDS[0];
    if (!airfield) return;
    const waiting = this.aircraft.filter((a) => a.isWaiting);
    const { holdRowSpacing, holdRowOffsetY } = config.airfield;
    const startX = airfield.position.x - ((waiting.length - 1) * holdRowSpacing) / 2;
    const y = airfield.position.y + holdRowOffsetY;
    waiting.forEach((aircraft, i) => {
      aircraft.setPosition(new Vector2(startX + i * holdRowSpacing, y));
    });
  }

  /** Place a waiting aircraft on a runway for departure (wind picks the end). */
  lineUp(aircraft: Aircraft, airfield: Airfield, runway: Runway): void {
    if (!aircraft.isWaiting) return;
    const heading = runway.takeoffHeading(this.windFromDeg);
    const threshold = runway.threshold(airfield.position, heading);
    const runwayDesignator = airfield.runwayDesignator(runway, heading);
    aircraft.lineUp(threshold, heading);
    this.bus.emit("aircraftTakeoffCleared", { aircraft, runwayDesignator });
    this.layoutHoldRow();
  }

  /** Nearest runway under a world point, or null if outside drop tolerance. */
  findRunwayAt(point: Vector2): RunwayHit | null {
    let best: RunwayHit | null = null;
    let bestDistance: number = config.airfield.runwayDropSlop;
    for (const airfield of AIRFIELDS) {
      for (const runway of airfield.runways) {
        const distance = runway.distanceToPoint(airfield.position, point);
        if (distance <= bestDistance) {
          bestDistance = distance;
          best = { airfield, runway };
        }
      }
    }
    return best;
  }

  update(dtSeconds: number): void {
    this.spawnTimer += dtSeconds;
    if (this.spawnTimer >= config.spawn.intervalSeconds) {
      this.spawnTimer = 0;
      this.trySpawn();
    }

    for (const aircraft of this.aircraft) aircraft.update(dtSeconds);

    this.removeArrivedAndStrayed();
    this.detectConflicts();
  }

  /**
   * Spawn chance each interval: certain below minActive, then falls off sharply
   * toward zero as the count approaches maxActive.
   */
  private spawnProbability(): number {
    const n = this.aircraft.filter((a) => !a.isWaiting).length;
    const { minActive, maxActive } = config.spawn;
    if (n >= maxActive) return 0;
    if (n < minActive) return 1;
    const t = (n - minActive) / (maxActive - minActive);
    return (1 - t) ** 4;
  }

  /** Periodic spawn: in-flight or airport waiting (random), with fallback. */
  private trySpawn(): void {
    if (Math.random() >= this.spawnProbability()) return;

    const airborne = this.aircraft.filter((a) => !a.isWaiting).length;
    // Prefer airborne traffic until the minimum is met.
    const wantAirport =
      airborne >= config.spawn.minActive && Math.random() < config.spawn.airportChance;

    if (wantAirport) {
      if (this.spawnWaiting()) return;
      this.spawnAtEdge();
      return;
    }
    if (this.spawnAtEdge()) return;
    this.spawnWaiting();
  }

  private spawnWaiting(): boolean {
    const airfield = AIRFIELDS[0];
    if (!airfield) return false;
    const waiting = this.aircraft.filter((a) => a.isWaiting).length;
    if (waiting >= config.spawn.maxWaiting) return false;

    this.addAircraft(airfield.position, 0, this.randomDepartureDestination(), "waiting");
    this.layoutHoldRow();
    return true;
  }

  private spawnAtEdge(): boolean {
    for (let attempt = 0; attempt < SPAWN_ATTEMPTS; attempt++) {
      const entryEdge = this.randomEdge();
      const position = this.randomClearPointOnEdge(entryEdge);
      if (!position) continue;

      this.addAircraft(
        position,
        this.randomInwardHeading(entryEdge),
        this.pickInboundDestination(() => this.randomDestinationAwayFrom(entryEdge)),
      );
      return true;
    }
    return false;
  }

  private spawnInterior(): boolean {
    for (let attempt = 0; attempt < SPAWN_ATTEMPTS; attempt++) {
      const position = this.randomClearInteriorPoint();
      if (!position) continue;

      const destination = this.pickInboundDestination(() => this.randomDestination());
      const heading = Math.random() * 360;
      this.addAircraft(position, heading, destination);
      return true;
    }
    return false;
  }

  /** Bound for the airport with the configured chance, otherwise a random VOR. */
  private pickInboundDestination(pickVor: () => Destination): NavTarget {
    const airfield = AIRFIELDS[0];
    if (airfield && Math.random() < config.spawn.airportDestinationChance) return airfield;
    return pickVor();
  }

  private addAircraft(
    position: Vector2,
    heading: number,
    destination: NavTarget,
    phase: AircraftPhase = "airborne",
  ): void {
    const { callsign, spokenCallsign, language } = makeFlightIdentity(pickAirline());
    const aircraft = new Aircraft(
      String(this.nextId++),
      callsign,
      spokenCallsign,
      language,
      position,
      heading,
      destination,
      config.aircraft.speed,
      config.aircraft.turnRate,
      phase,
    );
    this.aircraft.push(aircraft);
    this.bus.emit("aircraftSpawned", { aircraft });
  }

  private removeArrivedAndStrayed(): void {
    const { width, height } = config.world;
    for (let i = this.aircraft.length - 1; i >= 0; i--) {
      const aircraft = this.aircraft[i];
      if (aircraft.isWaiting) continue;

      if (aircraft.hasLanded) {
        this.aircraft.splice(i, 1);
        if (this._selected === aircraft) this.deselect();
        this._handledCount++;
        this.bus.emit("aircraftLanded", { aircraft });
        this.bus.emit("aircraftRemoved", { aircraft });
        continue;
      }

      const p = aircraft.position;
      const strayed = p.x <= 0 || p.y <= 0 || p.x >= width || p.y >= height;
      // Airport-bound aircraft can only finish by landing, not by mere proximity.
      const boundForAirport = aircraft.destination instanceof Airfield;
      const arrived =
        !boundForAirport && aircraft.hasReachedDestination(config.aircraft.destinationRadius);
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
      const a = this.aircraft[i];
      if (!a.isAirborne) continue;
      for (let j = i + 1; j < this.aircraft.length; j++) {
        const b = this.aircraft[j];
        if (!b.isAirborne) continue;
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

  private randomEdge(): Edge {
    return Math.floor(Math.random() * 4) as Edge;
  }

  private randomDestinationAwayFrom(entryEdge: Edge): Destination {
    const options = DESTINATIONS.filter((d) => d.edge !== entryEdge);
    return options[Math.floor(Math.random() * options.length)];
  }

  private randomDestination(): Destination {
    return DESTINATIONS[Math.floor(Math.random() * DESTINATIONS.length)];
  }

  /** Prefer a VOR not already assigned to another waiting departure. */
  private randomDepartureDestination(): Destination {
    const used = new Set(
      this.aircraft.filter((a) => a.isWaiting).map((a) => a.destination.name),
    );
    const free = DESTINATIONS.filter((d) => !used.has(d.name));
    const pool = free.length > 0 ? free : DESTINATIONS;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  private randomClearInteriorPoint(): Vector2 | null {
    const { width, height } = config.world;
    const margin = config.spawn.minSeparation;
    const min = config.spawn.minSeparation;
    for (let attempt = 0; attempt < SPAWN_ATTEMPTS; attempt++) {
      const point = new Vector2(
        margin + Math.random() * (width - 2 * margin),
        margin + Math.random() * (height - 2 * margin),
      );
      if (this.aircraft.some((a) => !a.isWaiting && a.position.distanceTo(point) < min)) continue;
      if (DESTINATIONS.some((d) => d.position.distanceTo(point) < min)) continue;
      return point;
    }
    return null;
  }

  /**
   * Uniform pick along the clear parts of an edge (away from VORs and other aircraft).
   * Avoids rejection-sampling bias that clustered spawns in the same gaps.
   */
  private randomClearPointOnEdge(edge: Edge): Vector2 | null {
    const segments = this.clearSegments(edge);
    if (segments.length === 0) return null;

    let total = 0;
    for (const [a, b] of segments) total += b - a;
    let pick = Math.random() * total;
    for (const [a, b] of segments) {
      const length = b - a;
      if (pick <= length) return this.pointOnEdgeAt(edge, a + pick);
      pick -= length;
    }
    const last = segments[segments.length - 1];
    return this.pointOnEdgeAt(edge, last[1]);
  }

  private clearSegments(edge: Edge): Segment[] {
    const { width, height } = config.world;
    const inset = config.spawn.edgeInset;
    const min = config.spawn.minSeparation;
    const maxT = edge === Edge.Top || edge === Edge.Bottom ? width : height;
    const range: Segment = [inset, maxT - inset];

    const blocked: Segment[] = [];
    for (const destination of DESTINATIONS) {
      const hole = this.blockedInterval(edge, destination.position, min, range);
      if (hole) blocked.push(hole);
    }
    for (const aircraft of this.aircraft) {
      if (aircraft.isWaiting) continue;
      const hole = this.blockedInterval(edge, aircraft.position, min, range);
      if (hole) blocked.push(hole);
    }

    return this.subtractSegments(range, blocked);
  }

  /** Interval of edge parameter t where distance to obstacle is below min. */
  private blockedInterval(
    edge: Edge,
    obstacle: Vector2,
    min: number,
    range: Segment,
  ): Segment | null {
    const [lo, hi] = range;
    let center: number;
    let offset: number;
    switch (edge) {
      case Edge.Top:
        center = obstacle.x;
        offset = obstacle.y;
        break;
      case Edge.Bottom:
        center = obstacle.x;
        offset = config.world.height - obstacle.y;
        break;
      case Edge.Left:
        center = obstacle.y;
        offset = obstacle.x;
        break;
      case Edge.Right:
        center = obstacle.y;
        offset = config.world.width - obstacle.x;
        break;
    }

    const halfSq = min * min - offset * offset;
    if (halfSq <= 0) return null;
    const half = Math.sqrt(halfSq);
    const start = Math.max(lo, center - half);
    const end = Math.min(hi, center + half);
    return start < end ? [start, end] : null;
  }

  private subtractSegments(range: Segment, blocked: Segment[]): Segment[] {
    let open: Segment[] = [range];
    for (const [b0, b1] of blocked) {
      const next: Segment[] = [];
      for (const [a0, a1] of open) {
        if (b1 <= a0 || b0 >= a1) {
          next.push([a0, a1]);
          continue;
        }
        if (b0 > a0) next.push([a0, Math.min(b0, a1)]);
        if (b1 < a1) next.push([Math.max(b1, a0), a1]);
      }
      open = next.filter(([a, b]) => b - a > 1);
    }
    return open;
  }

  private pointOnEdgeAt(edge: Edge, t: number): Vector2 {
    const { width, height } = config.world;
    switch (edge) {
      case Edge.Top:
        return new Vector2(t, 0);
      case Edge.Right:
        return new Vector2(width, t);
      case Edge.Bottom:
        return new Vector2(t, height);
      case Edge.Left:
        return new Vector2(0, t);
    }
  }

  /** Uniform random heading in the inward cone for the entry edge. */
  private randomInwardHeading(edge: Edge): number {
    const margin = config.spawn.headingMarginDeg;
    const span = 180 - 2 * margin;
    const offset = Math.random() * span;
    switch (edge) {
      case Edge.Top:
        return normalizeDeg(90 + margin + offset);
      case Edge.Right:
        return normalizeDeg(180 + margin + offset);
      case Edge.Bottom:
        return normalizeDeg(270 + margin + offset);
      case Edge.Left:
        return normalizeDeg(margin + offset);
    }
  }
}
