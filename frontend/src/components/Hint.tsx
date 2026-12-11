"use client";

import { useEffect, useId, useRef, useState } from "react";

export function Hint({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    function onDoc(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  return (
    <span className="relative inline-flex" ref={ref}>
      <button
        type="button"
        className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[var(--line)] text-[10px] text-[var(--muted)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
        aria-label="Подсказка"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
      >
        ?
      </button>
      {open && (
        <span id={id} role="tooltip" className="hint-pop left-0 top-6">
          {text}
        </span>
      )}
    </span>
  );
}
