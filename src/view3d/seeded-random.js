/**
 * Seeded random numbers, so props scattered by position (rubble, webs...) stay put between rebuilds.
 * Returns a function giving the next number in [0, 1) each call.
 */
export function seededRandom(seed) {
  let s = seed;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 2246822507);
    s = Math.imul(s ^ (s >>> 13), 3266489909);
    return ((s ^= s >>> 16) >>> 0) / 4294967296;
  };
}
