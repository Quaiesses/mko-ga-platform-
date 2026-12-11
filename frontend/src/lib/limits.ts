/** Согласовано с backend MAX_CSV_BYTES (по умолчанию 1 MiB). */
export const MAX_CSV_BYTES = 1_048_576;

export function formatCsvLimit(): string {
  const mb = MAX_CSV_BYTES / (1024 * 1024);
  return Number.isInteger(mb) ? `${mb} МБ` : `${mb.toFixed(1)} МБ`;
}
