import { Vector2 } from "./Vector2";

/**
 * Heading helpers. Headings use the aviation convention: degrees in [0, 360),
 * 0 = north (up, -y), increasing clockwise.
 */

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;

export function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/** Round a heading to the nearest multiple of `step` degrees (default 5°). */
export function roundHeading(deg: number, step = 5): number {
  return normalizeDeg(Math.round(deg / step) * step);
}

/** Signed shortest angular difference from `from` to `to`, in (-180, 180]. */
export function shortestDelta(from: number, to: number): number {
  return normalizeDeg(to - from + 180) - 180;
}

/** Shortest-turn direction from `from` to `to`, or null if already on heading. */
export function turnDirection(from: number, to: number): "left" | "right" | null {
  const delta = shortestDelta(from, to);
  if (Math.abs(delta) < 1e-6) return null;
  return delta < 0 ? "left" : "right";
}

/** Turn `current` toward `target` by at most `maxStep` degrees. */
export function turnToward(current: number, target: number, maxStep: number): number {
  const delta = shortestDelta(current, target);
  if (Math.abs(delta) <= maxStep) return normalizeDeg(target);
  return normalizeDeg(current + Math.sign(delta) * maxStep);
}

/** Unit direction vector for a heading. */
export function headingToVector(deg: number): Vector2 {
  const rad = deg * DEG_TO_RAD;
  return new Vector2(Math.sin(rad), -Math.cos(rad));
}

/** Heading (degrees) pointing along the given vector. */
export function vectorToHeading(v: Vector2): number {
  return normalizeDeg(Math.atan2(v.x, -v.y) * RAD_TO_DEG);
}
