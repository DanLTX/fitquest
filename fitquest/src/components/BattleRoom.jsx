import { useCallback, useEffect, useRef, useState } from "react";
import ExerciseCam from "./ExerciseCam";
import Avatar from "./Avatar";
import Icon from "./Icon";
import {
  EXERCISE, findBattle, cancelBattle, submitBattle, finishBattle, watchBattle, repChannel, tierOf,
} from "../lib/battles";

const DURATION = 60;
const BOT_NAMES = ["Easy Bot", "Mid Bot", "Pro Bot"];

// One ranked battle, from the queue to the result.
// `bot`: an unranked practice opponent on this phone only (no server, no ELO).
export default function BattleRoom({ profile, exercise, rating, bot, onExit, refreshProfile }) {
  const [battle, setBattle] = useState(null);
  const [offset, setOffset] = useState(0);
  const [phase, setPhase] = useState("search"); // search | live | wait | result | error
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [mine, setMine] = useState(0);
  const [theirs, setTheirs] = useState(0);
  const mineRef = useRef(0);
  const chan = useRef(null);
  const submitted = useRef(false);
  const lastFinish = useRef(0);
  const ex = EXERCISE[exercise];

  const me = battle && (battle.p1_id === profile.id ? 1 : 2);
  const opp = battle && {
    name: me === 1 ? battle.p2_name : battle.p1_name,
    elo: me === 1 ? battle.p2_elo : battle.p1_elo,
  };
  const startsAt = battle?.starts_at ? new Date(battle.starts_at).getTime() - offset : null;
  const endsAt = startsAt ? startsAt + (battle.duration ?? DURATION) * 1000 : null;
  const counting = !!startsAt && now >= startsAt && now < endsAt;

  // ---- clock
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  // ---- queue (ranked) or instant bot match
  useEffect(() => {
    let stop = () => {};
    let gone = false;
    if (bot) {
      const lvl = Math.min(2, Math.max(0, Math.round((rating.elo - 900) / 200)));
      setBattle({
        id: "bot", bot: true, exercise, duration: DURATION, status: "live",
        p1_id: profile.id, p1_name: profile.name, p1_elo: rating.elo,
        p2_id: "bot", p2_name: BOT_NAMES[lvl], p2_elo: 900 + lvl * 200, botPace: [3.2, 2.5, 1.9][lvl],
        starts_at: new Date(Date.now() + 10000).toISOString(),
      });
      setPhase("live");
      return;
    }
    // find_battle is safe to repeat: it hands back the battle you are already in.
    // While waiting we call it every 5 s, which keeps our queue slot alive and
    // picks up the match even if the Realtime update is missed.
    let watching = null, beat;
    const ask = async () => {
      const r = await findBattle(exercise);
      if (gone) return;
      if (r.error) { setError(r.error); setPhase("error"); return; }
      setOffset(r.offset);
      setBattle((b) => (b && b.id === r.battle.id ? { ...b, ...r.battle } : r.battle));
      if (r.battle.status === "live") clearInterval(beat);
      if (watching !== r.battle.id) {
        stop();
        watching = r.battle.id;
        stop = watchBattle(r.battle.id, (row) => setBattle((b) => (b && b.id === row.id ? { ...b, ...row } : b)));
      }
    };
    ask();
    beat = setInterval(ask, 5000);
    return () => { gone = true; clearInterval(beat); stop(); };
  }, [bot, exercise, profile.id, profile.name, rating.elo]);

  // Waiting player gets matched
  useEffect(() => {
    if (phase === "search" && battle?.status === "live") setPhase("live");
    if (phase === "search" && battle?.status === "cancelled") { setError("The queue timed out. Try again."); setPhase("error"); }
  }, [battle?.status, phase]);

  // Leave the queue if the player backs out while searching
  const cancel = useCallback(async () => {
    if (battle && !battle.bot && battle.status === "waiting") await cancelBattle(battle.id);
    onExit();
  }, [battle, onExit]);

  // ---- live reps channel
  useEffect(() => {
    if (!battle || battle.bot || battle.status !== "live" || chan.current) return;
    chan.current = repChannel(battle.id, profile.id, (n) => setTheirs((t) => Math.max(t, n)));
    return () => { chan.current?.close(); chan.current = null; };
  }, [battle?.id, battle?.status, battle?.bot, profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const onReps = useCallback((n) => {
    mineRef.current = n;
    setMine(n);
    chan.current?.send(n);
  }, []);

  // Heartbeat so a late joiner still sees the score
  useEffect(() => {
    if (!counting || battle?.bot) return;
    const t = setInterval(() => chan.current?.send(mineRef.current), 3000);
    return () => clearInterval(t);
  }, [counting, battle?.bot]);

  // Bot reps
  useEffect(() => {
    if (!counting || !battle?.bot) return;
    let t;
    const tick = () => {
      t = setTimeout(() => { setTheirs((n) => n + 1); tick(); }, (battle.botPace + (Math.random() - 0.5) * 1.2) * 1000);
    };
    tick();
    return () => clearTimeout(t);
  }, [counting, battle?.bot, battle?.botPace]);

  // ---- end of round: submit, then wait for the server's result
  useEffect(() => {
    if (phase !== "live" || !endsAt || now < endsAt || submitted.current) return;
    submitted.current = true;
    setPhase(battle.bot ? "result" : "wait");
    if (battle.bot) return;
    (async () => {
      for (let i = 0; i < 5; i++) {
        const r = await submitBattle(battle.id, mineRef.current);
        if (!r.error) { setBattle((b) => ({ ...b, ...r.battle })); return; }
        if (!/still running/i.test(r.error)) { setError(r.error); return; }
        await new Promise((ok) => setTimeout(ok, 1200));
      }
    })();
  }, [phase, now, endsAt, battle]);

  // Opponent dropped: ask the server to settle 20 s after the end
  useEffect(() => {
    if (phase !== "wait" || !endsAt || now < endsAt + 21000 || battle.status === "done") return;
    if (now - lastFinish.current < 4000) return;
    lastFinish.current = now;
    finishBattle(battle.id).then((r) => { if (r.battle) setBattle((b) => ({ ...b, ...r.battle })); });
  }, [phase, now, endsAt, battle]);

  useEffect(() => {
    if (phase === "wait" && battle?.status === "done") {
      setPhase("result");
      refreshProfile?.();
    }
  }, [phase, battle?.status, refreshProfile]);

  // ---------------------------------------------------------------- views

  if (phase === "error") {
    return (
      <div className="page">
        <div className="card battle-msg">
          <Icon name="alert" size={28} />
          <h3>Couldn't start a ranked match</h3>
          <p className="muted">{error}</p>
          <button className="btn btn-primary btn-block" onClick={onExit}>Back</button>
        </div>
      </div>
    );
  }

  if (phase === "result") return <Result battle={battle} me={me} mine={mine} theirs={theirs} ex={ex} onExit={onExit} />;

  const countdown = startsAt && now < startsAt ? Math.ceil((startsAt - now) / 1000) : null;
  const left = endsAt ? Math.max(0, Math.ceil((endsAt - now) / 1000)) : DURATION;
  const lead = mine - theirs;

  return (
    <ExerciseCam type={exercise} label={ex.label} counting={counting} onReps={onReps}
      footer={phase === "search"
        ? <button className="btn btn-ghost btn-block" onClick={cancel}>Leave the queue</button>
        : phase === "wait"
          ? <p className="muted" style={{ textAlign: "center" }}>Time! Checking the result with the server…</p>
          : <>
              <p className="tiny" style={{ textAlign: "center" }}>Only full-range reps count. Keep your whole body in frame.</p>
              <button className="btn btn-ghost btn-block" style={{ marginTop: 10 }} onClick={onExit}>
                {battle?.bot ? "Stop practice" : "Leave match (counts as 0 reps)"}
              </button>
            </>}>

      {phase === "search" ? (
        <div className="b-search">
          <div className="b-radar"><span /><span /><Icon name="users" size={28} /></div>
          <b>Finding a {ex.one} opponent…</b>
          <span>{rating.elo} ELO · {tierOf(rating.elo).name}. Set up your phone while you wait.</span>
        </div>
      ) : (
        <>
          <div className="b-score">
            <div className={"b-side" + (lead > 0 ? " ahead" : "")}>
              <Avatar name={profile.name} src={profile.avatar_url} size={30} />
              <div><b>You</b><small>{me === 1 ? battle.p1_elo : battle.p2_elo}</small></div>
              <span className="num">{mine}</span>
            </div>
            <div className={"b-clock" + (left <= 10 && counting ? " hot" : "")}>
              <span className="num">{countdown ? "–" : left}</span><small>sec</small>
            </div>
            <div className={"b-side them" + (lead < 0 ? " ahead" : "")}>
              <span className="num">{theirs}</span>
              <div><b>{opp?.name}</b><small>{opp?.elo}{battle?.bot ? " · bot" : ""}</small></div>
              <Avatar name={opp?.name ?? "?"} size={30} />
            </div>
          </div>
          {countdown && (
            <div className="b-count" key={countdown}>
              <span className="num">{countdown}</span>
              <small>{countdown > 3 ? `vs ${opp?.name}` : "Get ready"}</small>
            </div>
          )}
          {!countdown && counting && now - startsAt < 1200 && <div className="b-count go"><span className="num">GO!</span></div>}
        </>
      )}
    </ExerciseCam>
  );
}

function Result({ battle, me, mine, theirs, ex, onExit }) {
  const myReps = battle.bot ? mine : me === 1 ? battle.p1_reps : battle.p2_reps;
  const oppReps = battle.bot ? theirs : me === 1 ? battle.p2_reps : battle.p1_reps;
  const delta = battle.bot ? null : me === 1 ? battle.p1_delta : battle.p2_delta;
  const oldElo = me === 1 ? battle.p1_elo : battle.p2_elo;
  const outcome = myReps > oppReps ? "win" : myReps < oppReps ? "loss" : "draw";
  const oppName = me === 1 ? battle.p2_name : battle.p1_name;
  const title = { win: "Victory!", loss: "Defeat", draw: "Draw" }[outcome];
  const pts = { win: 30, draw: 10, loss: 5 }[outcome];

  return (
    <div className="page">
      <section className={"b-result " + outcome}>
        <span className="pill">{battle.bot ? "Practice vs bot · unranked" : `Ranked ${ex.label}`}</span>
        <h2 className="num">{title}</h2>
        <div className="b-final">
          <div><span className="num">{myReps}</span><small>You</small></div>
          <i>vs</i>
          <div><span className="num">{oppReps}</span><small>{oppName}</small></div>
        </div>
        {delta != null ? (
          <div className="b-elo">
            <span className="num">{delta >= 0 ? "+" : ""}{delta}</span>
            <small>ELO · now {oldElo + delta} ({tierOf(oldElo + delta).name}) · +{pts} pts</small>
          </div>
        ) : (
          <div className="b-elo"><small>Bot matches don't change your ELO. Find a real opponent to climb.</small></div>
        )}
      </section>
      <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} onClick={onExit}>Back to Ranked</button>
    </div>
  );
}

