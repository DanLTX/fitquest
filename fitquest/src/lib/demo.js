// Synthetic demo residents so the Township Cup and map are never empty during
// a pitch. Shown only when DEMO_MODE is on, always tagged "Demo" in the UI.
import { TOWNSHIPS } from "./townships";

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const daySeed = () => { const d = new Date(); return d.getFullYear() * 1000 + d.getMonth() * 40 + d.getDate(); };

// Per township: demo active residents and their average daily score.
export function demoTownships() {
  const r = rng(daySeed());
  const hour = new Date().getHours();
  const dayPart = Math.min(1, Math.max(0.25, (hour - 5) / 15)); // ramps up through the day
  return Object.fromEntries(TOWNSHIPS.map((t, i) => {
    const n = Math.round((18 + r() * 40) * (t.id === "elmina" ? 1.6 : 1) * dayPart);
    const avg = Math.round((52 + r() * 46) * dayPart + (i === 0 ? 8 : 0));
    const steps = Math.round(n * avg * 83.7 + r() * 9000);
    return [t.id, { n, avg, steps }];
  }));
}

const NAMES = ["Aina", "Wei Jie", "Priya", "Hafiz", "Mei Ling", "Arjun", "Nurul", "Jason", "Siti", "Kumar", "Farah", "Daniel"];
export function demoResidents(t, league) {
  const r = rng(daySeed() + 7);
  return NAMES.slice(0, 7).map((name, i) => ({
    user_id: "demo-" + i, name, league, demo: true,
    neighbourhood: t.id,
    score: Math.round(40 + r() * 120),
  }));
}

// A few demo hazard pins near real parks, so the map shows what reports look like.
export function demoReports() {
  const r = rng(daySeed() + 3);
  const out = [];
  const cats = ["streetlight", "water", "path", "dogs", "streetlight", "heat"];
  TOWNSHIPS.forEach((t, ti) => {
    const park = t.parks[0];
    const count = t.id === "elmina" ? 4 : 2;
    for (let i = 0; i < count; i++) {
      out.push({
        id: `demo-${t.id}-${i}`, demo: true, kind: "hazard", category: cats[(ti + i) % cats.length], township: t.id,
        lat: park.lat + (r() - 0.5) * 0.012, lng: park.lng + (r() - 0.5) * 0.012,
        note: "Reported on the evening walk",
        created_at: new Date(Date.now() - r() * 864e5 * 3).toISOString(),
      });
    }
  });
  return out;
}

const weekSeed = () => { const d = new Date(); return d.getFullYear() * 100 + Math.floor((d - new Date(d.getFullYear(), 0, 1)) / 6048e5); };

// Park vs Park: this week's demo effort per park, with a captain (top walker).
export function demoParks() {
  const r = rng(weekSeed());
  const dayOfWeek = (new Date().getDay() + 6) % 7 + 1; // Mon = 1 … Sun = 7
  const out = [];
  TOWNSHIPS.forEach((t) => t.parks.forEach((p, i) => {
    const n = Math.round((6 + r() * 26) * (t.id === "elmina" ? 1.5 : 1) * (i === 0 ? 1.3 : 1));
    out.push({
      park: p.name, township: t.id, n, demo: true,
      steps: Math.round(n * (3200 + r() * 4200) * dayOfWeek), // cumulative since Monday
      captain: NAMES[Math.floor(r() * NAMES.length)],
    });
  }));
  return out;
}

const ACTS = [["steps", 4210], ["squat", 40], ["steps", 6830], ["pushup", 25], ["steps", 2950], ["steps", 8120], ["squat", 30], ["steps", 5400]];
// A public feed across every township so the Social tab is never empty in a pitch.
export function demoFeed() {
  const r = rng(daySeed() + 11);
  return TOWNSHIPS.flatMap((t, ti) => {
    const count = t.id === "elmina" ? 3 : 1;
    return Array.from({ length: count }, (_, k) => {
      const i = (ti * 3 + k) % ACTS.length;
      const [type, value] = ACTS[i];
      return {
        kind: "activity", id: `demo-act-${t.id}-${k}`, demo: true, user_id: `demo-${ti}-${k}`,
        name: NAMES[(ti * 5 + k * 3) % NAMES.length], township: t.id, type, value, park: t.parks[0].name,
        created_at: new Date(Date.now() - (ti * 1.7 + k * 2.9 + r() * 2) * 36e5).toISOString(),
        cheers: Math.round(2 + r() * 14),
      };
    });
  });
}

const POSTS = [
  ["elmina", "Who's up for the 6:30am loop round Elmina Central Park tomorrow? Bringing extra water."],
  ["putra-heights", "Linear park lights near the playground are back on. Thanks to whoever reported it!"],
  ["serenia", "First 10k-step day this month. Slow and steady, see you all at the park."],
  ["ara-damansara", "Lunch walk crew: 12:30 at Ara Damansara Park entrance. All paces welcome."],
  ["bukit-raja", "Kids and I did the Town Park loop three times. They're asleep already."],
  ["denai-alam", "Morning group was 14 people today. Biggest yet!"],
];
export function demoPosts() {
  const r = rng(daySeed() + 31);
  return POSTS.map(([tid, body], i) => ({
    kind: "post", id: `demo-post-${i}`, demo: true, user_id: `demo-p${i}`,
    name: NAMES[(i * 7 + 1) % NAMES.length], township: tid, body, photo_url: null,
    created_at: new Date(Date.now() - (i * 3.1 + r() * 2 + 0.4) * 36e5).toISOString(),
    cheers: Math.round(3 + r() * 20),
    replies: (REPLIES[i] ?? []).map(([n, body], k) => ({
      id: `demo-reply-${i}-${k}`, user_id: `demo-r${i}${k}`, name: NAMES[n], body, avatar_url: null,
      created_at: new Date(Date.now() - (i * 3.1 + 0.3 - k * 0.15) * 36e5).toISOString(),
    })),
  }));
}

// Demo replies under the first demo posts, by index into NAMES.
const REPLIES = [
  [[3, "I'm in! Meet at the main gate?"], [8, "Count me and my wife in too."]],
  [[5, "Finally, it was so dark last week."]],
];

const PLANS = [
  ["Sunrise walk club", "walk", 1, 6.5, 30], ["Lunch-hour power walk", "walk", 1, 12.5, 15],
  ["After-work 5K run", "run", 1, 18.5, 25], ["Morning bootcamp", "workout", 2, 7.5, 20],
  ["Family evening stroll", "walk", 2, 19, 40],
];
// Group walks in every township's park.
export function demoMeetups() {
  const r = rng(daySeed() + 23);
  const base = new Date(); base.setHours(0, 0, 0, 0);
  return TOWNSHIPS.flatMap((t, ti) => {
    const plans = t.id === "elmina" ? PLANS.slice(0, 3) : [PLANS[(ti + 1) % PLANS.length]];
    return plans.map(([title, kind, day, hour, capacity], i) => {
      const starts = new Date(base.getTime() + (day - 1) * 864e5 + hour * 36e5);
      if (starts < Date.now() - 2 * 36e5) starts.setTime(starts.getTime() + 864e5);
      const going = Math.round(3 + r() * (capacity / 2));
      return {
        id: `demo-meet-${t.id}-${i}`, demo: true, title, kind, capacity, township: t.id,
        park: t.parks[0].name, host_name: NAMES[(ti * 3 + i + 2) % NAMES.length],
        starts_at: starts.toISOString(),
        members: Array.from({ length: going }, (_, k) => ({ user_id: `demo-${k}`, name: NAMES[(k + i + ti) % NAMES.length] })),
      };
    });
  }).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
}

// Demo ranked ladder for the Train tab, so it shows how ELO looks before anyone has played.
export function demoLadder(exercise) {
  const r = rng(daySeed() + (exercise === "squat" ? 31 : 57));
  return NAMES.slice(0, 8).map((name, i) => {
    const t = TOWNSHIPS[(i * 3) % TOWNSHIPS.length];
    const games = 6 + Math.floor(r() * 30);
    const wins = Math.round(games * (0.68 - i * 0.05));
    return {
      user_id: "demo-l" + i, demo: true, elo: Math.round(1420 - i * 52 - r() * 30),
      wins, losses: games - wins, draws: 0,
      profiles: { name, avatar_url: null, neighbourhood: t.id },
    };
  });
}
