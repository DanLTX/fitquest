import Icon from "./Icon";

export const TABS = [
  ["home", "Today", "home"],
  ["map", "Map", "map"],
  ["train", "Train", "train"],
  ["cup", "Cup", "trophy"],
  ["social", "Social", "users"],
];

export default function BottomNav({ tab, setTab }) {
  return (
    <nav className="nav" aria-label="Main">
      {TABS.map(([id, label, icon]) => (
        <button key={id} className={tab === id ? "active" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>
          <span className="ico"><Icon name={icon} size={22} /></span>
          {label}
        </button>
      ))}
    </nav>
  );
}
