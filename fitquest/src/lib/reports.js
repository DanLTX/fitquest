// Community safety reports. Uses the Supabase `reports` table from
// supabase/migration.sql; until that runs, falls back to this device's storage.
import { supabase } from "./supabase";

const KEY = "fq_reports_v1";
const local = () => JSON.parse(localStorage.getItem(KEY) || "[]");
let useLocal = false;

export const HAZARDS = [
  { id: "streetlight", label: "Dark street / broken light", icon: "bulb" },
  { id: "path", label: "Blocked or broken path", icon: "block" },
  { id: "tree", label: "Fallen branch on path", icon: "alert" },
  { id: "water", label: "Stagnant water (dengue)", icon: "droplet" },
  { id: "dogs", label: "Stray dogs", icon: "dog" },
  { id: "heat", label: "No shade, too hot to walk", icon: "sun" },
];
export const categoryOf = (_kind, id) =>
  HAZARDS.find((c) => c.id === id) ?? { label: id, icon: "pin" };

export async function listReports(sinceIso) {
  if (!useLocal) {
    let q = supabase.from("reports").select("*").order("created_at", { ascending: false }).limit(300);
    if (sinceIso) q = q.gte("created_at", sinceIso);
    const { data, error } = await q;
    if (!error) return data.filter((r) => r.kind === "hazard");
    useLocal = true;
  }
  return local().filter((r) => r.kind === "hazard" && (!sinceIso || r.created_at >= sinceIso));
}

export async function addReport(r) {
  const row = { ...r, created_at: new Date().toISOString() };
  if (!useLocal) {
    const { error } = await supabase.from("reports").insert(r);
    if (!error) return { ok: true, shared: true };
    useLocal = true;
  }
  localStorage.setItem(KEY, JSON.stringify([{ ...row, id: "local-" + Date.now() }, ...local()]));
  return { ok: true, shared: false };
}

export const isShared = () => !useLocal;
