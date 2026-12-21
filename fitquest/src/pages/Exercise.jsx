import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import ExerciseCam from "../components/ExerciseCam";
import BattleRoom from "../components/BattleRoom";
import Avatar, { ago } from "../components/Avatar";
import Icon from "../components/Icon";
import { REP_VALUE, effort, pointsFor, DEMO_MODE } from "../lib/scoring";
import { getConditions, aqiLevel } from "../lib/weather";
import { decodeHome } from "../lib/townships";
import { EXERCISE, tierOf, stakes, myRating, ladder, recentBattles, liveCount } from "../lib/battles";
import { demoLadder } from "../lib/demo";

const EX = {
  squat: { label: "Squats", icon: "squat", tip: "Stand side-on, feet shoulder-width.", value: "1 squat = 10 steps" },
  pushup: { label: "Push-ups", icon: "pushup", tip: "Side-on, phone low on the floor.", value: "1 push-up = 15 steps" },
};

function ExercisePick({ type, setType, ranked }) {
  return (
    <div className="ex-pick" role="radiogroup" aria-label="Exercise">
      {Object.entries(EX).map(([k, e]) => (
        <button key={k} role="radio" aria-checked={type === k} className={"ex-card" + (type === k ? " on" : "")} onClick={() => setType(k)}>
          <div className="ex-art"><Icon name={e.icon} size={52} stroke={1.6} /></div>
          <b>{e.label}</b>
          <div className="tiny">{ranked ? "60-second battle" : e.value}</div>
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- Ranked

function Ranked({ profile, refreshProfile, type, setType, room, setRoom }) {
  const [rating, setRating] = useState(null);
  const [board, setBoard] = useState([]);
  const [recent, setRecent] = useState([]);
  const [count, setCount] = useState({ live: 0, queue: 0 });

  const load = useCallback(async () => {
    const [r, b, h, c] = await Promise.all([myRating(profile.id, type), ladder(type), recentBattles(profile.id), liveCount()]);
    setRating(r);
    setBoard(b.length >= 3 || !DEMO_MODE ? b : [...b, ...demoLadder(type)].sort((x, y) => y.elo - x.elo));
    setRecent(h.filter((x) => x.exercise === type));
    setCount(c);
  }, [profile.id, type]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    const t = setInterval(() => liveCount().then(setCount), 15000);
    return () => clearInterval(t);
  }, []);

  if (room) {
    return (
      <BattleRoom profile={profile} exercise={type} rating={rating ?? { elo: 1000 }} bot={room === "bot"}
        refreshProfile={refreshProfile} onExit={() => { setRoom(null); load(); }} />
    );
  }

  const elo = rating?.elo ?? 1000;
  const tier = tierOf(elo);
  const games = rating ? rating.wins + rating.losses + rating.draws : 0;
  const even = stakes(elo, elo);

  return (
    <>
      <section className="rk-card" style={{ "--tier": tier.color }}>
        <div className="rk-top">
          <div>
            <span className="rk-label">{EXERCISE[type].label} rating</span>
            <b className="num rk-elo">{elo}</b>
            <span className="rk-tier"><i />{tier.name}{rating?.fresh || !games ? " · unranked yet" : ""}</span>
          </div>
          <div className="rk-wl">
            <div><b className="num">{rating?.wins ?? 0}</b><small>Wins</small></div>
            <div><b className="num">{rating?.losses ?? 0}</b><small>Losses</small></div>
            <div><b className="num">{rating?.draws ?? 0}</b><small>Draws</small></div>
          </div>
        </div>
        <button className="btn btn-primary btn-block rk-go" onClick={() => setRoom("ranked")}>
          <Icon name="bolt" size={20} />Find a ranked opponent
        </button>
        <p className="rk-note">
          <span className={"live-dot" + (count.live + count.queue ? " on" : "")} />
          {count.queue ? `${count.queue} waiting in the queue` : "Queue is quiet"}{count.live ? ` · ${count.live} battle${count.live > 1 ? "s" : ""} live` : ""}
          <span className="grow" />Win about +{even.win} / lose about −{even.lose}
        </p>
      </section>

      <ExercisePick type={type} setType={setType} ranked />

      <button className="tap-card bot-card" onClick={() => setRoom("bot")}>
        <span className="tap-ico"><Icon name="target" size={20} /></span>
        <span className="grow"><b>Warm up against a bot</b><span className="tiny">Same 60-second rules. Doesn't change your ELO.</span></span>
        <Icon name="chevron" size={18} />
      </button>

      <div className="sec"><h3>How ranked works</h3></div>
      <div className="card rk-rules">
        <div className="row"><b className="num">1</b><span>We match you with the closest-rated player in the queue.</span></div>
        <div className="row"><b className="num">2</b><span>10-second countdown, then 60 seconds. You see each other's reps live.</span></div>
        <div className="row"><b className="num">3</b><span>More full-range reps wins. The winner takes ELO from the loser: more for an upset.</span></div>
      </div>

      <div className="sec"><h3>{EXERCISE[type].label} ladder</h3></div>
      <div className="card">
        {board.length === 0 && <p className="empty">No ranked {EXERCISE[type].label.toLowerCase()} battles yet. Be the first on the ladder.</p>}
        {board.map((r, i) => {
          const t = tierOf(r.elo);
          return (
            <div key={r.user_id} className={"row" + (r.user_id === profile.id ? " me" : "")}>
              <span className={"rank" + (i < 3 ? ` r${i + 1}` : "")}>{i + 1}</span>
              <Avatar name={r.profiles.name} src={r.profiles.avatar_url} size={36} />
              <div className="grow">
                <b>{r.user_id === profile.id ? "You" : r.profiles.name}</b>{r.demo && <span className="pill demo" style={{ marginLeft: 6 }}>Demo</span>}
                <div className="tiny">{decodeHome(r.profiles.neighbourhood).township.short} · {r.wins}W {r.losses}L · <span style={{ color: t.color, fontWeight: 700 }}>{t.name}</span></div>
              </div>
              <span className="score num">{r.elo}</span>
            </div>
          );
        })}
      </div>

      {recent.length > 0 && (
        <>
          <div className="sec"><h3>Your recent battles</h3></div>
          <div className="card">
            {recent.map((b) => {
              const me = b.p1_id === profile.id ? 1 : 2;
              const d = me === 1 ? b.p1_delta : b.p2_delta;
              const won = b.winner_id === profile.id, lost = b.winner_id && !won;
              return (
                <div key={b.id} className="row">
                  <span className={"res " + (won ? "w" : lost ? "l" : "d")}>{won ? "W" : lost ? "L" : "D"}</span>
                  <div className="grow">
                    <b>vs {me === 1 ? b.p2_name : b.p1_name}</b>
                    <div className="tiny">{me === 1 ? b.p1_reps : b.p2_reps} – {me === 1 ? b.p2_reps : b.p1_reps} reps · {ago(b.finished_at)}</div>
                  </div>
                  <span className={"delta num " + (d >= 0 ? "up" : "down")}>{d >= 0 ? "+" : ""}{d}</span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </>
  );
}

// ---------------------------------------------------------------- Solo

function Solo({ profile, refreshProfile, home, toast, type, setType }) {
  const [active, setActive] = useState(false);
  const [msg, setMsg] = useState("");
  const [indoor, setIndoor] = useState(null);

  useEffect(() => {
    getConditions(home.township).then((c) => {
      const air = aqiLevel(c.aqi);
      if ((c.feels ?? 0) >= 35 || (c.aqi ?? 0) > 100) setIndoor(air && c.aqi > 100 ? air.label : `Feels like ${Math.round(c.feels)}°C outside`);
    }).catch(() => {});
  }, [home.township]);

  async function finish(reps) {
    setActive(false);
    if (reps === 0) return setMsg("No reps counted. Make sure your whole body is in frame.");
    const { error } = await supabase.from("activities").insert({ user_id: profile.id, type, value: reps });
    if (error) return setMsg(error.message);
    const pts = pointsFor(effort({ type, value: reps }));
    await supabase.from("profiles").update({ points: profile.points + pts }).eq("id", profile.id);
    await refreshProfile();
    setMsg("");
    toast(`Saved ${reps} ${EX[type].label.toLowerCase()}. +${pts} pts`);
  }

  if (active) return <ExerciseCam type={type} label={EX[type].label} onFinish={finish} />;

  return (
    <>
      {indoor && (
        <div className="card" style={{ marginBottom: 12, background: "var(--heat-tint)", boxShadow: "none" }}>
          <div className="cond">
            <div className="cond-badge"><Icon name="thermo" size={24} /></div>
            <div><h4>Good time to train indoors</h4><p>{indoor} in {home.township.short}.</p></div>
          </div>
        </div>
      )}

      <ExercisePick type={type} setType={setType} />

      <div className="sec"><h3>Set up in 10 seconds</h3></div>
      <div className="card steps-list">
        <div className="row"><span>Prop your phone about 2 m away</span></div>
        <div className="row"><span>{EX[type].tip}</span></div>
        <div className="row"><span>Good light, full body in frame</span></div>
      </div>

      <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} onClick={() => { setMsg(""); setActive(true); }}>
        <Icon name="camera" size={20} />Start {EX[type].label.toLowerCase()}
      </button>
      {msg && <p className="err" style={{ textAlign: "center" }}>{msg}</p>}
      <p className="tiny" style={{ margin: "14px 4px 0" }}>Points: {REP_VALUE.squat} steps of effort per squat, {REP_VALUE.pushup} per push-up. Only full-range reps count.</p>
    </>
  );
}

export default function Exercise(props) {
  const [mode, setMode] = useState(() => localStorage.getItem("fq_train") ?? "ranked");
  const [type, setType] = useState("pushup");
  const [room, setRoom] = useState(null); // null | "ranked" | "bot": a battle fills the screen
  const pick = (m) => { setMode(m); localStorage.setItem("fq_train", m); };

  if (room) return <div className="page"><Ranked {...props} type={type} setType={setType} room={room} setRoom={setRoom} /></div>;

  return (
    <div className="page">
      <div className="sec" style={{ marginTop: 6 }}>
        <div>
          <h2>{mode === "ranked" ? "Ranked 1v1" : "AI coach"}</h2>
          <p className="muted" style={{ marginTop: 4 }}>
            {mode === "ranked"
              ? "Live rep battles against a real neighbour. Your camera counts every rep; video never leaves your phone."
              : "Your camera counts every full rep on this phone. Video never leaves it."}
          </p>
        </div>
      </div>
      <div className="seg" role="tablist" aria-label="Training mode">
        <button role="tab" aria-selected={mode === "ranked"} className={mode === "ranked" ? "on" : ""} onClick={() => pick("ranked")}>Ranked battle</button>
        <button role="tab" aria-selected={mode === "solo"} className={mode === "solo" ? "on" : ""} onClick={() => pick("solo")}>Solo training</button>
      </div>
      {mode === "ranked" ? <Ranked {...props} type={type} setType={setType} room={room} setRoom={setRoom} /> : <Solo {...props} type={type} setType={setType} />}
    </div>
  );
}
