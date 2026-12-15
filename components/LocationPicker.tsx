"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { MapViewer } from "./MapViewer";
import type { MapPoi } from "@/lib/mapTypes";

// "Location" for a mission: pick one of the existing map points. Missions don't get their own dot; they show
// up in the hover list of the point they're tied to. The choice goes along with the form as a hidden field.
export function LocationPicker({ points, defaultId }: { points: MapPoi[]; defaultId: string | null }) {
  const choices = points.filter((p) => p.kind !== "region");
  const [value, setValue] = useState<string | null>(defaultId && choices.some((p) => p.id === defaultId) ? defaultId : null);
  const [draft, setDraft] = useState<string | null>(value);
  const [open, setOpen] = useState(false);
  const current = choices.find((p) => p.id === value);

  return (
    <div className="space-y-2">
      <input type="hidden" name="locationPoiId" value={value ?? ""} />
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => { setDraft(value); setOpen(true); }}>
          {current ? "Change location" : "Choose location"}
        </button>
        {current ? (
          <>
            <span className="text-sm text-text-hi">{current.label}</span>
            <button type="button" onClick={() => setValue(null)}>Clear</button>
          </>
        ) : (
          <span className="text-sm text-text-mid">{choices.length ? "No location set" : "No map points yet — add one on the World Map first"}</span>
        )}
      </div>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-[300] flex flex-col bg-black">
            <div className="flex flex-wrap items-center gap-3 border-b border-[#ff6b61]/50 bg-void px-4 py-3">
              <span className="text-sm text-text-hi">Click a point on the map, or pick one from the list:</span>
              <select className="min-w-0 max-w-xs" value={draft ?? ""} onChange={(e) => setDraft(e.target.value || null)}>
                <option value="">— none —</option>
                {[...choices].sort((a, b) => a.label.localeCompare(b.label)).map((p) => (
                  <option key={p.id} value={p.id}>{p.label}</option>
                ))}
              </select>
              <span className="mr-auto" />
              <button type="button" onClick={() => { setValue(draft); setOpen(false); }}>Use this location</button>
              <button type="button" onClick={() => setOpen(false)}>Cancel</button>
            </div>
            <div className="relative min-h-0 flex-1">
              <MapViewer pois={choices} selectMode selectedId={draft} onSelect={setDraft} focusId={draft} />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
