/**
 * A small in-process sliding-window counter for cheap abuse, such as guessing
 * discount codes. It is per server instance and resets on restart, which is
 * enough to make guessing slow; it is not a security boundary on its own.
 */
const hits = new Map<string, number[]>()

/** True when `key` already has `max` hits within the window. */
export function tooManyAttempts(key: string, max: number, windowMs: number, now = Date.now()) {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
  if (recent.length) hits.set(key, recent)
  else hits.delete(key)
  return recent.length >= max
}

/** Count one more attempt for `key`. */
export function recordAttempt(key: string, now = Date.now()): void {
  hits.set(key, [...(hits.get(key) ?? []), now])
}
