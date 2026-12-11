"use client";

export function BusyOverlay({
  title = "Идёт расчёт…",
  detail = "Генетический алгоритм обновляет популяцию. Это может занять несколько секунд.",
}: {
  title?: string;
  detail?: string;
}) {
  return (
    <div className="overlay" role="alert" aria-live="assertive">
      <div className="panel mx-4 max-w-sm text-center">
        <div className="mx-auto mb-3 h-8 w-8 animate-spin rounded-full border-2 border-[var(--line)] border-t-[var(--accent)]" />
        <h2 className="font-display text-lg mb-1">{title}</h2>
        <p className="text-sm text-[var(--muted)]">{detail}</p>
      </div>
    </div>
  );
}
