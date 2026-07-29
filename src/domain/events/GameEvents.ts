import type { Aircraft } from "../Aircraft";
import type { EventBus } from "./EventBus";

/** Single source of truth for every event that flows through the game. */
export interface GameEvents {
  aircraftSpawned: { aircraft: Aircraft };
  aircraftRemoved: { aircraft: Aircraft };
  aircraftSelected: { aircraft: Aircraft };
  aircraftDeselected: { aircraft: Aircraft };
  aircraftHeadingChanged: {
    aircraft: Aircraft;
    heading: number;
    direction: "left" | "right";
  };
  aircraftReachedDestination: { aircraft: Aircraft };
  aircraftMisled: { aircraft: Aircraft };
  aircraftLandingCleared: { aircraft: Aircraft; runwayDesignator: string; accepted: boolean };
  aircraftTakeoffCleared: { aircraft: Aircraft; runwayDesignator: string };
  aircraftLanded: { aircraft: Aircraft };
  closeCallDetected: { a: Aircraft; b: Aircraft };
  collisionDetected: { a: Aircraft; b: Aircraft };
  simulationSpeedChanged: { speed: number };
}

export type GameEventBus = EventBus<GameEvents>;
