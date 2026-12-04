/** Calendar dates stay literal; timestamps use the store's Brazilian timezone. */
export const STORE_TIME_ZONE = "America/Sao_Paulo";

export function storeToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: STORE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

export function formatStoreDate(value?: string | null): string {
  if (!value) return "—";
  const calendarDate = /^\d{4}-\d{2}-\d{2}$/.test(value);
  const date = new Date(calendarDate ? `${value}T12:00:00Z` : value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("pt-BR", {
    timeZone: calendarDate ? "UTC" : STORE_TIME_ZONE,
  });
}

export function formatStoreDateTime(value?: string | null): string {
  if (!value) return "—";
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return formatStoreDate(value);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("pt-BR", { timeZone: STORE_TIME_ZONE });
}