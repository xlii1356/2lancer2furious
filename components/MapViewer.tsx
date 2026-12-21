"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { MapPoi } from "@/lib/mapTypes";
import "./worldmap.css";

export const MAP_SRC = "/AunIst_World_Map.webp";

type View = { s: number; tx: number; ty: number };
type Size = { w: number; h: number };
type Gesture =
  | { kind: "pan"; sx: number; sy: number; lx: number; ly: number; moved: boolean }
  | { kind: "pinch"; dist: number; s: number; wx: number; wy: number }
  | null;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Region label text height as a fraction of the map width
const REGION_SIZE = { s: 0.007, m: 0.012, l: 0.02 } as const;

export function MapViewer({
  pois,
  focusId = null,
  focusNonce = 0,
  onMapClick,
  crosshair = false,
  pick = null,
  context = false,
  selectMode = false,
  selectedId = null,
  onSelect,
  children,
}: {
  pois: MapPoi[];
  focusId?: string | null;
  focusNonce?: number;
  onMapClick?: (x: number, y: number) => void;
  crosshair?: boolean;
  pick?: { x: number; y: number } | null;
  context?: boolean; // points are shown dimmed and can't be clicked (used when choosing a location)
  selectMode?: boolean; // clicking a point selects it (used when choosing a mission's location)
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  children?: ReactNode;
}) {
  const router = useRouter();
  const boxRef = useRef<HTMLDivElement>(null);
  const [nat, setNat] = useState<Size | null>(null);
  const [vp, setVp] = useState<Size>({ w: 0, h: 0 });
  const [view, setView] = useState<View>({ s: 1, tx: 0, ty: 0 });
  const [dragging, setDragging] = useState(false);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const viewRef = useRef(view);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<Gesture>(null);
  const inited = useRef(false);

  // Zoom limits: the map always covers the whole viewport (like Google Maps never showing blank space)
  const minS = nat && vp.w ? Math.max(vp.w / nat.w, vp.h / nat.h) : 1;
  const maxS = Math.max(minS * 8, 2);
  const lim = useRef({ nat, vp, minS, maxS });
  lim.current = { nat, vp, minS, maxS };

  const apply = useCallback((v: View) => {
    const { nat: n, vp: p, minS: lo, maxS: hi } = lim.current;
    let next = v;
    if (n) {
      const s = clamp(v.s, lo, hi);
      next = { s, tx: clamp(v.tx, Math.min(0, p.w - n.w * s), 0), ty: clamp(v.ty, Math.min(0, p.h - n.h * s), 0) };
    }
    viewRef.current = next;
    setView(next);
  }, []);

  const zoomAt = useCallback(
    (factor: number, cx: number, cy: number) => {
      const v = viewRef.current;
      const { minS: lo, maxS: hi } = lim.current;
      const s = clamp(v.s * factor, lo, hi);
      const r = s / v.s;
      apply({ s, tx: cx - (cx - v.tx) * r, ty: cy - (cy - v.ty) * r });
    },
    [apply]
  );

  // Load the map image to learn its size
  useEffect(() => {
    const im = new Image();
    im.onload = () => setNat({ w: im.naturalWidth, h: im.naturalHeight });
    im.src = MAP_SRC;
  }, []);

  // Track the viewport size
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const measure = () => setVp({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // First fit (or zoom to a requested point), then keep things in bounds when the window resizes
  useEffect(() => {
    if (!nat || !vp.w) return;
    if (!inited.current) {
      inited.current = true;
      const target = focusId ? pois.find((p) => p.id === focusId) : null;
      if (target) {
        const s = clamp(minS * 3, minS, maxS);
        apply({ s, tx: vp.w / 2 - target.x * nat.w * s, ty: vp.h / 2 - target.y * nat.h * s });
      } else {
        apply({ s: minS, tx: (vp.w - nat.w * minS) / 2, ty: (vp.h - nat.h * minS) / 2 });
      }
    } else {
      apply(viewRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nat, vp.w, vp.h]);

  // Center on a point when asked to (e.g. "Locate" in the admin list)
  useEffect(() => {
    if (!inited.current || !nat || !focusId) return;
    const target = pois.find((p) => p.id === focusId);
    if (!target) return;
    const s = Math.max(viewRef.current.s, minS * 3);
    apply({ s, tx: vp.w / 2 - target.x * nat.w * s, ty: vp.h / 2 - target.y * nat.h * s });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusNonce]);

  // Mouse wheel / trackpad pinch zoom around the cursor
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - rect.left, e.clientY - rect.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const local = (e: { clientX: number; clientY: number }) => {
    const rect = boxRef.current!.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    try { boxRef.current?.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    setPinnedId(null);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      gesture.current = { kind: "pan", sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, moved: false };
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const c = local({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      const v = viewRef.current;
      gesture.current = { kind: "pinch", dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: v.s, wx: (c.x - v.tx) / v.s, wy: (c.y - v.ty) / v.s };
      setDragging(true);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pan" && pointers.current.size === 1) {
      const dx = e.clientX - g.lx;
      const dy = e.clientY - g.ly;
      g.lx = e.clientX;
      g.ly = e.clientY;
      if (!g.moved && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) > 5) {
        g.moved = true;
        setDragging(true);
      }
      if (g.moved) {
        const v = viewRef.current;
        apply({ ...v, tx: v.tx + dx, ty: v.ty + dy });
      }
    } else if (g.kind === "pinch" && pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      const c = local({ clientX: (a.x + b.x) / 2, clientY: (a.y + b.y) / 2 });
      const s = clamp(g.s * (Math.hypot(a.x - b.x, a.y - b.y) / g.dist), lim.current.minS, lim.current.maxS);
      apply({ s, tx: c.x - g.wx * s, ty: c.y - g.wy * s });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    try { boxRef.current?.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    const g = gesture.current;
    if (g?.kind === "pan" && pointers.current.size === 0) {
      if (!g.moved && onMapClick && nat) {
        const p = local(e);
        const v = viewRef.current;
        const x = (p.x - v.tx) / v.s / nat.w;
        const y = (p.y - v.ty) / v.s / nat.h;
        if (x >= 0 && x <= 1 && y >= 0 && y <= 1) onMapClick(x, y);
      }
      gesture.current = null;
      setDragging(false);
    } else if (g?.kind === "pinch") {
      const rest = [...pointers.current.values()][0];
      gesture.current = rest ? { kind: "pan", sx: rest.x, sy: rest.y, lx: rest.x, ly: rest.y, moved: true } : null;
      if (!rest) setDragging(false);
    }
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    if (crosshair) return;
    const p = local(e);
    zoomAt(2, p.x, p.y);
  };

  // Region labels fade out once you zoom well past the whole-map view
  const regionFade = clamp(1 - (view.s / minS - 2.5) / 3, 0, 1);
  const cell = nat ? nat.w / 40 : 0;
  const line = Math.min(6, Math.max(1, Math.round(1.2 / view.s)));
  const gridStyle: CSSProperties | undefined = nat
    ? {
        backgroundImage: `linear-gradient(to right, rgba(120,225,235,0.10) ${line}px, transparent ${line}px), linear-gradient(to bottom, rgba(120,225,235,0.10) ${line}px, transparent ${line}px), linear-gradient(to right, rgba(120,225,235,0.18) ${line * 2}px, transparent ${line * 2}px), linear-gradient(to bottom, rgba(120,225,235,0.18) ${line * 2}px, transparent ${line * 2}px)`,
        backgroundSize: `${cell}px ${cell}px, ${cell}px ${cell}px, ${cell * 5}px ${cell * 5}px, ${cell * 5}px ${cell * 5}px`,
      }
    : undefined;

  return (
    <div
      ref={boxRef}
      className={`wm-box h-full w-full ${crosshair ? "wm-cross" : ""} ${dragging ? "wm-drag" : ""}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
      onDoubleClick={onDoubleClick}
    >
      {nat ? (
        <div className="wm-layer" style={{ width: nat.w, height: nat.h, transform: `translate3d(${view.tx}px, ${view.ty}px, 0) scale(${view.s})`, "--inv": 1 / view.s } as CSSProperties}>
          <img className="wm-img" src={MAP_SRC} alt="World map" draggable={false} />
          <img className="wm-slice wm-slice-a" src={MAP_SRC} alt="" aria-hidden="true" draggable={false} />
          <img className="wm-slice wm-slice-b" src={MAP_SRC} alt="" aria-hidden="true" draggable={false} />
          <div className="wm-tint" />
          <div className="wm-grid" style={gridStyle} />
          <div className="wm-sweep" />
          {pois
            .filter((p) => p.kind === "region")
            .map((p) => (
              <div
                key={p.id}
                className={`wm-region ${p.href && !context ? "wm-region-link" : ""}`}
                style={{ left: p.x * nat.w, top: p.y * nat.h, fontSize: nat.w * REGION_SIZE[p.size], opacity: regionFade * (p.hidden ? 0.5 : 1) * (context ? 0.5 : 1) }}
                onPointerDown={p.href && !context ? (e) => e.stopPropagation() : undefined}
                onClick={p.href && !context ? () => router.push(p.href!) : undefined}
              >
                {p.label}
                {p.hidden ? " · hidden" : ""}
              </div>
            ))}
          {pois.filter((p) => p.kind !== "region").map((p) => {
            const hasMissions = p.missions.length > 0;
            const open = !context && !selectMode && hasMissions && (hoverId === p.id || pinnedId === p.id || p.id === focusId);
            const clickable = selectMode || (!context && (hasMissions || !!p.href));
            const activate = () => {
              if (selectMode) onSelect?.(p.id);
              else if (context) return;
              else if (hasMissions) setPinnedId((id) => (id === p.id ? null : p.id));
              else if (p.href) router.push(p.href);
            };
            return (
              <div
                key={p.id}
                className={`wm-poi wm-imp-${p.importance} ${p.kind === "manual" ? "wm-manual" : ""} ${p.hidden || p.entryHidden ? "wm-hidden" : ""} ${context ? "wm-context" : ""} ${p.id === focusId ? "wm-focus" : ""} ${selectMode && selectedId === p.id ? "wm-selected" : ""} ${clickable ? "" : "wm-static"} ${open ? "wm-open" : ""}`}
                style={{ left: p.x * nat.w, top: p.y * nat.h }}
                onMouseEnter={() => setHoverId(p.id)}
                onMouseLeave={() => setHoverId((h) => (h === p.id ? null : h))}
              >
                <button
                  type="button"
                  className="wm-dot"
                  aria-label={p.label}
                  tabIndex={clickable ? 0 : -1}
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={activate}
                />
                <span
                  className={`wm-label ${clickable && !selectMode ? "wm-label-link" : ""}`}
                  onPointerDown={clickable && !selectMode ? (e) => e.stopPropagation() : undefined}
                  onClick={clickable && !selectMode ? activate : undefined}
                >
                  {p.label}
                  {p.hidden || p.entryHidden ? " · hidden" : ""}
                </span>
                {open && (
                  <div className="wm-card" onPointerDown={(e) => e.stopPropagation()}>
                    <div className="wm-card-title">{p.label}</div>
                    {p.href && <Link href={p.href}>Open intel page →</Link>}
                    <div className="wm-card-sub">{p.missions.length === 1 ? "Mission here" : "Missions here"}</div>
                    <ul>
                      {p.missions.map((m) => (
                        <li key={m.id}>
                          <Link href={m.href} className={m.older ? "wm-older" : ""}>
                            {m.title}
                            {m.older ? " (older)" : ""}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
          {pick && (
            <div className="wm-pickmark" style={{ left: pick.x * nat.w, top: pick.y * nat.h }}>
              <div className="wm-pick" />
            </div>
          )}
        </div>
      ) : (
        <div className="absolute inset-0 grid place-items-center font-mono text-sm uppercase tracking-[0.3em] text-[#7fe3ec]">Loading map…</div>
      )}
      <div className="wm-scan" />

      <div className="absolute bottom-3 left-3 z-10 flex flex-col gap-1" onPointerDown={(e) => e.stopPropagation()}>
        {[
          { label: "+", title: "Zoom in", act: () => zoomAt(1.6, vp.w / 2, vp.h / 2) },
          { label: "−", title: "Zoom out", act: () => zoomAt(1 / 1.6, vp.w / 2, vp.h / 2) },
          { label: "⌂", title: "Fit whole map", act: () => nat && apply({ s: minS, tx: (vp.w - nat.w * minS) / 2, ty: (vp.h - nat.h * minS) / 2 }) },
        ].map((b) => (
          <button key={b.title} type="button" title={b.title} aria-label={b.title} onClick={b.act} className="!m-0 grid h-9 w-9 place-items-center !p-0 text-lg leading-none">
            {b.label}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
