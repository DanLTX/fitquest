import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { effort, dailyScore, startOfDay, DEMO_MODE } from "../lib/scoring";
import { TOWNSHIPS, decodeHome } from "../lib/townships";
import { demoTownships, demoResidents } from "../lib/demo";
import { parkStandings } from "../lib/parks";
import { fmt } from "../lib/metrics";
import Icon from "../components/Icon";
import Avatar from "../components/Avatar";
import Sheet from "../components/Sheet";
import Dashboard from "./Dashboard";


function Podium({ items, mine }) {
  const top = [items[1], items[0], items[2]];
  return (
    <div className="podium" aria-hidden="true">
      {top.map((t, i) => t ? (
        <div key={t.key} className="pod">
          <b>{t.label}{t.key === mine ? " (you)" : ""}</b>
          <span>{t.stat ?? `${t.avg} pts avg`}</span>
          <div className="blk">{[2, 1, 3][i]}</div>
        </div>
      ) : <div key={i} />)}
    </div>
  );
}

function Rows({ items, mine, unit = "active" }) {
  return items.map((t, i) => (
    <div key={t.key} className={"row" + (t.key === mine ? " me" : "")}>
      <span className={"rank" + (i < 3 ? " r" + (i + 1) : "")}>{i + 1}</span>
      <div className="grow">
        <b>{t.label}{t.key === mine && " · yours"}</b>
        <div className="bar-track"><div className="bar-fill" style={{ width: Math.min(t.avg / 2, 100) + "%" }} /></div>
        <div className="tiny">{t.n} {unit}{t.sub ? ` · ${t.sub}` : ""}</div>
      </div>
      <span className="num score">{t.avg}</span>
    </div>
  ));
}

export default function Leaderboard({ profile, home }) {
  const [rows, setRows] = useState([]);
  const [view, setView] = useState("parks");
  const [parks, setParks] = useState(null);
  const [insights, setInsights] = useState(false);

  async function load() {
    const { data, error } = await supabase
      .from("activities")
      .select("user_id,type,value,profiles(name,league,neighbourhood,baseline_steps)")
      .eq("flagged", false)
      .gte("created_at", startOfDay());
    if (error) return console.error(error);
    const byUser = {};
    for (const a of data) {
      if (!a.profiles || a.type.startsWith("mission:")) continue;
      const u = (byUser[a.user_id] ??= { user_id: a.user_id, ...a.profiles, total: 0 });
      u.total += effort(a);
    }
    setRows(Object.values(byUser)
      .map((u) => ({ ...u, score: dailyScore(u.total, u.baseline_steps), home: decodeHome(u.neighbourhood) }))
      .filter((u) => u.total > 0));
  }

  useEffect(() => {
    load();
    parkStandings().then(setParks);
    const ch = supabase
      .channel("cup")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "activities" }, load)
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, []);

  const demoT = DEMO_MODE ? demoTownships() : {};
  const townships = TOWNSHIPS.map((t) => {
    const real = rows.filter((r) => r.home.township.id === t.id);
    const d = demoT[t.id] ?? { n: 0, avg: 0 };
    const n = real.length + d.n;
    const sum = real.reduce((s, r) => s + r.score, 0) + d.n * d.avg;
    return { key: t.id, label: t.name, n, avg: n ? Math.round(sum / n) : 0, sub: t.area };
  }).filter((t) => t.n > 0).sort((a, b) => b.avg - a.avg);

  let league = rows.filter((r) => r.league === profile.league);
  if (DEMO_MODE && league.length < 5) league = [...league, ...demoResidents(home.township, profile.league)];
  league = league.sort((a, b) => b.score - a.score);

  const myRank = townships.findIndex((t) => t.key === home.township.id) + 1;
  const parkRows = (parks ?? []).map((p) => ({
    key: p.township, label: p.short, avg: p.steps, stat: `${fmt(p.steps / 1000, 0)}k steps`,
    n: p.n, sub: `${p.park}${p.captain ? ` · Captain ${p.captain}` : ""}`,
  }));
  const mine = (parks ?? []).find((p) => p.township === home.township.id);

  return (
    <div className="page">
      <div className="sec" style={{ marginTop: 6 }}>
        <div>
          <h2>Township Cup</h2>
          <p className="muted" style={{ marginTop: 4 }}>
            {view === "parks"
              ? (mine ? <>{home.township.short} is <b>#{mine.rank}</b> of {parks.length} parks this week</> : "Walk in your park to put it on the board")
              : myRank ? <>{home.township.name} is <b>#{myRank}</b> of {townships.length} today</> : "No activity yet today"}
          </p>
        </div>
        <button className="chip" onClick={() => setInsights(true)}><Icon name="chart" size={16} />Insights</button>
      </div>
      {DEMO_MODE && <p className="tiny" style={{ margin: "-4px 2px 10px" }}><span className="pill demo">Demo figures</span> blended in until residents join.</p>}

      <div className="seg" role="tablist">
        <button role="tab" aria-selected={view === "parks"} className={view === "parks" ? "on" : ""} onClick={() => setView("parks")}>This week</button>
        <button role="tab" aria-selected={view === "township"} className={view === "township" ? "on" : ""} onClick={() => setView("township")}>Today</button>
        <button role="tab" aria-selected={view === "league"} className={view === "league" ? "on" : ""} onClick={() => setView("league")} >League</button>
      </div>

      {view === "parks" && (<>
        {!parks ? <div className="card"><p className="empty">Counting this week's park steps…</p></div>
          : parkRows.length === 0 ? <div className="card"><p className="empty">No park walks yet this week. Start one to score for your park.</p></div>
          : <>
            <Podium items={parkRows} mine={home.township.id} />
            <div className="card park-rows">
              {parkRows.map((t, i) => (
                <div key={t.key} className={"row" + (t.key === home.township.id ? " me" : "")}>
                  <span className={"rank" + (i < 3 ? " r" + (i + 1) : "")}>{i + 1}</span>
                  <div className="grow">
                    <b>{t.label}{t.key === home.township.id && " · yours"}</b>
                    <div className="bar-track"><div className="bar-fill" style={{ width: (t.avg / parkRows[0].avg) * 100 + "%" }} /></div>
                    <div className="tiny">{t.n} residents · {t.sub}</div>
                  </div>
                  <span className="num score">{t.stat.replace(" steps", "")}</span>
                </div>
              ))}
            </div>
          </>}
      </>)}

      {view === "township" && (townships.length === 0 ? <div className="card"><p className="empty">No activity yet today. Start a walk to put your township on the board.</p></div> : <>
        <Podium items={townships} mine={home.township.id} />
        <div className="card"><Rows items={townships} mine={home.township.id} /></div>
      </>)}


      {view === "league" && (
        <div className="card">
          {league.length === 0 && <p className="empty">No one in your league has moved yet today.</p>}
          {league.map((r, i) => (
            <div key={r.user_id} className={"row" + (r.user_id === profile.id ? " me" : "")}>
              <span className={"rank" + (i < 3 ? " r" + (i + 1) : "")}>{i + 1}</span>
              <Avatar name={r.name} />
              <div className="grow">
                <b>{r.name}{r.user_id === profile.id && " (you)"}</b>
                <div className="tiny">{decodeHome(r.neighbourhood).township.short}{r.demo ? " · demo" : ""}</div>
              </div>
              <span className="num score">{r.score}</span>
            </div>
          ))}
        </div>
      )}

      <p className="tiny" style={{ margin: "12px 4px" }}>
        {view === "parks"
          ? "Each township is one team with one park. It scores every verified step and rep since Monday, and its captain is its top mover. The board resets every Monday."
          : <>Score is today's verified effort against each person's own goal (100 = goal met, capped at 200), so every fitness level competes fairly. A team's score is the average of its active members.</>}
      </p>

      {insights && (
        <Sheet title="Township insights" onClose={() => setInsights(false)}>
          <Dashboard home={home} />
        </Sheet>
      )}
    </div>
  );
}
