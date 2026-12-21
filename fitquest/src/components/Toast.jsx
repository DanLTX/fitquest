import { useEffect } from "react";
import Icon from "./Icon";

export default function Toast({ msg, onDone }) {
  useEffect(() => { if (msg) { const t = setTimeout(onDone, 3200); return () => clearTimeout(t); } }, [msg, onDone]);
  if (!msg) return null;
  return <div className="toast" role="status"><Icon name="check" size={18} />{msg}</div>;
}
