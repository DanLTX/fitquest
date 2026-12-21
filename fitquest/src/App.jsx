import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { supabase } from "./lib/supabase";
import { decodeHome } from "./lib/townships";
import BottomNav from "./components/BottomNav";

const TAB_IDS = ["home", "map", "train", "cup", "social", "profile"];
import Icon from "./components/Icon";
import Avatar from "./components/Avatar";
import Logo from "./components/Logo";
import Toast from "./components/Toast";
import ReportSheet from "./components/ReportSheet";
import Login from "./pages/Login";
import Home from "./pages/Home";
import Leaderboard from "./pages/Leaderboard";
import Rewards from "./pages/Rewards";
import Sheet from "./components/Sheet";

const MapPage = lazy(() => import("./pages/MapPage"));
const Exercise = lazy(() => import("./pages/Exercise"));
const Social = lazy(() => import("./pages/Social"));
const Profile = lazy(() => import("./pages/Profile"));

// Local-only preview: http://localhost:5173/?preview shows the app with a sample
// profile and no sign-in. Never shipped: import.meta.env.DEV is false in builds.
const PREVIEW = import.meta.env.DEV && new URLSearchParams(location.search).has("preview")
  ? { id: "00000000-0000-0000-0000-000000000000", name: "Aina Rahman", neighbourhood: "elmina", points: 1240, league: "silver", baseline_steps: 8000 }
  : null;

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? "Selamat pagi" : h < 19 ? "Selamat petang" : "Selamat malam";
};

export default function App() {
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState(null);
  const [tab, setTab] = useState(() => (TAB_IDS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "home"));
  const [report, setReport] = useState(null);
  const [tabArg, setTabArg] = useState(null);
  const [wallet, setWallet] = useState(false);
  const [msg, setMsg] = useState("");
  const toast = useCallback((m) => setMsg(m), []);
  const clearToast = useCallback(() => setMsg(""), []);

  async function loadProfile(uid) {
    const { data } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
    setProfile(data);
  }

  async function afterLogin() {
    if (PREVIEW) return setProfile((p) => p ?? PREVIEW);
    const { data } = await supabase.auth.getSession();
    if (data.session) await loadProfile(data.session.user.id);
  }

  useEffect(() => {
    afterLogin().finally(() => setReady(true));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { if (!s && !PREVIEW) setProfile(null); });
    const onHash = () => { const h = location.hash.slice(1); if (TAB_IDS.includes(h)) setTab(h); };
    window.addEventListener("hashchange", onHash);
    return () => { sub.subscription.unsubscribe(); window.removeEventListener("hashchange", onHash); };
  }, []);

  const go = (t, arg = null) => { setTab(t); setTabArg(arg); history.replaceState(null, "", "#" + t); window.scrollTo({ top: 0, behavior: "smooth" }); };

  if (!ready) return <div className="splash"><Logo size={56} /></div>;
  if (!profile) return <div className="app"><Login onDone={afterLogin} /></div>;

  const home = decodeHome(profile.neighbourhood);
  const props = { profile, refreshProfile: afterLogin, home, toast, openReport: () => setReport(true), goTab: go, tabArg, openWallet: () => setWallet(true) };

  return (
    <div className="app">
      <header className="top">
        <div className="hello">
          <small>{greeting()}, {(profile.name || "").split(" ")[0]}</small>
          <b>{home.township.name}</b>
        </div>
        <div className="top-right">
          <button className="chip pts" aria-label={`${profile.points} points. Open rewards`} onClick={() => setWallet(true)}><Icon name="coin" size={16} />{profile.points.toLocaleString()}</button>
          <button className={"me-btn" + (tab === "profile" ? " on" : "")} aria-label="Your profile" onClick={() => go("profile")}><Avatar name={profile.name} src={profile.avatar_url} size={40} /></button>
        </div>
      </header>

      <main key={tab}>
        <Suspense fallback={<p className="empty">Loading…</p>}>
        {tab === "home" && <Home {...props} />}
        {tab === "map" && <MapPage {...props} />}
        {tab === "train" && <Exercise {...props} />}
        {tab === "cup" && <Leaderboard {...props} />}
        {tab === "social" && <Social {...props} />}
        {tab === "profile" && <Profile {...props} />}
        </Suspense>
      </main>

      {report && (
        <ReportSheet profile={profile} home={home}
          onClose={() => setReport(null)}
          onSaved={async (m) => { setReport(null); await afterLogin(); toast(m); }} />
      )}
      {wallet && (
        <Sheet title="Rewards" onClose={() => setWallet(false)} aside={<p className="muted" style={{ marginTop: 4 }}>Spend points from walks, workouts and group walks.</p>}>
          <Rewards {...props} />
        </Sheet>
      )}
      <Toast msg={msg} onDone={clearToast} />
      <BottomNav tab={tab} setTab={go} />
    </div>
  );
}
