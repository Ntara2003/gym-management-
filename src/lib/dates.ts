export const GYM_TZ = "Africa/Johannesburg";

export function toJohannesburgDateString(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: GYM_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value ?? "1970";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function addDaysToDateString(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function diffDaysBetweenDates(fromIsoDate: string, toIsoDate: string): number {
  const [fy, fm, fd] = fromIsoDate.split("-").map(Number);
  const [ty, tm, td] = toIsoDate.split("-").map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function formatZaDate(isoDateOrTimestamp: string): string {
  const date =
    isoDateOrTimestamp.length === 10
      ? new Date(`${isoDateOrTimestamp}T12:00:00+02:00`)
      : new Date(isoDateOrTimestamp);
  return new Intl.DateTimeFormat("en-ZA", {
    timeZone: GYM_TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}