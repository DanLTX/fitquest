import { useState } from "react";
import Sheet from "./Sheet";
import Icon from "./Icon";
import { HAZARDS, addReport } from "../lib/reports";
import { REPORT_POINTS } from "../lib/scoring";
import { supabase } from "../lib/supabase";

function here() {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    navigator.geolocation.getCurrentPosition(
      (p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => res(null),
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 }
    );
  });
}

export default function ReportSheet({ profile, home, onClose, onSaved }) {
  const kind = "hazard";
  const [cat, setCat] = useState(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit() {
    if (!cat) return setErr("Pick what you found.");
    setBusy(true); setErr("");
    const pos = (await here()) ?? { lat: home.township.parks[0].lat, lng: home.township.parks[0].lng };
    const res = await addReport({
      user_id: profile.id, township: home.township.id, precinct: null,
      kind, category: cat, note: note.trim() || null, lat: pos.lat, lng: pos.lng,
    });
    await supabase.from("profiles").update({ points: profile.points + REPORT_POINTS }).eq("id", profile.id);
    setBusy(false);
    onSaved(res.shared
      ? `Thanks! Sent to ${home.township.short} management. +${REPORT_POINTS} pts`
      : `Saved on this phone. +${REPORT_POINTS} pts`);
  }

  return (
    <Sheet title="Report a hazard" onClose={onClose}
      aside={<p className="muted" style={{ marginTop: 4 }}>{home.township.name}</p>}>
      <p className="muted" style={{ margin: "0 2px 12px" }}>Help neighbours walk safely. Your township team sees every report.</p>
      <div className="choices">
        {HAZARDS.map((c) => (
          <button key={c.id} type="button" aria-pressed={cat === c.id}
            className={"choice" + (cat === c.id ? " on" : "")}
            onClick={() => setCat(c.id)}>
            <Icon name={c.icon} size={22} />{c.label}
          </button>
        ))}
      </div>
      <label className="field">
        <span>Details (optional)</span>
        <textarea value={note} maxLength={200} onChange={(e) => setNote(e.target.value)}
          placeholder="e.g. Lamp post near the lake bridge is out" />
      </label>
      <p className="tiny" style={{ marginTop: 8 }}>Your current location is attached so the township team can find it.</p>
      {err && <p className="err">{err}</p>}
      <button className="btn btn-block btn-primary" style={{ marginTop: 14 }} disabled={busy} onClick={submit}>
        {busy ? "Sending…" : `Send report · +${REPORT_POINTS} pts`}
      </button>
    </Sheet>
  );
}
