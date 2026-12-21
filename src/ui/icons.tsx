/* Stroke icons, drawn for this app. */
const P = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
type I = { size?: number };
const svg = (d: React.ReactNode, size = 22) => <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" {...P}>{d}</svg>;

export const Home = ({ size }: I) => svg(<path d="M3 11l9-7 9 7v9H3z" />, size);
export const Dumbbell = ({ size }: I) => svg(<path d="M3 9h3v6H3zM18 9h3v6h-3zM6 12h12M6 7v10M18 7v10" />, size);
export const Calendar = ({ size }: I) => svg(<><rect x="4" y="5" width="16" height="15" rx="2" /><path d="M4 10h16M9 3v4M15 3v4" /></>, size);
export const Pet = ({ size }: I) => svg(<><rect x="5" y="6" width="14" height="13" rx="3" /><path d="M9 11h1M14 11h1M9.5 15h5M8 6l-1-3M16 6l1-3" /></>, size);
export const Gear = ({ size }: I) => svg(<><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></>, size);
export const Plus = ({ size }: I) => svg(<path d="M12 5v14M5 12h14" />, size);
export const Close = ({ size }: I) => svg(<path d="M6 6l12 12M18 6 6 18" />, size);
export const Check = ({ size }: I) => svg(<path d="M4 12l5 5L20 6" />, size);
export const Back = ({ size }: I) => svg(<path d="M15 5l-7 7 7 7" />, size);
export const Search = ({ size }: I) => svg(<><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></>, size);
export const Swap = ({ size }: I) => svg(<path d="M7 7h11l-3-3M17 17H6l3 3" />, size);
export const More = ({ size }: I) => svg(<path d="M5 12h.01M12 12h.01M19 12h.01" />, size);
export const Trash = ({ size }: I) => svg(<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />, size);
export const Info = ({ size }: I) => svg(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></>, size);
export const Timer = ({ size }: I) => svg(<><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2 2M10 2h4" /></>, size);
export const Play = ({ size }: I) => svg(<path d="M7 5l12 7-12 7z" />, size);
export const Grip = ({ size = 18 }: I) => (
  <svg width={size * 0.8} height={size} viewBox="0 0 16 20" fill="currentColor" aria-hidden="true">
    {[4, 10, 16].map((y) => [5, 11].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.6" />))}
  </svg>
);
