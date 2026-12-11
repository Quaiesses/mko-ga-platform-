import { formatCsvLimit } from "../lib/limits";

export function CsvUploadHint() {
  return (
    <p className="mt-1 text-xs text-[var(--muted)]">
      Размер файла — не больше {formatCsvLimit()}.
    </p>
  );
}
