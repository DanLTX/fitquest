// Body maths for the stats tiles. Averages, so shown as estimates.
export const STEP_M = 0.75;        // average stride, metres
export const KCAL_PER_STEP = 0.04; // average adult, brisk walk

export const km = (steps) => (steps * STEP_M) / 1000;
export const kcal = (steps) => steps * KCAL_PER_STEP;
export const minutes = (steps) => steps / 100; // ~100 steps a minute at a brisk pace

export const fmt = (n, d = 0) =>
  Number(n).toLocaleString("en-MY", { maximumFractionDigits: d, minimumFractionDigits: d });
