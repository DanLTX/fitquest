// true = skip the "must be inside a park" geofence so you can demo indoors,
// and blend clearly labelled demo residents into the Township Cup and map.
export const DEMO_MODE = true;

// Exercise reps converted to step-equivalent effort
export const REP_VALUE = { squat: 10, pushup: 15 };

export const effort = (a) =>
  a.type === "steps" ? a.value : (REP_VALUE[a.type] ?? 0) * a.value;

// Score is effort vs personal baseline, capped at 200 so nobody runs away
export const dailyScore = (total, baseline) =>
  Math.round(Math.min(total / Math.max(baseline, 1), 2) * 100);

export const leagueFor = (avgSteps) =>
  avgSteps < 4000 ? "bronze" : avgSteps < 8000 ? "silver" : "gold";

// 5000 effort = 100 points
export const pointsFor = (total) => Math.round(total / 50);

// Points for a community safety report
export const REPORT_POINTS = 10;

const sum = (acts, type) =>
  acts.filter((a) => a.type === type && !a.flagged).reduce((s, a) => s + a.value, 0);

export const MISSIONS = [
  { id: "walk2k", title: "Walk 2,000 steps", icon: "route", goal: 2000, points: 20, measure: (a) => sum(a, "steps") },
  { id: "squat20", title: "Do 20 squats", icon: "squat", goal: 20, points: 15, measure: (a) => sum(a, "squat") },
  { id: "pushup10", title: "Do 10 push-ups", icon: "pushup", goal: 10, points: 15, measure: (a) => sum(a, "pushup") },
  { id: "cheer3", title: "Cheer 3 neighbours", icon: "heart", goal: 3, points: 10, measure: (_a, x) => x.cheers ?? 0 },
  { id: "join1", title: "Join a group walk", icon: "users", goal: 1, points: 15, measure: (_a, x) => x.joins ?? 0 },
];

export const startOfDay = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
};
