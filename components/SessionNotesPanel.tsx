"use client";

import { useState, type ReactNode } from "react";

// Session notes sidebar for a mission. On desktop it's docked on the right; on phones and tablets it's a
// pop-out drawer opened from a floating button. There's only one copy of the notes, so editing works the same everywhere.
export function SessionNotesPanel({ children, edited }: { children: ReactNode; edited?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-expanded={open}
        className="fixed bottom-20 right-3 z-30 !m-0 border border-[#ff6b61]/60 bg-void/90 px-4 py-2 text-sm font-bold uppercase tracking-widest text-text-hi backdrop-blur-sm lg:hidden"
      >
        Session notes
      </button>
      {open && <div className="fixed inset-0 z-[55] bg-black/60 lg:hidden" onClick={() => setOpen(false)} aria-hidden="true" />}
      <aside
        aria-label="Session notes"
        className={`fixed bottom-0 right-0 top-0 z-[60] flex w-[min(24rem,92vw)] flex-col border-l border-[#ff6b61]/35 bg-void/95 backdrop-blur-sm transition-transform duration-200 lg:top-24 lg:z-30 lg:w-80 lg:translate-x-0 ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#ff6b61]/30 px-4 py-3">
          <h2 className="font-display text-xl font-bold uppercase tracking-wide text-text-hi">Session notes</h2>
          <button type="button" className="!m-0 !border-0 !bg-transparent !p-1 text-text-mid hover:text-primary lg:hidden" onClick={() => setOpen(false)} aria-label="Close session notes">
            ✕
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-3">
          {edited && <p className="text-xs text-text-mid">{edited}</p>}
          {children}
        </div>
      </aside>
    </>
  );
}
