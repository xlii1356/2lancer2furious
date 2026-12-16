"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// Fades the bottom of the clipped text into whatever background is behind it (works over the map image too)
const FADE = "linear-gradient(to bottom, #000 55%, transparent 100%)";

// Shows roughly the first few lines of long content with a fade and a "Read more" button.
// Short content is shown in full with no button.
export function CollapsibleContent({ children, collapsedHeight = 144 }: { children: ReactNode; collapsedHeight?: number }) {
  const innerRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  // Work out whether the content is taller than the collapsed height (and keep checking as images/videos load)
  useEffect(() => {
    const el = innerRef.current;
    if (!el) return;
    const check = () => setOverflows(el.scrollHeight > collapsedHeight + 24);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    return () => ro.disconnect();
  }, [collapsedHeight]);

  const clipped = overflows && !expanded;

  return (
    <div>
      <div className="relative">
        <div ref={innerRef} style={clipped ? { maxHeight: collapsedHeight, overflow: "hidden", maskImage: FADE, WebkitMaskImage: FADE } : undefined}>
          {children}
        </div>
      </div>
      {overflows && (
        <button type="button" className="mt-3" aria-expanded={expanded} onClick={() => setExpanded((v) => !v)}>
          {expanded ? "Show less" : "Read more"}
        </button>
      )}
    </div>
  );
}
