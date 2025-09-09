import { track } from "/assets/js/analytics.js";


/* 0) Config */
const COMMENT_URL =
  window.COMMENT_URL ||
  "https://www.regulations.gov/commenton/FS-2025-0001-0001";

const DEADLINE_STR =
  (typeof window.DEADLINE === "string" && window.DEADLINE.trim()) ||
  "2025-09-20T03:59:59Z";

const START_STR =
  (typeof window.PROJECT_START === "string" && window.PROJECT_START.trim()) ||
  "";

/* 1) Helpers */
const ms = { day: 86400000, hour: 3600000, min: 60000, sec: 1000 };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const pad = (n) => String(n).padStart(2, "0");
const parseDate = (s) => {
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};

/* 2) Dates (with fallback start if not provided) */
const DEADLINE = parseDate(DEADLINE_STR);
const DEFAULT_WINDOW_MS = 60 * ms.day;
const PROJECT_START =
  parseDate(START_STR) ||
  (DEADLINE ? new Date(DEADLINE.getTime() - DEFAULT_WINDOW_MS) : null);

/* 3) Countdown + progress */
function formatLabel(diffMs) {
  if (diffMs <= 0) {
    return { label: "Comment window closed", expired: true, urgent: false };
  }
  const d = Math.floor(diffMs / ms.day);
  const h = Math.floor((diffMs % ms.day) / ms.hour);
  const m = Math.floor((diffMs % ms.hour) / ms.min);
  const s = Math.floor((diffMs % ms.min) / ms.sec);

  if (d >= 1) {
    return {
      label: `${d} day${d !== 1 ? "s" : ""} left to comment`,
      expired: false,
      urgent: false
    };
  }
  return {
    label: `${pad(h)}:${pad(m)}:${pad(s)} left to comment`,
    expired: false,
    urgent: true
  };
}

function computeProgress(now, start, end) {
  if (!start || !end || end <= start) return null;
  return clamp(((now - start) / (end - start)) * 100, 0, 100);
}

function paintCountdownAndProgress() {
  const timerEl = document.getElementById("deadline-timer");
  const barEl   = document.getElementById("deadline-bar");

  if (!DEADLINE) {
    if (timerEl) timerEl.textContent = "Comment window";
    if (barEl) {
      barEl.style.width = "0%";
      barEl.removeAttribute("aria-valuenow");
      barEl.title = "0% of window elapsed";
    }
    return;
  }

  const now = new Date();
  const diff = DEADLINE - now;
  const fmt = formatLabel(diff);

  if (timerEl) {
    timerEl.textContent = fmt.label;
    timerEl.dataset.state = fmt.expired ? "closed" : "open";
    timerEl.dataset.urgency = fmt.urgent ? "urgent" : "normal";
  }

  if (barEl) {
    const pct = computeProgress(now, PROJECT_START, DEADLINE);
    const pctStr = pct == null ? "0" : pct.toFixed(1);
    barEl.style.width = (pct == null ? 0 : pct) + "%";
    if (pct != null) barEl.setAttribute("aria-valuenow", pctStr);
    barEl.title = `${pctStr}% of window elapsed`;
  }
}

function boot() {
  const timerEl = document.getElementById("deadline-timer");
  if (timerEl && !timerEl.hasAttribute("aria-live")) {
    timerEl.setAttribute("aria-live", "polite");
  }

  paintCountdownAndProgress();
  setInterval(paintCountdownAndProgress, 1000);

  try { track?.("page_view", { page: "global", comment_url: COMMENT_URL }); } catch {}
}

document.addEventListener("DOMContentLoaded", boot);
