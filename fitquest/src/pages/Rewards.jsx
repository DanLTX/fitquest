import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import Icon from "../components/Icon";

export default function Rewards({ profile, refreshProfile, toast }) {
  const [rewards, setRewards] = useState([]);
  const [claims, setClaims] = useState([]);

  async function load() {
    const r = await supabase.from("rewards").select("*").order("cost");
    const c = await supabase
      .from("claims")
      .select("id,created_at,rewards(title,sponsor)")
      .eq("user_id", profile.id)
      .order("created_at", { ascending: false });
    setRewards(r.data ?? []);
    setClaims(c.data ?? []);
  }

  useEffect(() => { load(); }, []);

  async function claim(r) {
    if (profile.points < r.cost) return toast("Not enough points yet.");
    const { error } = await supabase.from("claims").insert({ user_id: profile.id, reward_id: r.id });
    if (error) return toast(error.message);
    await supabase.from("profiles").update({ points: profile.points - r.cost }).eq("id", profile.id);
    await refreshProfile();
    await load();
    toast(`Claimed: ${r.title}`);
  }

  return (
    <>
      <div className="balance">
        <div><span className="tiny" style={{ color: "rgba(255,255,255,.75)" }}>Your points</span><b className="num" style={{ display: "block" }}>{profile.points.toLocaleString()}</b></div>
        <Icon name="coin" size={40} stroke={1.6} />
      </div>

      <div className="sec"><h3>Township rewards</h3></div>
      <div className="card">
        {rewards.length === 0 && <p className="empty">No rewards listed yet. Township partners add them in Supabase.</p>}
        {rewards.map((r) => (
          <div key={r.id} className="row">
            <span className="logo-dot">{r.sponsor?.[0]}</span>
            <div className="grow"><b>{r.title}</b><div className="tiny">{r.sponsor}</div></div>
            <button className="btn btn-sm btn-primary" disabled={profile.points < r.cost} onClick={() => claim(r)}>{r.cost} pts</button>
          </div>
        ))}
      </div>

      <div className="sec"><h3>My vouchers</h3></div>
      {claims.length === 0 ? <div className="card"><p className="empty">No vouchers yet. Earn points to claim one.</p></div>
        : claims.map((c) => (
          <div key={c.id} className="voucher">
            <div><b>{c.rewards?.title}</b><div className="tiny">{c.rewards?.sponsor}</div></div>
            <code>FQ-{c.id}</code>
          </div>
        ))}
    </>
  );
}
