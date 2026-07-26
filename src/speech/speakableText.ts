const DIGITS = [
  "zero",
  "one",
  "two",
  "tree",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine a",
] as const;

/** Runway side suffix, spoken in full (display text stays as the letter). */
const RUNWAY_SIDE: Record<string, string> = { L: "left", C: "centre", R: "right" };

/** Expand digits (and a trailing runway side letter) to spoken English words for TTS. */
export function speakableText(text: string): string {
  return text
    .replace(/\bRWY\b/g, "runway")
    .replace(
      /(\d+)([LCR])?/g,
      (_match, digits: string, side?: string) =>
        ` ${[...digits].map((d) => DIGITS[Number(d)]).join(" ")}${side ? ` ${RUNWAY_SIDE[side]}` : ""} `,
    )
    .replace(/\s+/g, " ")
    .trim();
}
