import { atTimeWord, DEFAULT_LANGUAGE, localeFor, normalizeLanguage } from "./languages.mjs";

function asDate(value, options = {}) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    value += "T12:00:00Z";
    options.timeZone = "UTC";
  } else if (typeof value === "string" && /^\d{2}:\d{2}$/.test(value)) {
    value = "2000-01-01T" + value + ":00Z";
    options.timeZone = "UTC";
  }
  return new Date(value);
}

function format(value, lang, options) {
  const date = asDate(value, options);
  return new Intl.DateTimeFormat(localeFor(lang), options).format(date);
}

export function formatDate(value, lang, style = "long") {
  return format(value, lang, typeof style === "string" ? { dateStyle: style } : { ...style });
}

export function formatTime(value, lang, timeFormat = "short") {
  const options = typeof timeFormat === "object" ? { ...timeFormat }
    : ["12h", "24h"].includes(timeFormat) ? { timeStyle: "short", hour12: timeFormat === "12h" }
    : { timeStyle: timeFormat };
  return format(value, lang, options);
}

export function formatDateTime(value, lang, { dateStyle = "long", timeStyle = "short", timeZone } = {}) {
  const word = atTimeWord[normalizeLanguage(lang) ?? DEFAULT_LANGUAGE];
  return [formatDate(value, lang, { dateStyle, timeZone }), word, formatTime(value, lang, { timeStyle, timeZone })].join(" ");
}

export function formatRelativeTime(value, lang, now = Date.now()) {
  const seconds = (asDate(value) - now) / 1000;
  const [unit, size] = [["day", 86400], ["hour", 3600], ["minute", 60], ["second", 1]]
    .find(([, size]) => Math.abs(seconds) >= size || size === 1);
  return new Intl.RelativeTimeFormat(localeFor(lang), { numeric: "auto" }).format(Math.round(seconds / size), unit);
}

// Blasto emits machine-readable values. Fill the English asset at build time
// and refresh the same labels for negotiated HTML without changing datetime.
export function formatPublicationTimes(html, lang) {
  return html.replace(/(<time\b[^>]*datetime="(\d{4}-\d{2}-\d{2}|\d{2}:\d{2})">)[^<]*<\/time>/g,
    (_, opening, value) => opening + (value.includes(":") ? formatTime(value, lang) : formatDate(value, lang)) + "</time>");
}
