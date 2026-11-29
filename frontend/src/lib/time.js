// All times arrive from the server in UTC and are shown in the viewer's own timezone.
export const SESSION_MINUTES = 30;
export const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;

const longDay = new Intl.DateTimeFormat(undefined, { weekday: "long", month: "long", day: "numeric" });
const shortDay = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric" });
const weekday = new Intl.DateTimeFormat(undefined, { weekday: "short" });
const month = new Intl.DateTimeFormat(undefined, { month: "short" });
const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });

export const fmtDay = (iso) => longDay.format(new Date(iso));
export const fmtShortDay = (iso) => shortDay.format(new Date(iso));
export const fmtWeekday = (iso) => weekday.format(new Date(iso));
export const fmtMonth = (iso) => month.format(new Date(iso));
export const dayNumber = (iso) => new Date(iso).getDate();
export const fmtTime = (iso) => clock.format(new Date(iso));

export function fmtRange(iso, minutes = SESSION_MINUTES) {
  const start = new Date(iso);
  const end = new Date(start.getTime() + minutes * 60000);
  return `${clock.format(start)} – ${clock.format(end)}`;
}

// e.g. "EST"
export function tzAbbr(iso) {
  const parts = new Intl.DateTimeFormat(undefined, { timeZoneName: "short" }).formatToParts(
    iso ? new Date(iso) : new Date()
  );
  return parts.find((p) => p.type === "timeZoneName")?.value ?? "";
}

// a stable "which day is this" key in the viewer's timezone
export function dayKey(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function timeAgo(iso) {
  const seconds = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
  if (seconds < 60) return "Just now";
  if (seconds < 3600) return rtf.format(-Math.round(seconds / 60), "minute");
  if (seconds < 86400) return rtf.format(-Math.round(seconds / 3600), "hour");
  return rtf.format(-Math.round(seconds / 86400), "day");
}

// has this meeting finished?
export const isPast = (iso, minutes = SESSION_MINUTES) =>
  new Date(iso).getTime() + minutes * 60000 < Date.now();
