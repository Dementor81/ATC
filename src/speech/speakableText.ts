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

/** Expand digits to spoken English words for TTS (display text stays numeric). */
export function speakableText(text: string): string {
  return text
    .replace(/\d+/g, (run) => ` ${[...run].map((d) => DIGITS[Number(d)]).join(" ")} `)
    .replace(/\s+/g, " ")
    .trim();
}
