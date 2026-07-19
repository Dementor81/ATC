export type TurnDirection = "left" | "right";

function formatHeading(heading: number): string {
  return String(Math.round(heading)).padStart(3, "0");
}

/** ATC turn clearance: "LH123, turn left to a heading of 270". */
export function atcTurnClearance(
  callsign: string,
  direction: TurnDirection,
  heading: number,
): string {
  return `${callsign}, turn ${direction} heading ${formatHeading(heading)}`;
}

/** Pilot readback: "Turning left, heading 270, LH123". */
export function pilotTurnReadback(
  callsign: string,
  direction: TurnDirection,
  heading: number,
): string {
  return `Turning ${direction}, heading ${formatHeading(heading)}, ${callsign}`;
}
