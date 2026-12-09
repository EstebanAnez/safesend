/**
 * The homepage's two test counts, written down by hand from a real run of this
 * code (never estimated). Update them from a new run, with its date.
 *
 * - unitTests: `npm test`, "Tests N passed".
 * - browserTests: `npm run test:e2e`, "N passed". Tests run twice, on
 *   desktop Chrome and on a Pixel 7, and both runs count (the phone-only ones run once).
 *
 * Last run: 2026-12-09 (branch demo-ready)
 */
export const PROOF = { unitTests: 434, browserTests: 117 } as const;
