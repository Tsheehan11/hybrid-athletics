import { useEffect } from "react";
import { DataProvider, useData } from "./ui/data";
import { href, useRoute, type Route } from "./ui/router";
import { Toaster } from "./ui/parts";
import { Calendar, Dumbbell, Home, Pet } from "./ui/icons";
import { Today } from "./ui/screens/Today";
import { Workouts } from "./ui/screens/Workouts";
import { RoutineEditor } from "./ui/screens/RoutineEditor";
import { LiveWorkout } from "./ui/screens/LiveWorkout";
import { History, SessionDetail } from "./ui/screens/History";
import { PetScreen } from "./ui/screens/PetScreen";
import { Settings } from "./ui/screens/Settings";
import { Setup } from "./ui/screens/Setup";
import { ExerciseDetail } from "./ui/screens/ExerciseDetail";

function Theme() {
  const { settings } = useData();
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const t = settings.theme === "system" ? (mq.matches ? "dark-ocean" : "ocean") : settings.theme;
      document.documentElement.dataset.theme = t;
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", t === "dark-ocean" ? "#0B1620" : "#F3F6F8"));
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [settings.theme]);
  return null;
}

const TABS = [
  { name: "today", label: "Today", icon: Home, to: href("today") },
  { name: "workouts", label: "Workouts", icon: Dumbbell, to: href("workouts") },
  { name: "history", label: "History", icon: Calendar, to: href("history") },
  { name: "pet", label: "Pip", icon: Pet, to: href("pet") },
] as const;

function Screen({ r }: { r: Route }) {
  switch (r.name) {
    case "workouts": return <Workouts />;
    case "routine": return <RoutineEditor id={r.id} />;
    case "workout": return <LiveWorkout id={r.id} />;
    case "history": return <History />;
    case "session": return <SessionDetail id={r.id} />;
    case "pet": return <PetScreen />;
    case "settings": return <Settings />;
    case "setup": return <Setup />;
    case "exercise": return <ExerciseDetail id={r.id} />;
    default: return <Today />;
  }
}

function Shell() {
  const r = useRoute();
  const d = useData();
  const tab = TABS.some((t) => t.name === r.name);
  if (!d.ready) return <div className="screen" aria-busy="true" />;
  return (
    <div className="app">
      <Theme />
      <main><Screen r={r} key={r.name === "routine" || r.name === "workout" ? r.id : r.name} /></main>
      {tab && (
        <nav className="nav" aria-label="Main">
          {TABS.map((t) => (
            <a key={t.name} href={t.to} aria-current={r.name === t.name ? "page" : undefined}>
              <t.icon size={22} />{t.name === "pet" ? d.settings.petName : t.label}
            </a>
          ))}
        </nav>
      )}
      <Toaster />
    </div>
  );
}

export default function App() {
  return <DataProvider><Shell /></DataProvider>;
}
