import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { TOWNSHIPS, encodeHome } from "../lib/townships";
import { effort } from "../lib/scoring";
import { km, kcal, fmt } from "../lib/metrics";
import { shrink } from "../lib/social";
import Avatar from "../components/Avatar";
import Icon from "../components/Icon";

const LEAGUES = { bronze: "Bronze", silver: "Silver", gold: "Gold" };

function Stats({ profile }) {
  const [s, setS] = useState(null);
  useEffect(() => {
    (async () => {
      const [{ data: acts }, { count: walks }, { count: posts }] = await Promise.all([
        supabase.from("activities").select("type,value").eq("user_id", profile.id).eq("flagged", false),
        supabase.from("meetup_members").select("meetup_id", { count: "exact", head: true }).eq("user_id", profile.id),
        supabase.from("posts").select("id", { count: "exact", head: true }).eq("user_id", profile.id),
      ]);
      const rows = (acts ?? []).filter((a) => !a.type.startsWith("mission:"));
      const steps = rows.filter((a) => a.type === "steps").reduce((n, a) => n + a.value, 0);
      const reps = rows.filter((a) => a.type !== "steps").reduce((n, a) => n + a.value, 0);
      const total = rows.reduce((n, a) => n + effort(a), 0);
      setS({ steps, reps, total, sessions: rows.length, walks: walks ?? 0, posts: posts ?? 0 });
    })();
  }, [profile.id]);

  if (!s) return <div className="card"><p className="empty">Adding up your activity…</p></div>;
  return (
    <div className="stat-grid">
      <div className="tile"><b className="num">{fmt(s.steps)}</b><span>steps walked</span></div>
      <div className="tile"><b className="num">{fmt(km(s.total), 1)}</b><span>km of effort</span></div>
      <div className="tile"><b className="num">{fmt(kcal(s.total))}</b><span>kcal burned</span></div>
      <div className="tile"><b className="num">{fmt(s.reps)}</b><span>reps with the AI coach</span></div>
      <div className="tile"><b className="num">{s.walks}</b><span>group walks joined</span></div>
      <div className="tile"><b className="num">{s.posts}</b><span>posts shared</span></div>
    </div>
  );
}

function Details({ profile, refreshProfile, home, toast }) {
  const [name, setName] = useState(profile.name ?? "");
  const [tid, setTid] = useState(home.township.id);
  const [goal, setGoal] = useState(profile.baseline_steps || 6000);
  const [busy, setBusy] = useState(false);
  const changed = name.trim() !== (profile.name ?? "") || tid !== home.township.id || +goal !== (profile.baseline_steps || 6000);
  const picked = TOWNSHIPS.find((t) => t.id === tid);

  async function save(e) {
    e.preventDefault();
    if (!name.trim()) return toast("Your name can't be empty.");
    setBusy(true);
    const { error } = await supabase.from("profiles")
      .update({ name: name.trim(), neighbourhood: encodeHome(tid), baseline_steps: +goal })
      .eq("id", profile.id);
    setBusy(false);
    if (error) return toast(error.message);
    await refreshProfile();
    toast(tid !== home.township.id ? `Welcome to ${picked.name}!` : "Profile saved.");
  }

  return (
    <form className="card" onSubmit={save}>
      <h3>Your details</h3>
      <label className="field"><span>Display name</span>
        <input value={name} maxLength={60} autoComplete="nickname" onChange={(e) => setName(e.target.value)} required /></label>
      <label className="field"><span>Township</span>
        <select value={tid} onChange={(e) => setTid(e.target.value)}>
          {TOWNSHIPS.map((t) => <option key={t.id} value={t.id}>{t.name} · {t.area}</option>)}
        </select></label>
      <p className="tiny" style={{ marginTop: 6 }}>
        Your park: {picked.parks[0].name}.{tid !== home.township.id && " Steps you've already walked stay with the park you walked them in."}
      </p>
      <label className="field"><span>Daily step goal</span>
        <div className="goal-row">
          <input type="range" min={2000} max={20000} step={500} value={goal} onChange={(e) => setGoal(+e.target.value)} aria-label="Daily step goal" />
          <b className="num">{fmt(goal)}</b>
        </div></label>
      <p className="tiny" style={{ marginTop: 6 }}>Your Cup score compares each day with this goal, so set it to what's realistic for you.</p>
      <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} disabled={busy || !changed}>{busy ? "Saving…" : "Save changes"}</button>
    </form>
  );
}

function Password({ toast }) {
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e) {
    e.preventDefault();
    setErr("");
    if (pw.length < 6) return setErr("Use at least 6 characters.");
    if (pw !== again) return setErr("The two passwords don't match.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setErr(error.message);
    setPw(""); setAgain("");
    toast("Password changed.");
  }

  return (
    <form className="card" onSubmit={save}>
      <h3>Change password</h3>
      <label className="field"><span>New password</span>
        <input type={show ? "text" : "password"} autoComplete="new-password" minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
      <label className="field"><span>Type it again</span>
        <input type={show ? "text" : "password"} autoComplete="new-password" minLength={6} value={again} onChange={(e) => setAgain(e.target.value)} required /></label>
      <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show passwords</label>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn btn-ink btn-block" style={{ marginTop: 14 }} disabled={busy || !pw}>{busy ? "Updating…" : "Update password"}</button>
    </form>
  );
}

function Account({ profile, openWallet, toast }) {
  const [email, setEmail] = useState("");
  const [since, setSince] = useState(null);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setEmail(data.user?.email ?? "");
      setSince(data.user?.created_at ?? null);
    });
  }, []);

  async function removeAccount() {
    setBusy(true);
    const { data: files } = await supabase.storage.from("post-photos").list(profile.id, { limit: 1000 });
    if (files?.length) await supabase.storage.from("post-photos").remove(files.map((f) => `${profile.id}/${f.name}`));
    const { error } = await supabase.rpc("delete_my_account");
    setBusy(false);
    if (error) return toast(error.message);
    await supabase.auth.signOut();
  }

  return (
    <>
      <div className="card">
        <h3>Account</h3>
        <div className="row"><Icon name="mail" size={18} /><span className="grow">Email</span><span className="muted trunc">{email || "—"}</span></div>
        {since && <div className="row"><Icon name="calendar" size={18} /><span className="grow">Member since</span><span className="muted">{new Date(since).toLocaleDateString("en-MY", { day: "numeric", month: "short", year: "numeric" })}</span></div>}
        <button className="row row-btn" onClick={openWallet}><Icon name="gift" size={18} /><span className="grow">Rewards and vouchers</span><Icon name="chevron" size={18} /></button>
        <button className="row row-btn" onClick={() => supabase.auth.signOut()}><Icon name="logout" size={18} /><span className="grow">Log out</span><Icon name="chevron" size={18} /></button>
      </div>

      <div className="card danger">
        <h3>Delete account</h3>
        {!deleting ? (
          <>
            <p className="muted" style={{ marginTop: 6 }}>Removes your profile, walks, posts, photos, cheers and group walks for good.</p>
            <button className="btn btn-ghost btn-block danger-btn" style={{ marginTop: 12 }} onClick={() => setDeleting(true)}>Delete my account</button>
          </>
        ) : (
          <>
            <p className="muted" style={{ marginTop: 6 }}>This can't be undone. Type <b>DELETE</b> to confirm.</p>
            <label className="field"><span className="sr-only">Type DELETE</span>
              <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} autoCapitalize="characters" /></label>
            <div className="field-row" style={{ marginTop: 12 }}>
              <button className="btn btn-ghost" onClick={() => { setDeleting(false); setConfirmText(""); }}>Keep it</button>
              <button className="btn danger-fill" disabled={confirmText !== "DELETE" || busy} onClick={removeAccount}>{busy ? "Deleting…" : "Delete forever"}</button>
            </div>
          </>
        )}
      </div>
    </>
  );
}

export default function Profile(props) {
  const { profile, refreshProfile, home, toast } = props;
  const [uploading, setUploading] = useState(false);
  const pick = useRef(null);

  async function changePhoto(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast("Pick a photo.");
    setUploading(true);
    const blob = await shrink(f, 400);
    const path = `${profile.id}/avatar-${Date.now()}.jpg`;
    const { error } = await supabase.storage.from("post-photos").upload(path, blob, { contentType: "image/jpeg" });
    if (error) { setUploading(false); return toast(error.message); }
    const url = supabase.storage.from("post-photos").getPublicUrl(path).data.publicUrl;
    const old = profile.avatar_url?.split("/post-photos/")[1];
    await supabase.from("profiles").update({ avatar_url: url }).eq("id", profile.id);
    if (old) await supabase.storage.from("post-photos").remove([old]);
    await refreshProfile();
    setUploading(false);
    toast("Profile photo updated.");
  }

  return (
    <div className="page">
      <section className="profile-hero">
        <div className="profile-photo">
          <Avatar name={profile.name} src={profile.avatar_url} size={84} />
          <button className="photo-btn" aria-label="Change profile photo" disabled={uploading} onClick={() => pick.current.click()}>
            <Icon name="camera" size={16} />
          </button>
          <input ref={pick} type="file" accept="image/*" hidden onChange={changePhoto} />
        </div>
        <h2>{profile.name}</h2>
        <p><Icon name="pin" size={14} />{home.township.name} · {home.township.parks[0].name}</p>
        <div className="profile-chips">
          <span className="pill">{LEAGUES[profile.league] ?? "Bronze"} league</span>
          <span className="pill"><Icon name="coin" size={13} />{fmt(profile.points)} pts</span>
          {profile.streak > 0 && <span className="pill"><Icon name="flame" size={13} />{profile.streak}-day streak</span>}
        </div>
      </section>

      <div className="sec"><h3>Your activity</h3></div>
      <Stats profile={profile} />

      <div className="sec"><h3>Settings</h3></div>
      <Details profile={profile} refreshProfile={refreshProfile} home={home} toast={toast} />
      <Password toast={toast} />
      <Account {...props} />
    </div>
  );
}
