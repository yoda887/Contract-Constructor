/** "01.12.2026, 10:00" (or with seconds); '—' when there is no date. */
export function formatDateTimeRu(ms: number | null | undefined, options: { seconds?: boolean } = {}): string {
  if (!ms) return '—';
  try {
    return new Date(ms).toLocaleString('ru-RU', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      ...(options.seconds ? { second: '2-digit' as const } : {}),
    });
  } catch {
    return new Date(ms).toISOString();
  }
}
