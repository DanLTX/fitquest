// Social layer: a public feed (activities + residents' posts) with cheers, and
// group walks at every township's park. Everyone sees every township; the
// Social tab filters to "All parks" or "My park" on the phone.
// Tables: cheers, meetups, meetup_members (migration-social.sql),
// posts, post_cheers + the post-photos bucket (migration-posts.sql),
// replies on any post or shared walk (migration-replies.sql).
// Demo posts and demo walks keep their cheers and joins on this phone only.
import { supabase } from "./supabase";
import { startOfDay } from "./scoring";
import { decodeHome } from "./townships";

const KEY = "fq_social_v1";
const store = () => ({ cheers: {}, joins: {}, replies: {}, ...JSON.parse(localStorage.getItem(KEY) || "{}") });
const save = (s) => localStorage.setItem(KEY, JSON.stringify(s));
const today = () => startOfDay();

export const HOST_POINTS = 20;
export const JOIN_POINTS = 10;

export const KINDS = {
  walk: { label: "Walk", icon: "route" },
  run: { label: "Run", icon: "flame" },
  workout: { label: "Workout", icon: "squat" },
};

// ---- Feed -------------------------------------------------------------

export async function listActivities(meId) {
  const since = new Date(Date.now() - 3 * 864e5).toISOString();
  const { data } = await supabase
    .from("activities")
    .select("id,user_id,type,value,park,created_at,profiles(name,neighbourhood,avatar_url)")
    .eq("flagged", false)
    .in("type", ["steps", "squat", "pushup"])
    .gte("created_at", since)
    .order("created_at", { ascending: false })
    .limit(40);
  const rows = (data ?? []).filter((a) => a.profiles);
  let cheers = [];
  if (rows.length) {
    const { data: c } = await supabase.from("cheers").select("activity_id,user_id").in("activity_id", rows.map((r) => r.id));
    cheers = c ?? [];
  }
  return rows.map((r) => ({
    ...r, kind: "activity", name: r.profiles.name, avatar_url: r.profiles.avatar_url, township: decodeHome(r.profiles.neighbourhood).township.id,
    cheers: cheers.filter((c) => c.activity_id === r.id).length,
    cheered: cheers.some((c) => c.activity_id === r.id && c.user_id === meId),
  }));
}

export async function listPosts(meId) {
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data } = await supabase.from("posts").select("*").gte("created_at", since).order("created_at", { ascending: false }).limit(50);
  const rows = data ?? [];
  let cheers = [];
  let faces = {};
  if (rows.length) {
    const { data: f } = await supabase.from("profiles").select("id,avatar_url").in("id", [...new Set(rows.map((r) => r.user_id))]);
    faces = Object.fromEntries((f ?? []).map((x) => [x.id, x.avatar_url]));
    const { data: c } = await supabase.from("post_cheers").select("post_id,user_id").in("post_id", rows.map((r) => r.id));
    cheers = c ?? [];
  }
  return rows.map((r) => ({
    ...r, kind: "post", avatar_url: faces[r.user_id] ?? null,
    cheers: cheers.filter((c) => c.post_id === r.id).length,
    cheered: cheers.some((c) => c.post_id === r.id && c.user_id === meId),
  }));
}

// Shrink a phone photo to at most 1280 px on its long side, as a JPEG.
export async function shrink(file, max = 1280) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.82));
}

export async function createPost({ me, township, body, file }) {
  let photo_url = null;
  if (file) {
    const blob = await shrink(file);
    const path = `${me.id}/${Date.now()}.jpg`;
    const { error } = await supabase.storage.from("post-photos").upload(path, blob, { contentType: "image/jpeg" });
    if (error) return { error };
    photo_url = supabase.storage.from("post-photos").getPublicUrl(path).data.publicUrl;
  }
  const { data, error } = await supabase.from("posts")
    .insert({ user_id: me.id, name: me.name || "Resident", township, body, photo_url }).select().single();
  return { data, error };
}

export async function deletePost(post) {
  const { error } = await supabase.from("posts").delete().eq("id", post.id);
  if (!error && post.photo_url) {
    const path = post.photo_url.split("/post-photos/")[1];
    if (path) await supabase.storage.from("post-photos").remove([path]);
  }
  return !error;
}

// Demo items: add this phone's own cheer on top of the seeded count.
export const withLocalCheers = (posts) => {
  const s = store();
  return posts.map((p) => (s.cheers[p.id] ? { ...p, cheered: true, cheers: p.cheers + 1 } : p));
};

export async function setCheer(post, meId, on) {
  if (post.demo) {
    const s = store();
    if (on) s.cheers[post.id] = new Date().toISOString(); else delete s.cheers[post.id];
    save(s);
    return true;
  }
  const [table, col] = post.kind === "post" ? ["post_cheers", "post_id"] : ["cheers", "activity_id"];
  const { error } = on
    ? await supabase.from(table).insert({ [col]: post.id, user_id: meId })
    : await supabase.from(table).delete().eq(col, post.id).eq("user_id", meId);
  return !error;
}

// ---- Replies ----------------------------------------------------------

const keyOf = (item) => `${item.kind}:${item.id}`;
const targetCol = (item) => (item.kind === "post" ? "post_id" : "activity_id");

// Attach every reply (oldest first) to the feed items, with repliers' photos.
export async function withReplies(items) {
  const real = items.filter((x) => !x.demo);
  const postIds = real.filter((x) => x.kind === "post").map((x) => x.id);
  const actIds = real.filter((x) => x.kind === "activity").map((x) => x.id);
  const rows = [];
  const grab = async (col, ids) => {
    if (!ids.length) return;
    const { data } = await supabase.from("replies").select("*").in(col, ids).order("created_at");
    rows.push(...(data ?? []));
  };
  await Promise.all([grab("post_id", postIds), grab("activity_id", actIds)]);
  let faces = {};
  if (rows.length) {
    const { data: f } = await supabase.from("profiles").select("id,avatar_url").in("id", [...new Set(rows.map((r) => r.user_id))]);
    faces = Object.fromEntries((f ?? []).map((x) => [x.id, x.avatar_url]));
  }
  const local = store().replies;
  return items.map((x) => ({
    ...x,
    replies: x.demo
      ? [...(x.replies ?? []), ...(local[keyOf(x)] ?? [])]
      : rows.filter((r) => (x.kind === "post" ? r.post_id : r.activity_id) === x.id).map((r) => ({ ...r, avatar_url: faces[r.user_id] ?? null })),
  }));
}

export async function addReply(item, me, body) {
  const text = body.trim().slice(0, 280);
  if (!text) return { error: { message: "Write a reply first." } };
  if (item.demo) {
    const s = store();
    const r = { id: "local-" + Date.now(), user_id: me.id, name: me.name || "Resident", body: text, created_at: new Date().toISOString(), avatar_url: me.avatar_url ?? null, local: true };
    (s.replies[keyOf(item)] ??= []).push(r);
    save(s);
    return { data: r };
  }
  const { data, error } = await supabase.from("replies")
    .insert({ [targetCol(item)]: item.id, user_id: me.id, name: me.name || "Resident", body: text }).select().single();
  return error ? { error } : { data: { ...data, avatar_url: me.avatar_url ?? null } };
}

export async function deleteReply(item, reply) {
  if (reply.local) {
    const s = store();
    s.replies[keyOf(item)] = (s.replies[keyOf(item)] ?? []).filter((r) => r.id !== reply.id);
    save(s);
    return true;
  }
  const { error } = await supabase.from("replies").delete().eq("id", reply.id);
  return !error;
}

// ---- Group walks ------------------------------------------------------

export async function listMeetups() {
  const from = new Date(Date.now() - 2 * 36e5).toISOString();
  const { data } = await supabase
    .from("meetups")
    .select("*, meetup_members(user_id,name)")
    .gte("starts_at", from)
    .order("starts_at");
  return (data ?? []).map((m) => ({ ...m, members: m.meetup_members ?? [] }));
}

// Demo walks: add this phone's own join.
export const withLocalJoins = (meetups, me) => {
  const s = store();
  return meetups.map((m) => (s.joins[m.id] ? { ...m, members: [...m.members, { user_id: me.id, name: me.name }] } : m));
};

export async function createMeetup(m) {
  const { data, error } = await supabase.from("meetups").insert(m).select().single();
  if (error) return { error };
  await supabase.from("meetup_members").insert({ meetup_id: data.id, user_id: m.host_id, name: m.host_name });
  return { data };
}

export async function setJoined(meetup, me, on) {
  if (meetup.demo) {
    const s = store();
    if (on) s.joins[meetup.id] = new Date().toISOString(); else delete s.joins[meetup.id];
    save(s);
    return true;
  }
  const { error } = on
    ? await supabase.from("meetup_members").insert({ meetup_id: meetup.id, user_id: me.id, name: me.name || "Resident" })
    : await supabase.from("meetup_members").delete().eq("meetup_id", meetup.id).eq("user_id", me.id);
  return !error;
}

export async function cancelMeetup(id) {
  const { error } = await supabase.from("meetups").delete().eq("id", id);
  return !error;
}

// ---- Counts for missions ----------------------------------------------

export async function socialToday(meId) {
  const s = store();
  const t = today();
  const local = (o) => Object.values(o).filter((iso) => iso >= t).length;
  const [{ count: c }, { count: pc }, { count: j }] = await Promise.all([
    supabase.from("cheers").select("activity_id", { count: "exact", head: true }).eq("user_id", meId).gte("created_at", t),
    supabase.from("post_cheers").select("post_id", { count: "exact", head: true }).eq("user_id", meId).gte("created_at", t),
    supabase.from("meetup_members").select("meetup_id", { count: "exact", head: true }).eq("user_id", meId).gte("joined_at", t),
  ]);
  return { cheers: (c ?? 0) + (pc ?? 0) + local(s.cheers), joins: (j ?? 0) + local(s.joins) };
}
