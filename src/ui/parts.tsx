import { useEffect, useRef, useState, type ReactNode } from "react";
import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from "@dnd-kit/core";
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Close, Grip } from "./icons";
import { BACKGROUNDS, stageOf, levelOf } from "../engine/pet";

/* ---------- bottom sheet ---------- */
export function Sheet({ title, onClose, children, action }: { title: string; onClose: () => void; children: ReactNode; action?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", k);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector<HTMLElement>("input,button")?.focus();
    return () => { document.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div className="backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="sheet-head">
          <button className="icon-btn bare" onClick={onClose} aria-label="Close"><Close size={20} /></button>
          <h2>{title}</h2>
          <div style={{ minWidth: 36, display: "flex", justifyContent: "flex-end" }}>{action}</div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

/* ---------- drag to reorder (mouse, touch long-press, keyboard) ---------- */
export function useReorderSensors() {
  return useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
}
export function SortableList<T extends { id: string }>({ items, onReorder, render }: {
  items: T[]; onReorder: (ids: string[]) => void;
  render: (item: T, handle: ReactNode, dragging: boolean) => ReactNode;
}) {
  const sensors = useReorderSensors();
  const onEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return;
    const ids = items.map((i) => i.id);
    onReorder(arrayMove(ids, ids.indexOf(String(e.active.id)), ids.indexOf(String(e.over.id))));
  };
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
      <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
        {items.map((it) => <SortableItem key={it.id} id={it.id}>{(h, d) => render(it, h, d)}</SortableItem>)}
      </SortableContext>
    </DndContext>
  );
}
function SortableItem({ id, children }: { id: string; children: (handle: ReactNode, dragging: boolean) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = { transform: CSS.Transform.toString(transform), transition, position: "relative" as const, zIndex: isDragging ? 5 : undefined };
  const handle = (
    <button type="button" className="handle" ref={setActivatorNodeRef} {...attributes} {...listeners} aria-label="Drag to reorder">
      <Grip />
    </button>
  );
  return <div ref={setNodeRef} style={style}>{children(handle, isDragging)}</div>;
}

/* ---------- pet ---------- */
const BASE = import.meta.env.BASE_URL;
/** sprite for a stage; drop files named stage-1.png … stage-5.png into public/sprites to replace the placeholder */
export function PetTank({ xp, size, background, bob = true }: { xp: number; size: number; background: string; bob?: boolean }) {
  const stage = stageOf(levelOf(xp)).stage;
  const [src, setSrc] = useState(`${BASE}sprites/stage-${stage}.png`);
  useEffect(() => setSrc(`${BASE}sprites/stage-${stage}.png`), [stage]);
  const bg = BACKGROUNDS.find((b) => b.id === background) || BACKGROUNDS[0];
  const px = Math.round((size * 0.72) / 24) * 24 || 24;
  return (
    <div className={`tank${bob ? " bob" : ""}`} style={{ width: size, height: size, background: bg.water }}>
      <div className="floor" style={{ background: bg.floor }} />
      <img src={src} width={px} height={px} alt="" onError={() => setSrc(`${BASE}sprites/placeholder.png`)} />
    </div>
  );
}

export function Meter({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="meter">
      <span>{label}</span>
      <div className="bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value)}><i style={{ width: `${Math.max(2, Math.min(100, value))}%`, background: color }} /></div>
    </div>
  );
}

/* ---------- toast ---------- */
let pushToast: ((t: string) => void) | null = null;
export const toast = (t: string) => pushToast?.(t);
export function Toaster() {
  const [t, setT] = useState<string | null>(null);
  useEffect(() => {
    let h: ReturnType<typeof setTimeout>;
    pushToast = (s) => { setT(s); clearTimeout(h); h = setTimeout(() => setT(null), 2400); };
    return () => { pushToast = null; clearTimeout(h); };
  }, []);
  return t ? <div className="toast" role="status">{t}</div> : null;
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="group" aria-label={label}>
      {options.map(([v, l]) => <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>)}
    </div>
  );
}
