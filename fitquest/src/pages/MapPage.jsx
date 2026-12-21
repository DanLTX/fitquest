import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { TOWNSHIPS } from "../lib/townships";
import { listReports, categoryOf } from "../lib/reports";
import { demoTownships, demoReports } from "../lib/demo";
import { DEMO_MODE } from "../lib/scoring";
import { parkStandings } from "../lib/parks";
import { fmt } from "../lib/metrics";
import Icon from "../components/Icon";
import Sheet from "../components/Sheet";
import { renderToStaticMarkup } from "react-dom/server";

const svg = (name, size = 16) => renderToStaticMarkup(<Icon name={name} size={size} stroke={2.4} />);
const ago = (iso) => {
  const h = Math.round((Date.now() - new Date(iso)) / 36e5);
  return h < 1 ? "just now" : h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};

export default function MapPage({ home, openReport }) {
  const el = useRef(null);
  const map = useRef(null);
  const layers = useRef({});
  const [show, setShow] = useState({ townships: true, parks: true, reports: true });
  const [reports, setReports] = useState([]);
  const [standings, setStandings] = useState([]);
  const [picked, setPicked] = useState(null);
  const [zoom, setZoom] = useState(10);
  const close = zoom >= 13; // parks and pins only once zoomed into a township
  const demoT = DEMO_MODE ? demoTownships() : {};

  useEffect(() => {
    (async () => {
      const since = new Date(Date.now() - 14 * 864e5).toISOString();
      const real = await listReports(since);
      setReports([...real, ...(DEMO_MODE ? demoReports() : [])]);
      setStandings(await parkStandings());
    })();
  }, []);

  // Build the map once
  useEffect(() => {
    const m = L.map(el.current, { zoomControl: false, attributionControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(m);
    m.fitBounds(L.latLngBounds(TOWNSHIPS.map((t) => [t.lat, t.lng])), { padding: [48, 40] });
    m.on("zoomend", () => setZoom(m.getZoom()));
    map.current = m;
    layers.current = { townships: L.layerGroup().addTo(m), parks: L.layerGroup().addTo(m), reports: L.layerGroup().addTo(m), me: L.layerGroup().addTo(m) };
    return () => m.remove();
  }, []);

  // Townships + parks
  useEffect(() => {
    const { townships, parks } = layers.current;
    townships.clearLayers(); parks.clearLayers();
    TOWNSHIPS.forEach((t) => {
      const d = demoT[t.id] ?? { avg: 40 };
      const size = Math.round(28 + Math.min(d.avg, 160) / 7);
      const mine = t.id === home.township.id;
      const icon = L.divIcon({
        className: "", iconSize: [size, size], iconAnchor: [size / 2, size / 2],
        html: `<div class="t-marker${mine ? " mine" : ""}" style="width:${size}px;height:${size}px;font-size:${Math.round(size / 3)}px">${d.avg || ""}</div><span class="t-label">${t.short}</span>`,
      });
      L.marker([t.lat, t.lng], { icon, title: t.name, keyboard: true, zIndexOffset: mine ? 500 : 0 })
        .on("click", () => setPicked(t)).addTo(townships);
      t.parks.forEach((p) => {
        const s = standings.find((x) => x.park === p.name);
        const top = s && s.rank <= 3;
        L.marker([p.lat, p.lng], { icon: L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 15], html: `<div class="p-pin${top ? " top" : ""}">${s ? s.rank : ""}</div>` }), title: p.name })
          .bindPopup(`<b>${p.name}</b><br>${t.name}` + (s ? `<br>#${s.rank} in the Park Cup · ${fmt(s.steps)} steps this week${s.captain ? `<br>Captain: ${s.captain}` : ""}${s.demo ? " <small>(incl. demo)</small>" : ""}` : ""))
          .addTo(parks);
      });
    });
  }, [home.township.id, standings]);

  // Reports
  useEffect(() => {
    const { reports: lr } = layers.current;
    lr.clearLayers();
    reports.forEach((r) => {
      if (r.lat == null) return;
      const c = categoryOf(r.kind, r.category);
      L.marker([r.lat, r.lng], {
        icon: L.divIcon({ className: "", iconSize: [30, 30], iconAnchor: [15, 30], html: `<div class="r-pin ${r.kind}">${svg(c.icon, 15)}</div>` }),
        title: c.label,
      }).bindPopup(`<b>${c.label}</b>${r.demo ? " <small>(demo)</small>" : ""}<br>${r.note ?? ""}<br><small>${ago(r.created_at)}</small>`).addTo(lr);
    });
  }, [reports]);

  // Layer toggles
  useEffect(() => {
    const m = map.current;
    ["townships", "parks", "reports"].forEach((k) => {
      const lg = layers.current[k];
      const on = show[k] && (k === "townships" || close);
      if (on && !m.hasLayer(lg)) lg.addTo(m);
      if (!on && m.hasLayer(lg)) m.removeLayer(lg);
    });
  }, [show, close]);

  function locate() {
    navigator.geolocation?.getCurrentPosition((p) => {
      const ll = [p.coords.latitude, p.coords.longitude];
      layers.current.me.clearLayers();
      L.marker(ll, { icon: L.divIcon({ className: "", iconSize: [18, 18], html: '<div class="me-dot"></div>' }) }).addTo(layers.current.me);
      map.current.flyTo(ll, 15, { duration: 1 });
    }, () => map.current.flyTo([home.township.lat, home.township.lng], 14, { duration: 1 }));
  }

  function zoomTo(t) {
    setPicked(null);
    map.current.flyTo([t.parks[0].lat, t.parks[0].lng], 15, { duration: 1.1 });
  }

  const tReports = picked ? reports.filter((r) => r.township === picked.id) : [];
  const toggle = (k) => setShow((s) => ({ ...s, [k]: !s[k] }));

  return (
    <div className="page">
      <div className="sec" style={{ marginTop: 6 }}>
        <div>
          <h2>Township map</h2>
          <p className="muted" style={{ marginTop: 4 }}>{close ? "Parks show their Park Cup rank. Orange pins are hazards neighbours reported." : `${TOWNSHIPS.length} Sime Darby Property townships. Bigger circle, more active today. Tap one to zoom in.`}</p>
        </div>
      </div>
      <div className="map-wrap">
        <div ref={el} className="map" aria-label="Map of Sime Darby Property townships" />
        <div className="map-fab" style={{ top: 12 }}>
          <button className="icon-btn" aria-label="Show my location" onClick={locate}><Icon name="locate" size={20} /></button>
          <button className="icon-btn" aria-label="Show all townships" onClick={() => map.current.flyToBounds(L.latLngBounds(TOWNSHIPS.map((t) => [t.lat, t.lng])), { padding: [48, 40], duration: 1 })}><Icon name="map" size={20} /></button>
          <button className="icon-btn" aria-label="Report a hazard here" style={{ background: "var(--red)", color: "#fff", borderColor: "var(--red)" }} onClick={() => openReport()}><Icon name="plus" size={22} /></button>
        </div>
        <div className="map-legend">
          {[["townships", "Townships", "map"], ["parks", "Park Cup", "trophy"], ["reports", "Hazards", "alert"]].map(([k, label, ic]) => (
            <button key={k} className="pill" aria-pressed={show[k]} onClick={() => toggle(k)} style={{ border: 0, cursor: "pointer", minHeight: 32, opacity: show[k] ? 1 : 0.5 }}>
              <Icon name={ic} size={14} />{label}
            </button>
          ))}
        </div>
      </div>

      {picked && (
        <Sheet title={picked.name} onClose={() => setPicked(null)} aside={<p className="muted" style={{ marginTop: 4 }}>{picked.area}</p>}>
          <p style={{ color: "var(--ink-2)" }}>{picked.fact}</p>
          {picked.since && <p className="tiny" style={{ marginTop: 6 }}>Built on the former {picked.since}.</p>}
          <div className="tiles" style={{ marginTop: 14 }}>
            <div className="tile"><b className="num">{demoT[picked.id]?.avg ?? 0}</b><span>avg score today{DEMO_MODE ? " (demo)" : ""}</span></div>
            <div className="tile"><b className="num">{tReports.length}</b><span>hazards, 14 days</span></div>
          </div>
          <h3 style={{ marginTop: 6 }}>Park Cup</h3>
          {picked.parks.map((p) => {
            const s = standings.find((x) => x.park === p.name);
            return (
              <div key={p.name} className="row">
                <span className={"rank" + (s && s.rank <= 3 ? " r" + s.rank : "")}>{s ? s.rank : "–"}</span>
                <span className="grow"><b>{p.name}</b>{s && <div className="tiny">{fmt(s.steps)} steps this week{s.captain ? ` · Captain ${s.captain}` : ""}</div>}</span>
              </div>
            );
          })}
          <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} onClick={() => zoomTo(picked)}>
            <Icon name="map" size={20} />Zoom into {picked.short}
          </button>
        </Sheet>
      )}
    </div>
  );
}
