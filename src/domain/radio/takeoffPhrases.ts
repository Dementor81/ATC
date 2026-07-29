/** ATC takeoff clearance: "LH123, RWY 27 cleared for takeoff". */
export function atcTakeoffClearance(callsign: string, runway: string): string {
  return `${callsign}, RWY ${runway} cleared for takeoff`;
}

/** Pilot readback: "RWY 27 cleared for takeoff, LH123". */
export function pilotTakeoffReadback(callsign: string, runway: string): string {
  return `RWY ${runway} cleared for takeoff, ${callsign}`;
}
