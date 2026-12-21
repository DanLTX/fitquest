import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import { startTracking, requestMotionPermission, haversine } from "../lib/tracking";
import { DEMO_MODE, pointsFor, effort, startOfDay } from "../lib/scoring";
import { kcal, km, fmt } from "../lib/metrics";
import Missions from "../components/Missions";
import Ring from "../components/Ring";
import Icon from "../components/Icon";
import Conditions from "../components/Conditions";

const REASONS = {
  speed_too_high: "moving faster than walking pace",
  steps_without_movement: "steps without moving on GPS",
  robotic_cadence: "a machine-like rhythm",
};

export default function Home({ profile, refreshProfile, home, toast, openReport, goTab }) {
  const parks = home.township.parks;
  const [parkIdx, setParkIdx] = useState(0);
  const [running, setRunning] = useState(false);
  const [live, setLive] = useState({ steps: 0, distance: 0, flagged: false });
  const [today, setToday] = useState(0);
  const [msg, setMsg] = useState("");
  const [version, setVersion] = useState(0);
  const handle = useRef(null);
  const park = parks[parkIdx] ?? parks[0];

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("activities")
        .select("type,value")
        .eq("user_id", profile.id)
        .eq("flagged", false)
        .gte("created_at", startOfDay());
      setToday((data ?? []).reduce((s, a) => s + effort(a), 0));
    })();
  }, [profile.points, version]);

  useEffect(() => () => handle.current?.stop(), []);

  async function start() {
    setMsg("");
    const ok = await requestMotionPermission();
    if (!ok) return setMsg("Motion access was denied. Allow it in your browser settings.");
    setLive({ steps: 0, distance: 0, flagged: false });
    handle.current = startTracking(setLive);
    setRunning(true);
  }

  async function stop() {
    handle.current?.stop();
    setRunning(false);
    const { steps, flagged, reason, pos } = live;
    if (steps === 0) return setMsg("No steps recorded.");

    if (!DEMO_MODE) {
      const d = pos ? haversine(pos, { latitude: park.lat, longitude: park.lng }) : Infinity;
      if (d > park.radius) return setMsg(`You were outside ${park.name}, so this walk was not saved.`);
    }

    if (!flagged) setToday((t) => t + steps);

    const { error } = await supabase.from("activities").insert({
      user_id: profile.id, type: "steps", value: steps,
      park: park.name, flagged, flag_reason: reason,
    });
    if (error) {
      if (!flagged) setToday((t) => t - steps);
      return setMsg(error.message);
    }
    if (!flagged) {
      await supabase.from("profiles").update({ points: profile.points + pointsFor(steps) }).eq("id", profile.id);
    }
    await refreshProfile();
    setVersion((v) => v + 1);
    if (flagged) setMsg(`Not counted: ${REASONS[reason] ?? reason}.`);
    else toast(`Saved ${fmt(steps)} steps in ${park.name}. +${pointsFor(steps)} pts`);
  }

  const total = today + (running ? live.steps : 0);
  const goal = profile.baseline_steps || 6000;
  const pct = Math.round((total / goal) * 100);

  return (
    <div className="page">
      <section className="hero" aria-label="Today's steps">
        <div className="hero-top">
          <label className="hero-place" style={{ position: "relative" }}>
            <Icon name="pin" size={15} />
            <span>{park.name}</span>
            {parks.length > 1 && <Icon name="down" size={14} />}
            {parks.length > 1 && (
              <select aria-label="Choose park" value={parkIdx} disabled={running} onChange={(e) => setParkIdx(+e.target.value)}>
                {parks.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
              </select>
            )}
          </label>
        </div>

        <div className="hero-main">
          <div>
            <div className="num hero-count" aria-live="polite">{total.toLocaleString()}</div>
            <div className="hero-label">steps today · goal {goal.toLocaleString()}</div>
          </div>
          <Ring value={total} max={goal} size={92} stroke={10}>
            <span className="num" style={{ fontSize: 30 }}>{Math.min(pct, 999)}%</span>
          </Ring>
        </div>

        <div className="hero-stats">
          <div><b>{running ? live.steps.toLocaleString() : "0"}</b><span>this walk</span></div>
          <div><b>{fmt(km(total), 1)} km</b><span>today</span></div>
          <div><b>{fmt(kcal(total))}</b><span>kcal burned</span></div>
        </div>

        {running && live.flagged && (
          <div className="warn-banner"><Icon name="alert" size={18} />This walk looks unusual ({REASONS[live.reason] ?? live.reason}) and may not count.</div>
        )}

        {running ? (
          <button className="btn btn-white btn-block" onClick={stop}><span className="rec-dot" />Stop and save walk</button>
        ) : (
          <button className="btn btn-white btn-block" onClick={start}><Icon name="route" size={20} />Start a walk</button>
        )}
        <p className="hero-msg">{running ? `Tracking in ${park.name}. Keep this screen open.` : msg}</p>
      </section>

      <div className="sec"><h3>Walk conditions</h3><span className="tiny">Live · Open-Meteo</span></div>
      <Conditions township={home.township} />

      <div className="quick">
        <button className="tap-card" onClick={() => openReport()}>
          <span className="tap-ico"><Icon name="shield" size={20} /></span>
          <b>Report a hazard</b>
          <span className="tiny">Dark streets, dengue water, broken paths</span>
        </button>
        <button className="tap-card" onClick={() => goTab("social", "walks")}>
          <span className="tap-ico"><Icon name="users" size={20} /></span>
          <b>Join a group walk</b>
          <span className="tiny">Meet neighbours at the park. More fun, more steps</span>
        </button>
      </div>

      <div className="sec"><h3>Daily missions</h3><button className="link-btn" onClick={() => goTab("cup")}>Township Cup</button></div>
      <Missions profile={profile} refreshProfile={refreshProfile} refreshKey={version} toast={toast} />
    </div>
  );
}
