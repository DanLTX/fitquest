import { useEffect, useState } from "react";
import Icon from "./Icon";
import { getConditions, heatLevel, aqiLevel, bestWindow } from "../lib/weather";

const hh = (d) => d.toLocaleTimeString("en-MY", { hour: "numeric", hour12: true }).replace(" ", "").toLowerCase();

export default function Conditions({ township }) {
  const [c, setC] = useState(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    let live = true;
    setC(null); setErr(false);
    getConditions(township).then((d) => live && setC(d)).catch(() => live && setErr(true));
    return () => { live = false; };
  }, [township]);

  if (err) return <div className="card"><p className="muted">Live heat and air data is offline. Walk in the shade and carry water.</p></div>;
  if (!c) return <div className="card" aria-busy="true"><p className="muted">Checking heat and air in {township.short}…</p></div>;

  const heat = heatLevel(c.feels, c.uv);
  const air = aqiLevel(c.aqi);
  const best = bestWindow(c.hours);
  const hours = c.hours.filter((_, i) => i % 2 === 0).slice(0, 8);

  return (
    <div className="card">
      <div className="cond">
        <div className={"cond-badge " + heat.key}><Icon name={heat.key === "ok" ? "sun" : "thermo"} size={26} /></div>
        <div>
          <h4>{heat.label}</h4>
          <p>Feels like {Math.round(c.feels)}°C · UV {Math.round(c.uv)} in {township.short}</p>
        </div>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 12 }}>
        {best && <span className="pill green"><Icon name="sparkle" size={14} />Best walk {hh(best.time)}, {Math.round(best.feels)}°C</span>}
        {air && <span className={"pill " + air.tone}><Icon name="air" size={14} />{air.label}</span>}
      </div>
      <div className="hours" aria-label="Feels-like temperature by hour">
        {hours.map((h) => (
          <div key={h.time.toISOString()} className="hour">
            <span className="hcol"><i className={(h.feels >= 38 ? "hot" : h.feels >= 33 ? "warm" : "") + (best && h.time.getTime() === best.time.getTime() ? " best" : "")}
              style={{ height: Math.round(30 + Math.max(0, Math.min(1, (h.feels - 24) / 18)) * 70) + "%" }} /></span>
            <b>{Math.round(h.feels)}°</b>{hh(h.time)}
          </div>
        ))}
      </div>
    </div>
  );
}
