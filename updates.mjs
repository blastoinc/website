import { decide, facts, shapes } from "./blasto/blasto-runtime.mjs";
import { formatDate } from "./i18n/datetime.mjs";
import { DEFAULT_LANGUAGE, localeFor } from "./i18n/languages.mjs";
const calendar = new Intl.DateTimeFormat(localeFor(DEFAULT_LANGUAGE), {
  timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", era: "short",
});

// The time zone database lives in the host. An unreadable time has no calendar parts.
function newYorkDate(through) {
  const date = new Date(typeof through === "string" ? through : NaN);
  if (Number.isNaN(date.getTime())) return {};
  return Object.fromEntries(calendar.formatToParts(date).map(part => [part.type, part.value]));
}
function check(op, input) {
  const answer = decide(op, input);
  if (answer.error) throw new Error(answer.error);
  return answer;
}

// blasto/updates.blasto checks the list and the fields, text, cutoff and order of each entry.
export function prepareUpdates(source, lang = DEFAULT_LANGUAGE) {
  if (typeof source !== "string") throw new TypeError("Expected updates as JSON text");
  const updates = JSON.parse(source);
  check("updates", { list: facts(updates, shapes.list) });
  let previous = "";
  return updates.map((entry, index) => {
    const { day, rfc } = check("update", { number: index + 1, previous,
      date: facts(newYorkDate(entry?.through), shapes.calendar), entry: facts(entry, shapes.update) });
    previous = day;
    const { topic, title, summary, pr } = entry;
    return { day, label: formatDate(day, lang), rfc, topic, title, summary, pr };
  });
}
