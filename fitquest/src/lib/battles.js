// Ranked 1v1 rep battles. Matchmaking, results and ELO run in Supabase
// functions (supabase/migration-battles.sql); live rep counts travel over a
// Realtime broadcast channel so each player sees the other's reps instantly.
import { supabase } from "./supabase";

export const EXERCISE = {
  squat: { label: "Squats", one: "squat", icon: "squat" },
  pushup: { label: "Push-ups", one: "push-up", icon: "pushup" },
};

export const TIERS = [
  [1500, "Diamond", "#1F6FD1"], [1300, "Platinum", "#0E7490"], [1150, "Gold", "#C68A00"],
  [1000, "Silver", "#6B7580"], [0, "Bronze", "#9A5B2E"],
];
export const tierOf = (elo) => { const [, name, color] = TIERS.find(([min]) => elo >= min); return { name, color }; };

// Win chance for ELO a against b, as the server computes it.
export const winChance = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));
export const stakes = (a, b) => ({ win: Math.round(32 * (1 - winChance(a, b))), lose: Math.round(32 * winChance(a, b)) });

const err = (error) => ({ error: error?.message ?? String(error) });

export async function findBattle(exercise) {
  const t0 = Date.now();
  const { data, error } = await supabase.rpc("find_battle", { p_exercise: exercise });
  if (error) return err(error);
  const t1 = Date.now();
  // Server clock minus ours, assuming the reply took half the round trip.
  const offset = new Date(data.now).getTime() - (t0 + t1) / 2;
  return { battle: data.battle, offset };
}

export const cancelBattle = (id) => supabase.rpc("cancel_battle", { p_id: id });

export async function submitBattle(id, reps) {
  const { data, error } = await supabase.rpc("submit_battle", { p_id: id, p_reps: reps });
  return error ? err(error) : { battle: data };
}

export async function finishBattle(id) {
  const { data, error } = await supabase.rpc("finish_battle", { p_id: id });
  return error ? err(error) : { battle: data };
}

// Follow one battle row: Realtime when it's on, a 2.5 s poll as a safety net.
export function watchBattle(id, onRow) {
  const ch = supabase
    .channel(`battle-row-${id}`)
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "battles", filter: `id=eq.${id}` }, (p) => onRow(p.new))
    .subscribe();
  const poll = setInterval(async () => {
    const { data } = await supabase.from("battles").select("*").eq("id", id).maybeSingle();
    if (data) onRow(data);
  }, 2500);
  return () => { clearInterval(poll); supabase.removeChannel(ch); };
}

// Live reps between the two phones.
export function repChannel(id, me, onOpponent) {
  const ch = supabase.channel(`battle-live-${id}`, { config: { broadcast: { self: false } } });
  ch.on("broadcast", { event: "reps" }, ({ payload }) => { if (payload.uid !== me) onOpponent(payload.reps); }).subscribe();
  return {
    send: (reps) => ch.send({ type: "broadcast", event: "reps", payload: { uid: me, reps } }),
    close: () => supabase.removeChannel(ch),
  };
}

export async function myRating(uid, exercise) {
  const { data } = await supabase.from("ratings").select("*").eq("user_id", uid).eq("exercise", exercise).maybeSingle();
  return data ?? { elo: 1000, wins: 0, losses: 0, draws: 0, fresh: true };
}

export async function ladder(exercise) {
  const { data } = await supabase
    .from("ratings")
    .select("user_id,elo,wins,losses,draws,profiles(name,avatar_url,neighbourhood)")
    .eq("exercise", exercise)
    .order("elo", { ascending: false })
    .limit(20);
  return (data ?? []).filter((r) => r.profiles && r.wins + r.losses + r.draws > 0);
}

export async function recentBattles(uid) {
  const { data } = await supabase
    .from("battles")
    .select("*")
    .eq("status", "done")
    .or(`p1_id.eq.${uid},p2_id.eq.${uid}`)
    .order("finished_at", { ascending: false })
    .limit(8);
  return data ?? [];
}

export async function liveCount() {
  const since = new Date(Date.now() - 3 * 6e4).toISOString();
  const [{ count: live }, { count: queue }] = await Promise.all([
    supabase.from("battles").select("id", { count: "exact", head: true }).eq("status", "live").gte("starts_at", since),
    supabase.from("battles").select("id", { count: "exact", head: true }).eq("status", "waiting").gte("seen_at", new Date(Date.now() - 15e3).toISOString()),
  ]);
  return { live: live ?? 0, queue: queue ?? 0 };
}
