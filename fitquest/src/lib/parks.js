// Park Cup: each township is one place with one park, and parks compete on
// this week's verified effort. The park's captain is its top mover this week.
import { supabase } from "./supabase";
import { effort, DEMO_MODE } from "./scoring";
import { TOWNSHIPS, decodeHome } from "./townships";
import { demoParks } from "./demo";

export const startOfWeek = () => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); // back to Monday
  return d.toISOString();
};

// Walks store the park name; older walks may name a park that has since been
// merged, so fall back to the walker's own township.
const townshipFor = (a) =>
  TOWNSHIPS.find((t) => t.parks.some((p) => p.name === a.park)) ?? decodeHome(a.profiles?.neighbourhood).township;

export async function parkStandings() {
  const { data } = await supabase
    .from("activities")
    .select("user_id,type,value,park,profiles(name,neighbourhood)")
    .eq("flagged", false)
    .gte("created_at", startOfWeek());

  const byTown = {};
  for (const a of data ?? []) {
    if (a.type.startsWith("mission:")) continue;
    const t = townshipFor(a);
    const p = (byTown[t.id] ??= { township: t.id, steps: 0, people: {} });
    const e = effort(a);
    p.steps += e;
    const who = (p.people[a.user_id] ??= { name: a.profiles?.name ?? "Resident", steps: 0 });
    who.steps += e;
  }

  const real = Object.values(byTown).map((p) => {
    const top = Object.values(p.people).sort((a, b) => b.steps - a.steps)[0];
    return { township: p.township, steps: p.steps, n: Object.keys(p.people).length, captain: top?.name, demo: false };
  });

  // Blend in labelled demo effort so the board is never empty in a pitch.
  const merged = {};
  for (const p of [...(DEMO_MODE ? demoParks() : []), ...real]) {
    const m = (merged[p.township] ??= { township: p.township, steps: 0, n: 0, captain: null, demo: false });
    m.steps += p.steps;
    m.n += p.n;
    if (!p.demo || !m.captain) m.captain = p.captain;
    m.demo ||= p.demo;
  }
  return Object.values(merged)
    .filter((p) => p.steps > 0)
    .sort((a, b) => b.steps - a.steps)
    .map((p, i) => {
      const t = TOWNSHIPS.find((x) => x.id === p.township);
      return { ...p, park: t.parks[0].name, name: t.name, short: t.short, rank: i + 1 };
    });
}
