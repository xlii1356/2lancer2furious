"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { MapViewer } from "./MapViewer";
import type { MapPoi } from "@/lib/mapTypes";

type Point = { x: number; y: number };

// "Choose on map" for the intel / mission forms. It opens the map in an overlay so the form (and anything
// already typed into it) stays put, and passes the chosen spot along with the form as hidden fields.
export function MapPicker({ defaultPoint, pois, defaultImportance = "high" }: { defaultPoint: Point | null; pois: MapPoi[]; defaultImportance?: "low" | "medium" | "high" }) {
  const [point, setPoint] = useState<Point | null>(defaultPoint);
  const [draft, setDraft] = useState<Point | null>(defaultPoint);
  const [open, setOpen] = useState(false);

  return (
    <div className="space-y-2">
      {point && (
        <>
          <input type="hidden" name="mapX" value={point.x} />
          <input type="hidden" name="mapY" value={point.y} />
        </>
      )}
      {!point && defaultPoint && <input type="hidden" name="mapClear" value="1" />}
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={() => { setDraft(point); setOpen(true); }}>
          {point ? "Change location on map" : "Choose on map"}
        </button>
        {point && (
          <>
            <span className="text-sm text-text-mid">Location set — saves when you save this form</span>
            <button type="button" onClick={() => setPoint(null)}>Clear</button>
            <select name="mapImportance" defaultValue={defaultImportance} aria-label="Map importance">
              <option value="high">High importance</option>
              <option value="medium">Medium importance</option>
              <option value="low">Low importance</option>
            </select>
          </>
        )}
      </div>

      {open &&
        createPortal(
          <div className="fixed inset-0 z-[300] flex flex-col bg-black">
            <div className="flex flex-wrap items-center gap-3 border-b border-[#ff6b61]/50 bg-void px-4 py-3">
              <span className="mr-auto text-sm text-text-hi">Click the map to place the point. Drag to pan, scroll or pinch to zoom.</span>
              <button type="button" disabled={!draft} onClick={() => { setPoint(draft); setOpen(false); }}>
                Use this location
              </button>
              <button type="button" onClick={() => setOpen(false)}>Cancel</button>
            </div>
            <div className="relative min-h-0 flex-1">
              <MapViewer pois={pois} context crosshair pick={draft} onMapClick={(x, y) => setDraft({ x, y })} />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
