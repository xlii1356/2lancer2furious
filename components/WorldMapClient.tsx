"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MapViewer } from "./MapViewer";
import { createManualPoi, deletePoi, setPoiHidden, updatePoi } from "@/app/actions/map";
import type { MapPoi } from "@/lib/mapTypes";

type Result = { ok: boolean; error?: string };

const KIND_LABEL: Record<MapPoi["kind"], string> = { intel: "Intel", manual: "Custom", region: "Region" };

type IntelOption = { id: string; name: string; category: string };

export function WorldMapClient({ pois, isAdmin, focusId, intelOptions }: { pois: MapPoi[]; isAdmin: boolean; focusId: string | null; intelOptions: IntelOption[] }) {
  const router = useRouter();
  const [top, setTop] = useState(96);
  const [open, setOpen] = useState(false);
  const [placing, setPlacing] = useState<"point" | "region" | null>(null);
  const [size, setSize] = useState<"s" | "m" | "l">("m");
  const [moving, setMoving] = useState<MapPoi | null>(null);
  const [linkId, setLinkId] = useState("");
  const [importance, setImportance] = useState<"low" | "medium" | "high">("high");
  const [regionId, setRegionId] = useState("");
  const [editing, setEditing] = useState<{ id: string; label: string; size: "s" | "m" | "l"; linkId: string; regionId: string; importance: "low" | "medium" | "high" } | null>(null);
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ id: string | null; n: number }>({ id: focusId, n: 0 });
  const [pending, startTransition] = useTransition();

  // Fill the space under the header, and stop the page behind from scrolling
  useEffect(() => {
    const measure = () => {
      const header = document.querySelector("header");
      if (header) setTop(Math.round(header.getBoundingClientRect().bottom));
    };
    measure();
    window.addEventListener("resize", measure);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    if (window.innerWidth >= 768) setOpen(true);
    return () => {
      window.removeEventListener("resize", measure);
      document.body.style.overflow = prev;
    };
  }, []);

  const run = (fn: () => Promise<Result>, after?: () => void) =>
    startTransition(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error || "Something went wrong.");
      else {
        setError(null);
        after?.();
        router.refresh();
      }
    });

  const save = (d: { x: number; y: number }) => run(() => createManualPoi(name, d.x, d.y, { region: placing === "region", size, linkIntelId: linkId || null, importance, regionId: placing === "point" ? regionId || null : null }), cancelPlacing);

  const intelSelect = (value: string, onChange: (v: string) => void) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Link to intel page" className="min-w-0">
      <option value="">No intel link</option>
      {intelOptions.map((o) => (
        <option key={o.id} value={o.id}>{o.name}</option>
      ))}
    </select>
  );

  const regions = pois.filter((p) => p.kind === "region");
  const regionSelect = (value: string, onChange: (v: string) => void) => (
    <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Region" className="min-w-0">
      <option value="">No region</option>
      {regions.map((r) => (
        <option key={r.id} value={r.id}>{r.label}{r.linkIntelId ? "" : " (no intel page)"}</option>
      ))}
    </select>
  );

  const importanceSelect = (value: "low" | "medium" | "high", onChange: (v: "low" | "medium" | "high") => void) => (
    <select value={value} onChange={(e) => onChange(e.target.value as "low" | "medium" | "high")} aria-label="Importance">
      <option value="high">High importance</option>
      <option value="medium">Medium importance</option>
      <option value="low">Low importance</option>
    </select>
  );

  const cancelPlacing = () => {
    setPlacing(null);
    setMoving(null);
    setImportance("high");
    setRegionId("");
    setSize("m");
    setLinkId("");
    setDraft(null);
    setName("");
    setError(null);
  };

  return (
    <div className="fixed inset-x-0 bottom-16 z-30 md:bottom-0 md:left-[90px]" style={{ top }}>
      <MapViewer
        pois={pois}
        focusId={focus.id}
        focusNonce={focus.n}
        crosshair={!!(placing || moving)}
        pick={draft}
        onMapClick={placing || moving ? (x, y) => setDraft({ x, y }) : undefined}
      >
        {isAdmin && (
          <div className="absolute right-3 top-3 z-10 w-72 max-w-[calc(100%-1.5rem)]" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            <div className="border border-[#ff6b61]/50 bg-void/90 text-text-hi backdrop-blur-sm">
              <button type="button" className="!m-0 flex w-full items-center justify-between !bg-transparent px-3 py-2 text-left text-sm font-bold uppercase tracking-widest" onClick={() => setOpen((o) => !o)}>
                <span>Map points ({pois.length})</span>
                <span>{open ? "−" : "+"}</span>
              </button>
              {open && (
                <div className="border-t border-[#ff6b61]/30 p-3">
                  {!placing && !moving ? (
                    <div className="flex gap-2">
                      <button type="button" className="flex-1" onClick={() => { setPlacing("point"); setError(null); }}>
                        Add point
                      </button>
                      <button type="button" className="flex-1" onClick={() => { setPlacing("region"); setError(null); }}>
                        Add region label
                      </button>
                    </div>
                  ) : (
                    <button type="button" className="w-full" onClick={cancelPlacing}>
                      {moving ? "Cancel move" : "Cancel adding"}
                    </button>
                  )}
                  {error && <p className="mt-2 text-xs text-primary">{error}</p>}
                  <ul className="mt-3 max-h-[45vh] space-y-2 overflow-y-auto pr-1">
                    {pois.length === 0 && <li className="text-xs text-text-mid">No points yet.</li>}
                    {pois.map((p) => (
                      <li key={p.id} className="border border-separator p-2 text-sm">
                        {editing?.id === p.id ? (
                          <div className="flex flex-col gap-2">
                            {p.kind === "intel" && <div className="font-semibold text-text-hi">{p.label}</div>}
                            {(p.kind === "manual" || p.kind === "region") && <input value={editing.label} maxLength={80} onChange={(e) => setEditing({ ...editing, label: e.target.value })} />}
                            {p.kind === "region" && (
                              <select value={editing.size} onChange={(e) => setEditing({ ...editing, size: e.target.value as "s" | "m" | "l" })} aria-label="Text size">
                                <option value="s">Small text</option>
                                <option value="m">Medium text</option>
                                <option value="l">Large text</option>
                              </select>
                            )}
                            {p.kind !== "region" && importanceSelect(editing.importance, (v) => setEditing({ ...editing, importance: v }))}
                            {p.kind !== "region" && regions.length > 0 && regionSelect(editing.regionId, (v) => setEditing({ ...editing, regionId: v }))}
                            {(p.kind === "manual" || p.kind === "region") && intelSelect(editing.linkId, (v) => setEditing({ ...editing, linkId: v }))}
                            <div className="flex gap-2">
                              <button type="button" disabled={pending || (p.kind !== "intel" && !editing.label.trim())} className="!px-2 !py-1 text-xs" onClick={() => run(() => updatePoi(p.id, p.kind === "intel" ? { importance: editing.importance, regionId: editing.regionId || null } : p.kind === "manual" ? { label: editing.label, size: editing.size, linkIntelId: editing.linkId || null, importance: editing.importance, regionId: editing.regionId || null } : { label: editing.label, size: editing.size, linkIntelId: editing.linkId || null }), () => setEditing(null))}>
                                Save
                              </button>
                              <button type="button" className="!px-2 !py-1 text-xs" onClick={() => { setEditing(null); setError(null); }}>
                                Cancel
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between gap-2">
                            <button type="button" className="!m-0 !border-0 !bg-transparent !p-0 text-left font-semibold text-text-hi" onClick={() => setFocus({ id: p.id, n: focus.n + 1 })}>
                              {p.label}
                            </button>
                            <span className="shrink-0 text-[10px] uppercase tracking-widest text-text-mid">{KIND_LABEL[p.kind]}</span>
                          </div>
                        )}
                        <div className="mt-1 text-[11px] uppercase tracking-wider text-text-mid">
                          {p.hidden && "Hidden on map · "}
                          {p.entryHidden && "Entry hidden · "}
                          {p.regionId && `In ${regions.find((r) => r.id === p.regionId)?.label ?? "a region"} · `}
                          {p.kind !== "intel" && p.linkIntelId && `Links to ${intelOptions.find((o) => o.id === p.linkIntelId)?.name ?? "intel"} · `}
                          {p.missions.length > 0 && `${p.missions.length} mission${p.missions.length === 1 ? "" : "s"}`}
                          {!p.hidden && !p.entryHidden && p.missions.length === 0 && !p.linkIntelId && "Visible"}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {editing?.id !== p.id && (
                            <button type="button" disabled={pending} className="!px-2 !py-1 text-xs" onClick={() => { setEditing({ id: p.id, label: p.label, size: p.size, linkId: p.linkIntelId ?? "", regionId: p.regionId ?? "", importance: p.importance }); setError(null); }}>
                              Edit
                            </button>
                          )}
                          <button type="button" disabled={pending} className="!px-2 !py-1 text-xs" onClick={() => { setPlacing(null); setDraft(null); setMoving(p); setFocus({ id: p.id, n: focus.n + 1 }); setError(null); }}>
                            Move
                          </button>
                          <button type="button" disabled={pending} className="!px-2 !py-1 text-xs" onClick={() => run(() => setPoiHidden(p.id, !p.hidden))}>
                            {p.hidden ? "Unhide" : "Hide"}
                          </button>
                          <button
                            type="button"
                            disabled={pending}
                            className="!px-2 !py-1 text-xs"
                            onClick={() => {
                              if (window.confirm((p.kind === "manual" || p.kind === "region" ? `Delete "${p.label}"?` : `Remove "${p.label}" from the map? The intel entry itself isn't deleted.`) + (p.missions.length ? " Its missions will lose their location." : ""))) run(() => deletePoi(p.id));
                            }}
                          >
                            {p.kind === "manual" || p.kind === "region" ? "Delete" : "Remove"}
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}

        {isAdmin && (placing || moving) && (
          <div className="absolute inset-x-3 bottom-3 z-10 mx-auto max-w-md border border-[#7fe3ec]/60 bg-void/90 p-3 text-text-hi backdrop-blur-sm sm:left-16" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
            {moving ? (
              draft ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-auto min-w-0 text-sm">Move “{moving.label}” to this spot?</span>
                  <button type="button" disabled={pending} onClick={() => run(() => updatePoi(moving.id, { x: draft.x, y: draft.y }), cancelPlacing)}>
                    Save position
                  </button>
                  <button type="button" onClick={cancelPlacing}>Cancel</button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-auto min-w-0 text-sm">Click the new spot for “{moving.label}”.</span>
                  <button type="button" onClick={cancelPlacing}>Cancel</button>
                </div>
              )
            ) : draft ? (
              <div className="flex flex-wrap items-center gap-2">
                <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={placing === "region" ? "Region name" : "Point name"} maxLength={80} className="min-w-0 flex-1" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (name.trim()) save(draft); } }} />
                {placing === "region" && (
                  <select value={size} onChange={(e) => setSize(e.target.value as "s" | "m" | "l")} aria-label="Text size">
                    <option value="s">Small text</option>
                    <option value="m">Medium text</option>
                    <option value="l">Large text</option>
                  </select>
                )}
                {placing === "point" && importanceSelect(importance, setImportance)}
                {placing === "point" && regions.length > 0 && regionSelect(regionId, setRegionId)}
                {intelSelect(linkId, setLinkId)}
                <button type="button" disabled={pending || !name.trim()} onClick={() => save(draft)}>
                  {placing === "region" ? "Save label" : "Save point"}
                </button>
              </div>
            ) : (
              <p className="text-sm">{placing === "region" ? "Click the middle of the area to label." : "Click the map where the point should go."}</p>
            )}
            {error && <p className="mt-2 text-xs text-primary">{error}</p>}
          </div>
        )}
      </MapViewer>
    </div>
  );
}
