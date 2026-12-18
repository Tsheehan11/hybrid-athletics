import { useEffect, useState } from "react";

/* Hash routes, so GitHub Pages serves every screen from one index.html. */
export type Route =
  | { name: "today" } | { name: "workouts" } | { name: "history" } | { name: "pet" } | { name: "settings" } | { name: "setup" }
  | { name: "routine"; id: string } | { name: "workout"; id: string } | { name: "exercise"; id: string } | { name: "session"; id: string };

export function parse(hash: string): Route {
  const p = hash.replace(/^#\/?/, "").split("/").map(decodeURIComponent);
  switch (p[0]) {
    case "workouts": return { name: "workouts" };
    case "history": return { name: "history" };
    case "pet": return { name: "pet" };
    case "settings": return { name: "settings" };
    case "setup": return { name: "setup" };
    case "routine": return p[1] ? { name: "routine", id: p[1] } : { name: "workouts" };
    case "workout": return p[1] ? { name: "workout", id: p[1] } : { name: "today" };
    case "exercise": return p[1] ? { name: "exercise", id: p[1] } : { name: "workouts" };
    case "session": return p[1] ? { name: "session", id: p[1] } : { name: "history" };
    default: return { name: "today" };
  }
}
export const href = (...parts: string[]) => "#/" + parts.map(encodeURIComponent).join("/");
export const go = (...parts: string[]) => { location.hash = href(...parts); };
export const back = (fallback: string) => { if (history.length > 1) history.back(); else location.hash = fallback; };

export function useRoute(): Route {
  const [r, setR] = useState(() => parse(location.hash));
  useEffect(() => {
    const on = () => { setR(parse(location.hash)); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return r;
}
