const COLORS = ["#D91821", "#F15A22", "#C25E00", "#1F6FD1", "#3A424B", "#9A3412", "#0E7490"];

export const initials = (n = "?") => n.trim().split(/\s+/).map((x) => x[0]).join("").slice(0, 2).toUpperCase() || "?";
const colorOf = (n = "") => COLORS[[...n].reduce((s, c) => s + c.charCodeAt(0), 0) % COLORS.length];

export default function Avatar({ name, size = 36, src }) {
  if (src) return <img className="avatar" src={src} alt="" style={{ width: size, height: size, objectFit: "cover" }} />;
  const text = size < 32 ? initials(name).slice(0, 1) : initials(name);
  return (
    <span className="avatar" style={{ background: colorOf(name), width: size, height: size, fontSize: Math.round(size * 0.38) }}>
      {text}
    </span>
  );
}

export function AvatarStack({ names, max = 5 }) {
  const shown = names.slice(0, max);
  return (
    <span className="av-stack" aria-hidden="true">
      {shown.map((n, i) => <Avatar key={i} name={n} size={28} />)}
      {names.length > max && <span className="avatar more">+{names.length - max}</span>}
    </span>
  );
}

export const ago = (iso) => {
  const m = Math.round((Date.now() - new Date(iso)) / 6e4);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.round(h / 24)} d ago`;
};
