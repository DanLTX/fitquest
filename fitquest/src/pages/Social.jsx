import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { DEMO_MODE } from "../lib/scoring";
import { townshipById } from "../lib/townships";
import { km, kcal, fmt } from "../lib/metrics";
import { demoFeed, demoPosts, demoMeetups } from "../lib/demo";
import {
  listActivities, listPosts, createPost, deletePost, withLocalCheers, setCheer,
  withReplies, addReply, deleteReply,
  listMeetups, withLocalJoins, createMeetup, setJoined, cancelMeetup,
  KINDS, HOST_POINTS, JOIN_POINTS,
} from "../lib/social";
import Avatar, { AvatarStack, ago } from "../components/Avatar";
import Icon from "../components/Icon";
import Sheet from "../components/Sheet";

const SCOPE_KEY = "fq_scope";
const inScope = (scope, home) => (x) => scope === "all" || x.township === home.township.id;

// ---------------------------------------------------------------- Composer

function Composer({ profile, home, onPosted, toast }) {
  const [body, setBody] = useState("");
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const pick = useRef(null);

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  function choose(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast("Pick a photo.");
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }

  async function post() {
    const text = body.trim();
    if (!text) return toast("Write something first.");
    setBusy(true);
    const { data, error } = await createPost({ me: profile, township: home.township.id, body: text, file });
    setBusy(false);
    if (error) return toast(error.message || "Couldn't post. Try again.");
    setBody(""); setFile(null); setPreview(null);
    onPosted({ ...data, kind: "post", avatar_url: profile.avatar_url, cheers: 0, cheered: false });
    toast("Posted. Every park can see it.");
  }

  return (
    <div className="card composer">
      <div className="composer-row">
        <Avatar name={profile.name} src={profile.avatar_url} size={40} />
        <label className="grow">
          <span className="sr-only">Write a post</span>
          <textarea value={body} maxLength={280} rows={body ? 3 : 2} onChange={(e) => setBody(e.target.value)}
            placeholder="Share a walk, a tip or an invite with every park…" />
        </label>
      </div>
      {preview && (
        <div className="composer-photo">
          <img src={preview} alt="Photo to post" />
          <button className="icon-btn" aria-label="Remove photo" onClick={() => { setFile(null); setPreview(null); }}><Icon name="x" size={18} /></button>
        </div>
      )}
      <div className="composer-foot">
        <button className="btn btn-ghost btn-sm" onClick={() => pick.current.click()}><Icon name="camera" size={18} />Photo</button>
        <input ref={pick} type="file" accept="image/*" hidden onChange={choose} />
        <span className="tiny grow" style={{ textAlign: "right" }}>{body.length ? `${280 - body.length} left` : `From ${home.township.short}`}</span>
        <button className="btn btn-primary btn-sm" disabled={busy || !body.trim()} onClick={post}>{busy ? "Posting…" : "Post"}</button>
      </div>
    </div>
  );
}

// -------------------------------------------------------------------- Feed

const what = (p) =>
  p.type === "steps" ? <>Walked <b>{fmt(p.value)} steps</b>{p.park ? <> at {p.park}</> : null}</>
  : p.type === "squat" ? <>Did <b>{p.value} squats</b> with the AI coach</>
  : <>Did <b>{p.value} push-ups</b> with the AI coach</>;

const effortOf = (p) => (p.type === "steps" ? p.value : p.value * (p.type === "squat" ? 10 : 15));

// ----------------------------------------------------------------- Replies

function Replies({ p, profile, open, setOpen, onAdd, onRemove, toast }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [menu, setMenu] = useState(null); // reply whose hidden Delete is showing
  const input = useRef(null);
  const list = p.replies ?? [];
  const shown = all || list.length <= 2 ? list : list.slice(-2);
  const ownsPost = p.user_id === profile.id;

  useEffect(() => { if (open) input.current?.focus(); }, [open]);

  async function send(e) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    const { data, error } = await addReply(p, profile, text);
    setBusy(false);
    if (error) return toast(error.message || "Couldn't send that reply.");
    setText("");
    setAll(true);
    onAdd(p, data);
  }

  if (!list.length && !open) return null;
  return (
    <div className="replies">
      {list.length > shown.length && (
        <button className="replies-more" onClick={() => setAll(true)}>View all {list.length} replies</button>
      )}
      {shown.map((r) => {
        const canDelete = r.user_id === profile.id || (ownsPost && !p.demo);
        const head = (
          <>
            <div className="reply-head">
              <b>{r.user_id === profile.id ? "You" : r.name}</b>
              <span className="tiny">{ago(r.created_at)}</span>
            </div>
            <p>{r.body}</p>
          </>
        );
        return (
          <div key={r.id} className="reply">
            <Avatar name={r.name} src={r.avatar_url} size={28} />
            <div className="grow">
              {canDelete ? (
                // Delete stays tucked away: tap your reply (or one on your post) to show it.
                <button className={"reply-bubble tappable" + (menu === r.id ? " open" : "")} aria-expanded={menu === r.id}
                  aria-label={`Reply from ${r.name}: ${r.body}. Tap for options`} onClick={() => setMenu(menu === r.id ? null : r.id)}>
                  {head}
                </button>
              ) : <div className="reply-bubble">{head}</div>}
              {menu === r.id && (
                <div className="reply-actions">
                  <button className="danger" onClick={() => { setMenu(null); onRemove(p, r); }}><Icon name="trash" size={14} />Delete</button>
                  <button onClick={() => setMenu(null)}>Cancel</button>
                </div>
              )}
            </div>
          </div>
        );
      })}
      {open ? (
        <form className="reply-form" onSubmit={send}>
          <Avatar name={profile.name} src={profile.avatar_url} size={28} />
          <label className="grow">
            <span className="sr-only">Reply to {p.name}</span>
            <input ref={input} value={text} maxLength={280} onChange={(e) => setText(e.target.value)}
              placeholder={`Reply to ${p.user_id === profile.id ? "your post" : p.name}…`} enterKeyHint="send" />
          </label>
          <button className="btn btn-primary btn-sm" disabled={busy || !text.trim()} aria-label="Send reply">
            <Icon name="send" size={16} />
          </button>
        </form>
      ) : (
        <button className="replies-more" onClick={() => setOpen(true)}>Write a reply…</button>
      )}
    </div>
  );
}

function Item({ p, profile, home, onCheer, onDelete, onReply, onDeleteReply, toast }) {
  const [open, setOpen] = useState(false);
  const count = p.replies?.length ?? 0;
  const mine = p.user_id === profile.id;
  const t = townshipById(p.township);
  const local = p.township === home.township.id;
  return (
    <article className="post card">
      <header className="post-head">
        <Avatar name={p.name} src={p.avatar_url} size={40} />
        <div className="grow">
          <b>{p.name}{mine && " (you)"}</b>
          <div className="tiny">
            <span className={"where" + (local ? " local" : "")}><Icon name="pin" size={11} />{t.short}</span> · {ago(p.created_at)}{p.demo ? " · demo" : ""}
          </div>
        </div>
        {p.kind === "activity"
          ? <span className="post-kind"><Icon name={p.type === "steps" ? "route" : p.type} size={18} /></span>
          : mine && <button className="icon-btn" aria-label="Delete post" onClick={() => onDelete(p)}><Icon name="trash" size={17} /></button>}
      </header>

      {p.kind === "activity" ? (
        <>
          <p className="post-text">{what(p)}</p>
          <div className="post-stats">
            {p.type === "steps"
              ? <span><b className="num">{fmt(km(effortOf(p)), 1)}</b> km</span>
              : <span><b className="num">{fmt(effortOf(p))}</b> step-equivalent</span>}
            <span><b className="num">{fmt(kcal(effortOf(p)))}</b> kcal</span>
          </div>
        </>
      ) : (
        <>
          <p className="post-text post-body">{p.body}</p>
          {p.photo_url && <img className="post-photo" src={p.photo_url} alt={`Photo from ${p.name}`} loading="lazy" />}
        </>
      )}

      <footer className="post-foot">
        <button className={"cheer" + (p.cheered ? " on" : "")} aria-pressed={!!p.cheered} disabled={mine}
          onClick={() => onCheer(p)} aria-label={`Cheer ${p.name}, ${p.cheers} cheers`}>
          <Icon name="heart" size={18} />{p.cheers > 0 ? p.cheers : ""} <span>{mine ? "cheers" : p.cheered ? "Cheered" : "Cheer"}</span>
        </button>
        <button className={"cheer reply-btn" + (open ? " on" : "")} aria-expanded={open} onClick={() => setOpen((o) => !o)}
          aria-label={`Reply to ${p.name}, ${count} replies`}>
          <Icon name="chat" size={18} />{count > 0 ? count : ""} <span>Reply</span>
        </button>
      </footer>
      <Replies p={p} profile={profile} open={open} setOpen={setOpen} onAdd={onReply} onRemove={onDeleteReply} toast={toast} />
    </article>
  );
}

function Feed({ profile, home, scope, toast }) {
  const [items, setItems] = useState(null);

  const load = useCallback(async () => {
    const [acts, posts] = await Promise.all([listActivities(profile.id), listPosts(profile.id)]);
    const demo = DEMO_MODE ? withLocalCheers([...demoFeed(), ...demoPosts()]) : [];
    const all = [...acts, ...posts, ...demo].sort((a, b) => b.created_at.localeCompare(a.created_at));
    setItems(await withReplies(all));
  }, [profile.id]);

  useEffect(() => { load(); }, [load]);

  async function cheer(p) {
    const on = !p.cheered;
    const same = (x) => x.id === p.id && x.kind === p.kind;
    setItems((xs) => xs.map((x) => (same(x) ? { ...x, cheered: on, cheers: x.cheers + (on ? 1 : -1) } : x)));
    if (!(await setCheer(p, profile.id, on))) load();
  }

  async function remove(p) {
    if (!confirm("Delete this post?")) return;
    if (await deletePost(p)) {
      setItems((xs) => xs.filter((x) => !(x.id === p.id && x.kind === "post")));
      toast("Post deleted.");
    } else toast("Couldn't delete that post.");
  }

  const sameItem = (a, b) => a.id === b.id && a.kind === b.kind;
  const reply = (p, r) => setItems((xs) => xs.map((x) => (sameItem(x, p) ? { ...x, replies: [...(x.replies ?? []), r] } : x)));
  async function removeReply(p, r) {
    if (!confirm("Delete this reply?")) return;
    if (!(await deleteReply(p, r))) return toast("Couldn't delete that reply.");
    setItems((xs) => xs.map((x) => (sameItem(x, p) ? { ...x, replies: x.replies.filter((y) => y.id !== r.id) } : x)));
  }

  const shown = (items ?? []).filter(inScope(scope, home));

  return (
    <>
      <Composer profile={profile} home={home} toast={toast} onPosted={(p) => setItems((xs) => [{ ...p, replies: [] }, ...(xs ?? [])])} />
      <div className="feed">
        {!items && <div className="card"><p className="empty">Loading the feed…</p></div>}
        {items && shown.length === 0 && (
          <div className="card"><p className="empty">{scope === "all" ? "Nothing posted yet. Be the first." : `Nothing from ${home.township.short} yet. Post something or switch to All parks.`}</p></div>
        )}
        {shown.map((p) => <Item key={p.kind + p.id} p={p} profile={profile} home={home} onCheer={cheer} onDelete={remove} onReply={reply} onDeleteReply={removeReply} toast={toast} />)}
      </div>
    </>
  );
}

// ------------------------------------------------------------- Group walks

const dayLabel = (d) => {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const diff = Math.round((new Date(d).setHours(0, 0, 0, 0) - t) / 864e5);
  return diff === 0 ? "Today" : diff === 1 ? "Tomorrow" : new Date(d).toLocaleDateString("en-MY", { weekday: "short", day: "numeric", month: "short" });
};
const shortDay = (d) => {
  const l = dayLabel(d);
  return l === "Tomorrow" ? "Tmrw" : l === "Today" ? l : new Date(d).toLocaleDateString("en-MY", { weekday: "short" });
};
const timeLabel = (d) => new Date(d).toLocaleTimeString("en-MY", { hour: "numeric", minute: "2-digit" });

function HostSheet({ profile, home, onClose, onDone }) {
  const park = home.township.parks[0].name;
  const [title, setTitle] = useState("Evening walk");
  const [kind, setKind] = useState("walk");
  const [day, setDay] = useState(0);
  const [time, setTime] = useState("18:30");
  const [capacity, setCapacity] = useState(20);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    const [h, m] = time.split(":").map(Number);
    const starts = new Date(); starts.setHours(h, m, 0, 0); starts.setDate(starts.getDate() + day);
    if (starts < new Date()) return setErr("Pick a time later than now.");
    setBusy(true); setErr("");
    const { error } = await createMeetup({
      host_id: profile.id, host_name: profile.name || "Resident", township: home.township.id,
      park, title: title.trim() || KINDS[kind].label, kind, starts_at: starts.toISOString(), capacity: +capacity,
    });
    if (error) { setBusy(false); return setErr(error.message); }
    await supabase.from("profiles").update({ points: profile.points + HOST_POINTS }).eq("id", profile.id);
    onDone(`Your ${KINDS[kind].label.toLowerCase()} is on the board for every park. +${HOST_POINTS} pts`);
  }

  return (
    <Sheet title="Host a group walk" onClose={onClose} aside={<p className="muted" style={{ marginTop: 4 }}>At {park}. Residents from every park can join.</p>}>
      <form onSubmit={submit}>
        <div className="choices">
          {Object.entries(KINDS).map(([k, v]) => (
            <button key={k} type="button" aria-pressed={kind === k} className={"choice" + (kind === k ? " on" : "")} onClick={() => setKind(k)}>
              <Icon name={v.icon} size={22} />{v.label}
            </button>
          ))}
        </div>
        <label className="field"><span>Name</span>
          <input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} required /></label>
        <div className="field-row">
          <label className="field"><span>Day</span>
            <select value={day} onChange={(e) => setDay(+e.target.value)}>
              {Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return <option key={i} value={i}>{dayLabel(d)}</option>; })}
            </select></label>
          <label className="field"><span>Time</span>
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} required /></label>
        </div>
        <label className="field"><span>Spots</span>
          <input type="number" inputMode="numeric" min={2} max={100} value={capacity} onChange={(e) => setCapacity(e.target.value)} required /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} disabled={busy}>
          {busy ? "Posting…" : `Post it · +${HOST_POINTS} pts`}
        </button>
      </form>
    </Sheet>
  );
}

function Walks({ profile, home, scope, refreshProfile, toast }) {
  const [list, setList] = useState(null);
  const [hosting, setHosting] = useState(false);
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    const real = await listMeetups();
    const demo = DEMO_MODE ? withLocalJoins(demoMeetups(), profile) : [];
    setList([...real, ...demo].sort((a, b) => a.starts_at.localeCompare(b.starts_at)));
  }, [profile]);

  useEffect(() => { load(); }, [load]);

  async function toggle(m, on) {
    setBusy(m.id);
    if (await setJoined(m, profile, on)) {
      const delta = on ? JOIN_POINTS : -JOIN_POINTS;
      await supabase.from("profiles").update({ points: Math.max(0, profile.points + delta) }).eq("id", profile.id);
      await refreshProfile();
      toast(on ? `You're in: ${m.title}, ${dayLabel(m.starts_at).toLowerCase()} at ${timeLabel(m.starts_at)}. +${JOIN_POINTS} pts` : `You left ${m.title}.`);
    } else toast("Couldn't update that walk. Try again.");
    await load();
    setBusy(null);
  }

  async function cancel(m) {
    setBusy(m.id);
    if (await cancelMeetup(m.id)) toast("Walk cancelled.");
    await load();
    setBusy(null);
  }

  const shown = (list ?? []).filter(inScope(scope, home));

  return (
    <>
      <button className="host-cta" onClick={() => setHosting(true)}>
        <span className="tap-ico"><Icon name="plus" size={22} /></span>
        <span className="grow"><b>Host a group walk</b><span className="tiny">At {home.township.parks[0].name}. Anyone can join. +{HOST_POINTS} pts</span></span>
        <Icon name="chevron" size={20} />
      </button>

      <div className="sec"><h3>{scope === "all" ? "Coming up in every park" : `Coming up in ${home.township.short}`}</h3></div>
      {!list && <div className="card"><p className="empty">Loading group walks…</p></div>}
      {list && shown.length === 0 && <div className="card"><p className="empty">No group walks planned here yet. Host the first one.</p></div>}
      {shown.map((m) => {
        const going = m.members.some((x) => x.user_id === profile.id);
        const host = m.host_id === profile.id;
        const full = m.members.length >= m.capacity;
        const t = townshipById(m.township);
        return (
          <article key={m.id} className="meet card">
            <div className="meet-when">
              <span>{shortDay(m.starts_at)}</span>
              <b className="num">{timeLabel(m.starts_at).replace(/\s?[ap]m$/i, "")}</b>
              <small>{/pm$/i.test(timeLabel(m.starts_at)) ? "PM" : "AM"}</small>
            </div>
            <div className="grow">
              <div className="meet-kind"><Icon name={KINDS[m.kind]?.icon ?? "route"} size={14} />{KINDS[m.kind]?.label ?? "Walk"} · {t.short}{m.demo ? " · demo" : ""}</div>
              <b className="meet-title">{m.title}</b>
              <div className="tiny"><Icon name="pin" size={12} /> {m.park} · hosted by {host ? "you" : m.host_name}</div>
              <div className="meet-foot">
                <AvatarStack names={m.members.map((x) => x.name)} />
                <span className="tiny">{m.members.length} of {m.capacity} going</span>
              </div>
              {host
                ? <button className="btn btn-ghost btn-sm" disabled={busy === m.id} onClick={() => cancel(m)}>Cancel walk</button>
                : going
                  ? <button className="btn btn-soft btn-sm" disabled={busy === m.id} onClick={() => toggle(m, false)}><Icon name="check" size={16} />Going · leave</button>
                  : <button className="btn btn-primary btn-sm" disabled={busy === m.id || full} onClick={() => toggle(m, true)}>{full ? "Full" : `Join · +${JOIN_POINTS} pts`}</button>}
            </div>
          </article>
        );
      })}

      {hosting && (
        <HostSheet profile={profile} home={home} onClose={() => setHosting(false)}
          onDone={async (msg) => { setHosting(false); await refreshProfile(); await load(); toast(msg); }} />
      )}
    </>
  );
}

// ------------------------------------------------------------------- Page

export default function Social(props) {
  const { home, tabArg } = props;
  const [view, setView] = useState(tabArg === "walks" ? "walks" : "feed");
  const [scope, setScopeState] = useState(() => (localStorage.getItem(SCOPE_KEY) === "mine" ? "mine" : "all"));
  const setScope = (s) => { setScopeState(s); localStorage.setItem(SCOPE_KEY, s); };

  return (
    <div className="page">
      <div className="sec" style={{ marginTop: 6 }}>
        <div>
          <h2>Social</h2>
          <p className="muted" style={{ marginTop: 4 }}>Open to every Sime Darby Property park. Post, cheer and walk together.</p>
        </div>
        {DEMO_MODE && <span className="pill demo">Demo posts</span>}
      </div>

      <div className="seg" role="tablist">
        {[["feed", "Feed"], ["walks", "Group walks"]].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} className={view === k ? "on" : ""} onClick={() => setView(k)}>{l}</button>
        ))}
      </div>

      <div className="filters" role="group" aria-label="Show from">
        <button className={"pill" + (scope === "all" ? " on" : "")} aria-pressed={scope === "all"} onClick={() => setScope("all")}><Icon name="map" size={14} />All parks</button>
        <button className={"pill" + (scope === "mine" ? " on" : "")} aria-pressed={scope === "mine"} onClick={() => setScope("mine")}><Icon name="pin" size={14} />My park · {home.township.short}</button>
      </div>

      {view === "feed" ? <Feed {...props} scope={scope} /> : <Walks {...props} scope={scope} />}
    </div>
  );
}
