import csv from "../../airlines.csv";
import type { Airline } from "./Airline";

const LANGUAGE_CODES: Record<string, string> = {
  germany: "de",
  austria: "de",
  "united kingdom": "en",
  "united kindom": "en",
  "united states": "en",
  neatherlands: "nl",
  netherlands: "nl",
  france: "fr",
  italy: "it",
  poland: "pl",
  turkey: "tr",
  taiwan: "zh",
  finland: "fi",
  bulgaria: "bg",
};

function normalizeLanguage(raw: string): string {
  return LANGUAGE_CODES[raw.trim().toLowerCase()] ?? "en";
}

function parseAirlines(source: string): Airline[] {
  const lines = source.trim().split(/\r?\n/).slice(1);
  return lines.map((line) => {
    const [icao, name, callSign, language, probability] = line.split(";");
    return {
      icao: icao.trim(),
      name: name.trim(),
      callSign: callSign.trim(),
      language: normalizeLanguage(language),
      probability: Number(probability),
    };
  });
}

export const AIRLINES: readonly Airline[] = parseAirlines(csv);

const totalWeight = AIRLINES.reduce((sum, a) => sum + a.probability, 0);

/** Pick an airline with probability proportional to its weight. */
export function pickAirline(): Airline {
  let roll = Math.random() * totalWeight;
  for (const airline of AIRLINES) {
    roll -= airline.probability;
    if (roll <= 0) return airline;
  }
  return AIRLINES[AIRLINES.length - 1];
}

export type FlightIdentity = {
  readonly callsign: string;
  readonly spokenCallsign: string;
  readonly language: string;
};

/** ICAO+number for display; telephony call sign+number for radio/TTS. */
export function makeFlightIdentity(airline: Airline): FlightIdentity {
  const number = 100 + Math.floor(Math.random() * 900);
  return {
    callsign: `${airline.icao}${number}`,
    spokenCallsign: `${airline.callSign} ${number}`,
    language: airline.language,
  };
}
