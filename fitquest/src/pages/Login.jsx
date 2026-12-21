import { useState } from "react";
import { supabase } from "../lib/supabase";
import { TOWNSHIPS, encodeHome, townshipById } from "../lib/townships";
import Logo from "../components/Logo";

export default function Login({ onDone }) {
  const [mode, setMode] = useState("signup");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [tid, setTid] = useState(TOWNSHIPS[0].id);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const t = townshipById(tid);

  async function submit(e) {
    e.preventDefault();
    setErr(""); setBusy(true);
    try {
      if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password });
        if (error) return setErr(error.message);
        if (!data.session) return setErr("Turn off 'Confirm email' in Supabase Auth settings, then try again.");
        const { error: e2 } = await supabase.from("profiles")
          .insert({ id: data.user.id, name, neighbourhood: encodeHome(tid) });
        if (e2) return setErr(e2.message);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) return setErr(error.message);
      }
      onDone();
    } finally { setBusy(false); }
  }

  return (
    <div className="login">
      <div className="login-hero">
        <div className="brand-row"><Logo size={34} white />FitQuest</div>
        <h1 className="num">Move for your township.</h1>
        <p>Walk the parks of your Sime Darby Property township, count reps with an AI coach, join group walks with neighbours and lead your park up the Cup.</p>
        <div className="login-stats">
          <span className="pill">{TOWNSHIPS.length} townships</span>
          <span className="pill">Group walks</span>
          <span className="pill">1 Township Cup</span>
        </div>
      </div>

      <form className="card login-card" onSubmit={submit}>
        <div className="seg" role="tablist">
          <button type="button" role="tab" aria-selected={mode === "signup"} className={mode === "signup" ? "on" : ""} onClick={() => setMode("signup")}>Join</button>
          <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "on" : ""} onClick={() => setMode("login")}>Log in</button>
        </div>

        {mode === "signup" && (
          <>
            <label className="field"><span>Display name</span>
              <input value={name} autoComplete="nickname" onChange={(e) => setName(e.target.value)} required /></label>
            <label className="field"><span>Your township</span>
              <select value={tid} onChange={(e) => setTid(e.target.value)}>
                {TOWNSHIPS.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.area}</option>)}
              </select></label>
            <p className="tiny" style={{ marginTop: 8 }}>Your park: {t.parks[0].name}</p>
          </>
        )}
        <label className="field"><span>Email</span>
          <input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="field"><span>Password</span>
          <input type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={6} placeholder="At least 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn btn-primary btn-block" style={{ marginTop: 16 }} type="submit" disabled={busy}>
          {busy ? "One moment…" : mode === "signup" ? `Join ${t.short}` : "Log in"}
        </button>
      </form>
      <p className="tiny" style={{ textAlign: "center", marginTop: 14 }}>A Sime Darby Property University Hackathon 2026 prototype.</p>
    </div>
  );
}
