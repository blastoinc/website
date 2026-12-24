import { actionState } from "../action.js";
import { formatTime } from "../i18n/datetime.mjs";
import messages from "../i18n/cloud.mjs";

const lang = document.documentElement.lang;
const t = key => messages[lang][key];
const button = document.getElementById("greet");
const label = button.querySelector("span");
const greeting = document.getElementById("greeting");
const time = document.getElementById("utc");
const center = document.getElementById("colo");
const status = document.getElementById("status");
const greetings = ["Good morning", "Good afternoon", "Good evening"];

button.addEventListener("click", async () => {
  actionState(button, "busy");
  label.textContent = t("cloud.running");
  greeting.textContent = t("cloud.waiting");
  time.textContent = "·";
  center.textContent = "·";
  status.textContent = t("cloud.connecting");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch("/api/greeting", {
      signal: controller.signal,
      cache: "no-store",
      credentials: "omit",
      redirect: "error"
    });
    if (!response.ok) throw new Error("Request failed");
    const { greeting: message, utc, colo } = await response.json();
    if (!greetings.includes(message) || typeof utc !== "string" ||
        new Date(utc).toISOString() !== utc ||
        !(colo === null || (typeof colo === "string" && /^[A-Z]{3}$/.test(colo)))) {
      throw new Error("Unexpected reply");
    }
    greeting.textContent = [t("cloud.morning"), t("cloud.afternoon"), t("cloud.evening")][greetings.indexOf(message)];
    time.textContent = formatTime(utc, lang, { timeStyle: "medium", timeZone: "UTC" }) + " UTC";
    center.textContent = colo ?? t("cloud.unavailable");
    status.textContent = colo
      ? t("cloud.code").replace("{{colo}}", colo)
      : t("cloud.noCode");
    label.textContent = t("cloud.again");
    actionState(button, "success");
  } catch {
    greeting.textContent = t("cloud.noReply");
    status.textContent = controller.signal.aborted
      ? t("cloud.timeout")
      : t("cloud.error");
    label.textContent = t("cloud.retry");
    actionState(button, "error");
  } finally {
    clearTimeout(timeout);
  }
});
button.disabled = false;
