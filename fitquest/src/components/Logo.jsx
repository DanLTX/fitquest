// FitQuest mark: a looping park route that becomes an upward arrow.
export default function Logo({ size = 36, white = false }) {
  return (
    <svg className="logo-mark" width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="fq-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#D91821" /><stop offset=".55" stopColor="#F15A22" /><stop offset="1" stopColor="#FBA918" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill={white ? "#fff" : "url(#fq-g)"} />
      <path d="M13 33c0-6 5-8 10-8s10-2 10-8a5 5 0 0 0-10 0" fill="none" stroke={white ? "#D91821" : "#fff"} strokeWidth="4" strokeLinecap="round" />
      <path d="m29 11 4 6 5-5" fill="none" stroke={white ? "#D91821" : "#fff"} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="13" cy="33" r="3.5" fill={white ? "#D91821" : "#fff"} />
    </svg>
  );
}
