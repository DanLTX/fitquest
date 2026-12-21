import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { MISSIONS, startOfDay } from "../lib/scoring";
import { socialToday } from "../lib/social";
import Icon from "./Icon";

export default function Missions({ profile, refreshProfile, refreshKey, toast }) {
  const [acts, setActs] = useState([]);
  const [social, setSocial] = useState({ cheers: 0, joins: 0 });

  async function load() {
    const { data } = await supabase
      .from("activities")
      .select("type,value,flagged")
      .eq("user_id", profile.id)
      .gte("created_at", startOfDay());
    setActs(data ?? []);
    setSocial(await socialToday(profile.id));
  }

  useEffect(() => { load(); }, [profile.points, refreshKey]);

  async function claim(m) {
    const { error } = await supabase
      .from("activities")
      .insert({ user_id: profile.id, type: `mission:${m.id}`, value: m.points });
    if (error) return toast(error.message);
    await supabase.from("profiles").update({ points: profile.points + m.points }).eq("id", profile.id);
    await refreshProfile();
    toast(`Mission done: +${m.points} points`);
  }

  return (
    <div className="card">
      {MISSIONS.map((m) => {
        const value = m.measure(acts, social);
        const done = value >= m.goal;
        const claimed = acts.some((a) => a.type === `mission:${m.id}`);
        return (
          <div key={m.id} className="mission">
            <div className="m-ico"><Icon name={m.icon} size={20} /></div>
            <div className="grow">
              <b>{m.title}</b>
              <div className="bar-track"><div className="bar-fill" style={{ width: Math.min(value / m.goal, 1) * 100 + "%" }} /></div>
              <div className="tiny">{Math.min(value, m.goal).toLocaleString()} of {m.goal.toLocaleString()}</div>
            </div>
            {claimed
              ? <span className="done-tag"><Icon name="check" size={16} />Done</span>
              : <button className={"btn btn-sm " + (done ? "btn-primary" : "btn-soft")} disabled={!done} onClick={() => claim(m)}>+{m.points}</button>}
          </div>
        );
      })}
    </div>
  );
}
