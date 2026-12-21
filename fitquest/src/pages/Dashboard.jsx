import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { listReports, categoryOf, isShared } from "../lib/reports";
import { DEMO_MODE } from "../lib/scoring";
import { demoReports } from "../lib/demo";
import Icon from "../components/Icon";

export default function Dashboard({ home }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    (async () => {
      const since = new Date(Date.now() - 7 * 864e5).toISOString();
      const { data } = await supabase
        .from("activities")
        .select("user_id,type,value,park,flagged,created_at")
        .not("type", "like", "mission:%")
        .gte("created_at", since);
      const rows = data ?? [];
      const byHour = Array(24).fill(0);
      const byPark = {};
      rows.forEach((r) => {
        byHour[new Date(r.created_at).getHours()]++;
        if (r.park) byPark[r.park] = (byPark[r.park] ?? 0) + 1;
      });
      const reports = [...(await listReports(since)), ...(DEMO_MODE ? demoReports() : [])]
        .filter((r) => r.township === home.township.id);
      const byCat = {};
      reports.filter((r) => r.kind === "hazard").forEach((r) => { byCat[r.category] = (byCat[r.category] ?? 0) + 1; });
      setStats({
        users: new Set(rows.map((r) => r.user_id)).size,
        sessions: rows.length,
        flagged: rows.filter((r) => r.flagged).length,
        hazards: reports.filter((r) => r.kind === "hazard").length,
        byHour, byPark, byCat, demo: DEMO_MODE,
      });
    })();
  }, [home.township.id]);

  if (!stats) return <div className="card"><p className="empty">Loading township insights…</p></div>;
  const max = Math.max(...stats.byHour, 1);
  const catMax = Math.max(...Object.values(stats.byCat), 1);
  const parkMax = Math.max(...Object.values(stats.byPark), 1);

  return (
    <>
      <p className="muted" style={{ margin: "0 2px 12px" }}>
        What {home.township.name} residents did in the last 7 days. Built for the township team to plan lighting, patrols, classes and community events.
      </p>
      <div className="tiles">
        <div className="tile"><b className="num">{stats.users}</b><span>active residents</span></div>
        <div className="tile"><b className="num">{stats.sessions}</b><span>verified sessions</span></div>
        <div className="tile"><b className="num">{stats.hazards}</b><span>open hazards{stats.demo ? " (incl. demo)" : ""}</span></div>
        <div className="tile"><b className="num">{stats.flagged}</b><span>cheat attempts blocked</span></div>
      </div>

      <div className="card">
        <h3>When residents move</h3>
        <div className="tiny">Sessions by hour. Use it to time lighting and patrols.</div>
        <div className="bars">
          {stats.byHour.map((n, h) => (
            <div key={h} className={"bar" + (n ? "" : " zero")} title={`${h}:00, ${n} sessions`} style={{ height: Math.max((n / max) * 100, 3) + "%" }} />
          ))}
        </div>
        <div className="axis"><span>12am</span><span>6am</span><span>12pm</span><span>6pm</span><span>11pm</span></div>
      </div>

      <div className="card">
        <h3>Hazards to fix</h3>
        <div className="tiny">{isShared() ? "From residents' reports" : "Reports saved on this phone until the Supabase table is set up"}</div>
        {Object.keys(stats.byCat).length === 0 && <p className="empty">No hazards reported. Nice.</p>}
        {Object.entries(stats.byCat).sort((a, b) => b[1] - a[1]).map(([c, n]) => (
          <div key={c} className="hbar">
            <span style={{ display: "flex", gap: 8, alignItems: "center" }}><Icon name={categoryOf("hazard", c).icon} size={16} />{categoryOf("hazard", c).label}</span>
            <b>{n}</b>
            <div className="bar-track"><div className="bar-fill" style={{ width: (n / catMax) * 100 + "%" }} /></div>
          </div>
        ))}
      </div>

      <div className="card">
        <h3>Busiest parks</h3>
        {Object.keys(stats.byPark).length === 0 && <p className="empty">No park walks logged this week.</p>}
        {Object.entries(stats.byPark).sort((a, b) => b[1] - a[1]).map(([p, n]) => (
          <div key={p} className="hbar">
            <span>{p}</span><b>{n}</b>
            <div className="bar-track"><div className="bar-fill" style={{ width: (n / parkMax) * 100 + "%" }} /></div>
          </div>
        ))}
      </div>
    </>
  );
}
