/** ATC landing clearance: "LH123, cleared to land RWY 27". */
export function atcLandingClearance(callsign: string, runway: string): string {
  return `${callsign}, cleared to land RWY ${runway}`;
}

/** Pilot readback: "Cleared to land RWY 27, LH123". */
export function pilotLandingReadback(callsign: string, runway: string): string {
  return `Cleared to land RWY ${runway}, ${callsign}`;
}

/** Pilot response when the clearance can't be complied with. */
export function pilotUnableToComply(callsign: string): string {
  return `Unable to comply, ${callsign}`;
}
